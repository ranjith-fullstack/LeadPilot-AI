const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const auth = require("./auth.service");
const repo = require("./auth.repository");
const { setRefreshCookie, clearRefreshCookie } = require("./auth.cookies");

function clientMeta(req) {
  return { userAgent: req.headers["user-agent"], ipAddress: req.ip };
}

const register = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, password } = req.body;
  const result = await auth.register({ firstName, lastName, email, password });
  if (result.duplicate) {
    // Generic success-ish response
    return ok(res, null, "If the email is available, a verification message has been sent.");
  }
  const payload = { user: result.user };
  if (result.verificationToken) payload.verificationToken = result.verificationToken;
  return created(res, payload, "Registration successful. Please verify your email.");
});

const login = asyncHandler(async (req, res) => {
  const { email, password, remember } = req.body;
  const meta = clientMeta(req);
  try {
    const result = await auth.login({ email, password, mfaCode: req.body.mfaCode, ...meta, req });
    setRefreshCookie(res, result.refreshToken);
    return ok(res, { accessToken: result.accessToken, user: result.user }, "Login successful");
  } catch (e) {
    if (e.code === "MFA_REQUIRED") {
      return res.status(401).json({
        success: false,
        message: e.message,
        data: { mfaRequired: true },
        errors: [{ code: e.code }],
        timestamp: new Date().toISOString(),
      });
    }
    return fail(res, e.status || 401, e.message || "Invalid credentials");
  }
});

const refresh = asyncHandler(async (req, res) => {
  const presented = req.cookies && req.cookies.refreshToken;
  const meta = clientMeta(req);
  try {
    const result = await auth.refresh({ presentedToken: presented, ...meta });
    setRefreshCookie(res, result.refreshToken);
    return ok(res, { accessToken: result.accessToken, user: result.user }, "Token refreshed");
  } catch (e) {
    clearRefreshCookie(res);
    return fail(res, e.status || 401, e.message || "Invalid refresh token");
  }
});

const logout = asyncHandler(async (req, res) => {
  const presented = req.cookies && req.cookies.refreshToken;
  await auth.logout({ presentedToken: presented });
  clearRefreshCookie(res);
  return ok(res, null, "Logged out");
});

const logoutAll = asyncHandler(async (req, res) => {
  await auth.logoutAll(req.userId);
  clearRefreshCookie(res);
  return ok(res, null, "All sessions revoked");
});

const forgotPassword = asyncHandler(async (req, res) => {
  const token = await auth.forgotPassword({ email: req.body.email });
  const payload = null;
  const data = process.env.NODE_ENV === "test" && token ? { resetToken: token } : null;
  return ok(res, data, "If an account exists, a reset message has been sent.");
});

const resetPassword = asyncHandler(async (req, res) => {
  try {
    await auth.resetPassword({ token: req.body.token, password: req.body.password });
    return ok(res, null, "Password reset successful");
  } catch (e) {
    return fail(res, e.status || 400, e.message);
  }
});

const verifyEmail = asyncHandler(async (req, res) => {
  try {
    await auth.verifyEmail({ token: req.body.token });
    return ok(res, null, "Email verified");
  } catch (e) {
    return fail(res, e.status || 400, e.message);
  }
});

const resendVerification = asyncHandler(async (req, res) => {
  const token = await auth.resendVerification({ email: req.body.email });
  const data = process.env.NODE_ENV === "test" && token ? { verificationToken: token } : null;
  return ok(res, data, "If an account exists, a verification message has been sent.");
});

const me = asyncHandler(async (req, res) => {
  const { isSuperAdmin } = require("../../services/platformAccess");
  return ok(res, {
    id: req.user.id,
    firstName: req.user.firstName,
    lastName: req.user.lastName,
    email: req.user.email,
    status: req.user.status,
    emailVerified: !!req.user.emailVerifiedAt,
    isSuperAdmin: isSuperAdmin(req.user),
    mfaEnabled: !!req.user.mfaEnabled,
  });
});

const sessions = asyncHandler(async (req, res) => {
  const list = await repo.listActiveSessions(req.userId);
  return ok(res, list.map((s) => ({
    id: s.id,
    createdAt: s.createdAt,
    lastUsedAt: s.lastUsedAt,
    expiresAt: s.expiresAt,
    userAgent: s.userAgent,
    ipAddress: s.ipAddress,
    current: req.cookies && req.cookies.refreshToken ? undefined : false,
  })));
});

const revokeSession = asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const prisma = require("../../lib/prisma");
  const s = await prisma.session.findUnique({ where: { id: sessionId } });
  if (!s || s.userId !== req.userId) {
    return fail(res, 404, "Session not found");
  }
  await repo.revokeSession(sessionId);
  return ok(res, null, "Session revoked");
});

const csrfToken = asyncHandler(async (req, res) => {
  const crypto = require("crypto");
  const token = crypto.randomBytes(32).toString("hex");
  const { setCsrfCookie } = require("./auth.cookies");
  setCsrfCookie(res, token);
  return ok(res, { csrfToken: token });
});

const devEmails = asyncHandler(async (req, res) => {
  if (process.env.NODE_ENV === "production") {
    return fail(res, 404, "Not found");
  }
  const { getDevOutbox } = require("../../services/email.service");
  return ok(res, getDevOutbox());
});

const mfaSetup = asyncHandler(async (req, res) => {
  const data = await auth.setupMfa(req.user);
  return ok(res, data, "Scan the secret in your authenticator app, then confirm a code");
});

const mfaEnable = asyncHandler(async (req, res) => {
  try {
    const result = await auth.enableMfa(req.user, req.body.code);
    return ok(res, result, "Multi-factor authentication enabled");
  } catch (e) {
    return fail(res, e.status || 400, e.message);
  }
});

const mfaDisable = asyncHandler(async (req, res) => {
  try {
    const result = await auth.disableMfa(req.user, req.body.password);
    return ok(res, result, "Multi-factor authentication disabled");
  } catch (e) {
    return fail(res, e.status || 400, e.message);
  }
});

const mfaStatus = asyncHandler(async (req, res) => {
  return ok(res, { enabled: !!req.user.mfaEnabled });
});

module.exports = {
  register, login, refresh, logout, logoutAll, forgotPassword, resetPassword,
  verifyEmail, resendVerification, me, sessions, revokeSession, csrfToken, devEmails,
  mfaSetup, mfaEnable, mfaDisable, mfaStatus,
};
