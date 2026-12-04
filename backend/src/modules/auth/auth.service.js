const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { authConfig } = require("../../config/auth.config");
const repo = require("./auth.repository");
const { createAccessToken } = require("./auth.tokens");
const { hashToken, generateToken } = require("../../utils/tokenHash");
const { sendEmail } = require("../../services/email.service");
const platformAccess = require("../../services/platformAccess");
const audit = require("../../services/audit.service");
const mfa = require("../../services/mfa.service");

function safeUser(user) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    status: user.status,
    emailVerified: !!user.emailVerifiedAt,
    emailVerifiedAt: user.emailVerifiedAt,
    isSuperAdmin: platformAccess.isSuperAdmin(user),
    mfaEnabled: !!user.mfaEnabled,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function register({ firstName, lastName, email, password }) {
  const existing = await repo.findUserByEmail(email);
  if (existing) {
    // Generic response to avoid leaking account existence
    return { user: null, duplicate: true };
  }
  const passwordHash = await bcrypt.hash(password, authConfig.bcryptRounds);
  const user = await repo.createUser({
    firstName,
    lastName,
    email,
    passwordHash,
    status: "PENDING",
  });

  // Create email verification token
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  await repo.createEmailVerificationToken({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + authConfig.emailVerificationExpiresMs),
  });

  const verifyUrl = `${authConfig.frontendUrl}/verify-email?token=${rawToken}`;
  await sendEmail({
    to: email,
    subject: "Verify your LeadPilot AI email",
    text: `Verify your email: ${verifyUrl}`,
    html: `<p>Verify your email: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
  });

  return { user: safeUser(user), duplicate: false, verificationToken: process.env.NODE_ENV === "test" ? rawToken : undefined };
}

async function login({ email, password, mfaCode, userAgent, ipAddress, req = null }) {
  const auditReq = req || { ip: ipAddress, headers: { "user-agent": userAgent } };
  const user = await repo.findUserByEmail(email);
  if (!user) {
    await audit.recordLogin({ email, success: false, reason: "USER_NOT_FOUND", req: auditReq });
    throw Object.assign(new Error("Invalid credentials"), { status: 401, code: "INVALID_CREDENTIALS" });
  }
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    await audit.recordLogin({ userId: user.id, email, success: false, reason: "INVALID_PASSWORD", req: auditReq });
    throw Object.assign(new Error("Invalid credentials"), { status: 401, code: "INVALID_CREDENTIALS" });
  }
  if (user.status === "SUSPENDED") {
    await audit.recordLogin({ userId: user.id, email, success: false, reason: "ACCOUNT_SUSPENDED", req: auditReq });
    throw Object.assign(new Error("Account suspended"), { status: 403, code: "ACCOUNT_SUSPENDED" });
  }
  if (user.mfaEnabled) {
    if (!mfaCode) {
      await audit.recordLogin({ userId: user.id, email, success: false, reason: "MFA_REQUIRED", req: auditReq });
      throw Object.assign(new Error("Multi-factor code required"), {
        status: 401,
        code: "MFA_REQUIRED",
        mfaRequired: true,
      });
    }
    if (!mfa.verifyCode(user.mfaSecret, mfaCode)) {
      await audit.recordLogin({ userId: user.id, email, success: false, reason: "INVALID_MFA", req: auditReq });
      throw Object.assign(new Error("Invalid multi-factor code"), { status: 401, code: "INVALID_MFA" });
    }
  }
  if (user.status === "PENDING") {
    // Allow login but mark unverified; frontend can prompt. We'll still issue tokens.
  }

  const synced = await platformAccess.syncSuperAdmin(repo.prisma, user);
  const effective = synced || user;

  const accessToken = createAccessToken(effective);
  const rawRefresh = generateToken(48);
  const refreshHash = hashToken(rawRefresh);
  const session = await repo.createSession({
    userId: effective.id,
    refreshTokenHash: refreshHash,
    expiresAt: new Date(Date.now() + authConfig.refreshTokenExpiresMs),
    userAgent: userAgent || null,
    ipAddress: ipAddress || null,
  });

  await repo.updateUser(effective.id, { lastLoginAt: new Date() });
  await audit.recordLogin({ userId: effective.id, email, success: true, req: auditReq });

  return {
    accessToken,
    refreshToken: rawRefresh,
    sessionId: session.id,
    user: safeUser({ ...effective, lastLoginAt: new Date() }),
  };
}

async function refresh({ presentedToken, userAgent, ipAddress }) {
  if (!presentedToken) {
    throw Object.assign(new Error("Missing refresh token"), { status: 401, code: "MISSING_REFRESH" });
  }
  const hash = hashToken(presentedToken);
  const session = await repo.findSessionByHash(hash);
  if (!session) {
    // Possible reuse: if a session exists with this user? We can't know. Just reject.
    throw Object.assign(new Error("Invalid refresh token"), { status: 401, code: "INVALID_REFRESH" });
  }
  // Reuse detection: if session already revoked, revoke all sessions for user
  if (session.revokedAt) {
    await repo.revokeAllSessions(session.userId);
    throw Object.assign(new Error("Refresh token reuse detected"), { status: 401, code: "REFRESH_REUSE" });
  }
  if (session.expiresAt < new Date()) {
    await repo.revokeSession(session.id);
    throw Object.assign(new Error("Refresh token expired"), { status: 401, code: "REFRESH_EXPIRED" });
  }

  const user = await repo.findUserById(session.userId);
  if (!user) {
    throw Object.assign(new Error("Invalid refresh token"), { status: 401, code: "INVALID_REFRESH" });
  }

  // Rotate
  const newRaw = generateToken(48);
  const newHash = hashToken(newRaw);
  await repo.updateSession(session.id, {
    refreshTokenHash: newHash,
    expiresAt: new Date(Date.now() + authConfig.refreshTokenExpiresMs),
    lastUsedAt: new Date(),
  });

  const accessToken = createAccessToken(user);
  return { accessToken, refreshToken: newRaw, sessionId: session.id, user: safeUser(user) };
}

async function logout({ presentedToken }) {
  if (!presentedToken) return;
  const hash = hashToken(presentedToken);
  const session = await repo.findSessionByHash(hash);
  if (session && !session.revokedAt) {
    await repo.revokeSession(session.id);
  }
}

async function logoutAll(userId) {
  await repo.revokeAllSessions(userId);
}

async function forgotPassword({ email }) {
  const user = await repo.findUserByEmail(email);
  if (!user) {
    // Generic response
    return;
  }
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  await repo.createPasswordResetToken({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + authConfig.passwordResetExpiresMs),
  });
  const resetUrl = `${authConfig.frontendUrl}/reset-password?token=${rawToken}`;
  await sendEmail({
    to: email,
    subject: "Reset your LeadPilot AI password",
    text: `Reset your password: ${resetUrl}`,
    html: `<p>Reset your password: <a href="${resetUrl}">${resetUrl}</a></p>`,
  });
  // Return raw token only in tests
  return process.env.NODE_ENV === "test" ? rawToken : undefined;
}

async function resetPassword({ token, password }) {
  const hash = hashToken(token);
  const record = await repo.findPasswordResetTokenByHash(hash);
  if (!record) {
    throw Object.assign(new Error("Invalid token"), { status: 400, code: "INVALID_TOKEN" });
  }
  if (record.usedAt) {
    throw Object.assign(new Error("Token already used"), { status: 400, code: "TOKEN_USED" });
  }
  if (record.expiresAt < new Date()) {
    throw Object.assign(new Error("Token expired"), { status: 400, code: "TOKEN_EXPIRED" });
  }

  const passwordHash = await bcrypt.hash(password, authConfig.bcryptRounds);
  await repo.updateUser(record.userId, { passwordHash });
  await repo.markPasswordResetTokenUsed(record.id);
  await repo.revokeAllSessions(record.userId);
}

async function verifyEmail({ token }) {
  const hash = hashToken(token);
  const record = await repo.findEmailVerificationTokenByHash(hash);
  if (!record) {
    throw Object.assign(new Error("Invalid token"), { status: 400, code: "INVALID_TOKEN" });
  }
  if (record.usedAt) {
    throw Object.assign(new Error("Token already used"), { status: 400, code: "TOKEN_USED" });
  }
  if (record.expiresAt < new Date()) {
    throw Object.assign(new Error("Token expired"), { status: 400, code: "TOKEN_EXPIRED" });
  }
  await repo.updateUser(record.userId, { emailVerifiedAt: new Date(), status: "ACTIVE" });
  await repo.markEmailVerificationTokenUsed(record.id);
}

async function resendVerification({ email }) {
  const user = await repo.findUserByEmail(email);
  if (!user || user.emailVerifiedAt) {
    // Generic
    return;
  }
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  await repo.createEmailVerificationToken({
    userId: user.id,
    tokenHash,
    expiresAt: new Date(Date.now() + authConfig.emailVerificationExpiresMs),
  });
  const verifyUrl = `${authConfig.frontendUrl}/verify-email?token=${rawToken}`;
  await sendEmail({
    to: email,
    subject: "Verify your LeadPilot AI email",
    text: `Verify your email: ${verifyUrl}`,
    html: `<p>Verify your email: <a href="${verifyUrl}">${verifyUrl}</a></p>`,
  });
  return process.env.NODE_ENV === "test" ? rawToken : undefined;
}

async function setupMfa(user) {
  if (!user) throw Object.assign(new Error("Authentication required"), { status: 401 });
  const secret = mfa.generateSecret();
  await repo.updateUser(user.id, { mfaSecret: secret });
  await audit.platformAudit({
    actorUserId: user.id,
    action: "MFA_SETUP_STARTED",
    resourceType: "User",
    resourceId: user.id,
  });
  return {
    secret,
    otpauthUrl: mfa.otpauthUrl({ secret, email: user.email }),
    digits: mfa.DIGITS,
    period: mfa.STEP_SECONDS,
  };
}

async function enableMfa(user, code) {
  if (!user || !user.mfaSecret) {
    throw Object.assign(new Error("Start MFA setup first"), { status: 400, code: "MFA_NOT_STARTED" });
  }
  if (!mfa.verifyCode(user.mfaSecret, code)) {
    throw Object.assign(new Error("Invalid verification code"), { status: 400, code: "INVALID_MFA" });
  }
  await repo.updateUser(user.id, { mfaEnabled: true });
  await audit.platformAudit({
    actorUserId: user.id,
    action: "MFA_ENABLED",
    resourceType: "User",
    resourceId: user.id,
  });
  return { enabled: true };
}

async function disableMfa(user, password) {
  if (!user) throw Object.assign(new Error("Authentication required"), { status: 401 });
  const ok = await bcrypt.compare(password || "", user.passwordHash);
  if (!ok) throw Object.assign(new Error("Invalid password"), { status: 401, code: "INVALID_CREDENTIALS" });
  await repo.updateUser(user.id, { mfaEnabled: false, mfaSecret: null });
  await audit.platformAudit({
    actorUserId: user.id,
    action: "MFA_DISABLED",
    resourceType: "User",
    resourceId: user.id,
  });
  return { enabled: false };
}

module.exports = {
  register,
  login,
  refresh,
  logout,
  logoutAll,
  forgotPassword,
  resetPassword,
  verifyEmail,
  resendVerification,
  setupMfa,
  enableMfa,
  disableMfa,
  safeUser,
};
