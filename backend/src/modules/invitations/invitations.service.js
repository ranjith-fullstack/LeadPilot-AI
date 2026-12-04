const crypto = require("crypto");
const repo = require("../organizations/organizations.repository");
const { generateToken, hashToken } = require("../../utils/tokenHash");
const { sendEmail } = require("../../services/email.service");
const { authConfig } = require("../../config/auth.config");

async function inviteMember({ organizationId, inviterUserId, email, role }) {
  // check existing membership
  const existingUser = await (require("../../lib/prisma")).user.findUnique({ where: { email } });
  if (existingUser) {
    const m = await repo.findMembership(organizationId, existingUser.id);
    if (m && m.status === "ACTIVE") {
      throw Object.assign(new Error("User is already a member"), { status: 409 });
    }
  }
  // check pending invitation
  const pending = await repo.findPendingInvitation(organizationId, email);
  if (pending) {
    throw Object.assign(new Error("A pending invitation already exists"), { status: 409 });
  }

  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  const invitation = await repo.createInvitation({
    organizationId,
    email,
    role,
    invitedByUserId: inviterUserId,
    tokenHash,
    status: "PENDING",
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  const acceptUrl = `${authConfig.frontendUrl}/invitations/${rawToken}`;
  await sendEmail({
    to: email,
    subject: "You're invited to join an organization on LeadPilot AI",
    text: `Accept your invitation: ${acceptUrl}`,
    html: `<p>Accept your invitation: <a href="${acceptUrl}">${acceptUrl}</a></p>`,
  });

  await repo.createAuditLog({
    organizationId,
    actorUserId: inviterUserId,
    action: "INVITATION_SENT",
    resourceType: "Invitation",
    resourceId: invitation.id,
    metadata: { email, role },
  });

  return { invitation, token: process.env.NODE_ENV === "test" ? rawToken : undefined };
}

async function getInvitationByToken(token) {
  const hash = hashToken(token);
  const inv = await repo.findInvitationByTokenHash(hash);
  if (!inv) return null;
  if (inv.status !== "PENDING") return inv;
  if (inv.expiresAt < new Date()) {
    await repo.updateInvitation(inv.id, { status: "EXPIRED" });
    inv.status = "EXPIRED";
  }
  return inv;
}

async function acceptInvitation({ token, userId, userEmail }) {
  const hash = hashToken(token);
  const inv = await repo.findInvitationByTokenHash(hash);
  if (!inv) throw Object.assign(new Error("Invalid invitation"), { status: 400 });
  if (inv.status !== "PENDING") throw Object.assign(new Error("Invitation not pending"), { status: 400 });
  if (inv.expiresAt < new Date()) {
    await repo.updateInvitation(inv.id, { status: "EXPIRED" });
    throw Object.assign(new Error("Invitation expired"), { status: 400 });
  }
  if (inv.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw Object.assign(new Error("Invitation email mismatch"), { status: 403 });
  }

  return repo.prisma.$transaction(async (tx) => {
    // upsert membership
    const existing = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId: inv.organizationId, userId } } });
    if (existing) {
      await tx.membership.update({ where: { id: existing.id }, data: { role: inv.role, status: "ACTIVE", joinedAt: new Date() } });
    } else {
      await tx.membership.create({ data: { organizationId: inv.organizationId, userId, role: inv.role, status: "ACTIVE" } });
    }
    await tx.invitation.update({ where: { id: inv.id }, data: { status: "ACCEPTED", acceptedAt: new Date() } });
    await tx.auditLog.create({
      data: { organizationId: inv.organizationId, actorUserId: userId, action: "INVITATION_ACCEPTED", resourceType: "Invitation", resourceId: inv.id, metadata: { email: inv.email, role: inv.role } },
    });
    return inv;
  });
}

async function declineInvitation({ token, userId, userEmail }) {
  const hash = hashToken(token);
  const inv = await repo.findInvitationByTokenHash(hash);
  if (!inv) throw Object.assign(new Error("Invalid invitation"), { status: 400 });
  if (inv.status !== "PENDING") throw Object.assign(new Error("Invitation not pending"), { status: 400 });
  if (inv.email.toLowerCase() !== userEmail.toLowerCase()) {
    throw Object.assign(new Error("Invitation email mismatch"), { status: 403 });
  }
  await repo.updateInvitation(inv.id, { status: "DECLINED" });
  await repo.createAuditLog({
    organizationId: inv.organizationId,
    actorUserId: userId,
    action: "INVITATION_DECLINED",
    resourceType: "Invitation",
    resourceId: inv.id,
    metadata: { email: inv.email },
  });
  return inv;
}

async function revokeInvitation({ organizationId, invitationId, actorUserId }) {
  const inv = await repo.findInvitationById(invitationId);
  if (!inv || inv.organizationId !== organizationId) throw Object.assign(new Error("Invitation not found"), { status: 404 });
  if (inv.status !== "PENDING") throw Object.assign(new Error("Invitation not pending"), { status: 400 });
  await repo.updateInvitation(invitationId, { status: "REVOKED" });
  await repo.createAuditLog({
    organizationId,
    actorUserId,
    action: "INVITATION_REVOKED",
    resourceType: "Invitation",
    resourceId: invitationId,
    metadata: { email: inv.email },
  });
}

async function resendInvitation({ organizationId, invitationId, actorUserId }) {
  const inv = await repo.findInvitationById(invitationId);
  if (!inv || inv.organizationId !== organizationId) throw Object.assign(new Error("Invitation not found"), { status: 404 });
  if (inv.status !== "PENDING") throw Object.assign(new Error("Invitation not pending"), { status: 400 });
  // regenerate token
  const rawToken = generateToken(32);
  const tokenHash = hashToken(rawToken);
  await repo.updateInvitation(invitationId, { tokenHash, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) });
  const acceptUrl = `${authConfig.frontendUrl}/invitations/${rawToken}`;
  await sendEmail({
    to: inv.email,
    subject: "You're invited to join an organization on LeadPilot AI",
    text: `Accept your invitation: ${acceptUrl}`,
    html: `<p>Accept your invitation: <a href="${acceptUrl}">${acceptUrl}</a></p>`,
  });
  await repo.createAuditLog({
    organizationId,
    actorUserId,
    action: "INVITATION_RESENT",
    resourceType: "Invitation",
    resourceId: invitationId,
    metadata: { email: inv.email },
  });
  return { invitation: await repo.findInvitationById(invitationId), token: process.env.NODE_ENV === "test" ? rawToken : undefined };
}

module.exports = { inviteMember, getInvitationByToken, acceptInvitation, declineInvitation, revokeInvitation, resendInvitation };
