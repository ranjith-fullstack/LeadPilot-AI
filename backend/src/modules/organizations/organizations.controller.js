const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const orgService = require("./organizations.service");
const invitationService = require("../invitations/invitations.service");
const repo = require("./organizations.repository");
const { loadMembership, requirePermission } = require("../../middleware/organization");
const { hasPermission, canManageRole } = require("../../services/permission.service");

const createOrg = asyncHandler(async (req, res) => {
  const org = await orgService.createOrganization({
    userId: req.userId,
    name: req.body.name,
    website: req.body.website,
    industry: req.body.industry,
    country: req.body.country,
    timezone: req.body.timezone,
  });
  return created(res, { organization: org }, "Organization created");
});

const listOrgs = asyncHandler(async (req, res) => {
  const list = await orgService.listUserOrganizations(req.userId);
  return ok(res, list);
});

const getOrg = asyncHandler(async (req, res) => {
  const org = await orgService.getOrganization(req.params.organizationId);
  if (!org) return fail(res, 404, "Organization not found");
  return ok(res, { organization: org, membership: req.membership });
});

const updateOrg = asyncHandler(async (req, res) => {
  const org = await orgService.updateOrganization(req.params.organizationId, req.userId, req.body);
  return ok(res, { organization: org });
});

const deleteOrg = asyncHandler(async (req, res) => {
  await orgService.deleteOrganization(req.params.organizationId, req.userId);
  return ok(res, null, "Organization deleted");
});

const transferOwnership = asyncHandler(async (req, res) => {
  const result = await orgService.transferOwnership(req.params.organizationId, req.userId, req.body.membershipId);
  return ok(res, result);
});

const getSettings = asyncHandler(async (req, res) => {
  const settings = await orgService.getSettings(req.params.organizationId);
  return ok(res, { settings });
});

const updateSettings = asyncHandler(async (req, res) => {
  const settings = await orgService.updateSettings(req.params.organizationId, req.userId, req.body);
  return ok(res, { settings });
});

const listMembers = asyncHandler(async (req, res) => {
  const members = await repo.listMemberships(req.params.organizationId);
  return ok(res, members.map((m) => ({
    id: m.id,
    userId: m.userId,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
    user: { id: m.user.id, firstName: m.user.firstName, lastName: m.user.lastName, email: m.user.email },
  })));
});

const changeMemberRole = asyncHandler(async (req, res) => {
  const target = await repo.findMembershipById(req.params.membershipId);
  if (!target || target.organizationId !== req.params.organizationId) return fail(res, 404, "Membership not found");
  if (!canManageRole(req.membership.role, target.role)) {
    return fail(res, 403, "Cannot manage this member");
  }
  if (req.body.role === "OWNER") return fail(res, 400, "Use ownership transfer");
  const updated = await orgService.changeMemberRole({
    organizationId: req.params.organizationId,
    membershipId: req.params.membershipId,
    actorUserId: req.userId,
    newRole: req.body.role,
  });
  return ok(res, { membership: updated });
});

const removeMember = asyncHandler(async (req, res) => {
  const target = await repo.findMembershipById(req.params.membershipId);
  if (!target || target.organizationId !== req.params.organizationId) return fail(res, 404, "Membership not found");
  if (!canManageRole(req.membership.role, target.role)) {
    return fail(res, 403, "Cannot manage this member");
  }
  if (target.userId === req.userId) {
    return fail(res, 400, "Cannot remove yourself");
  }
  await orgService.removeMember({
    organizationId: req.params.organizationId,
    membershipId: req.params.membershipId,
    actorUserId: req.userId,
  });
  return ok(res, null, "Member removed");
});

const listInvitations = asyncHandler(async (req, res) => {
  const invs = await repo.listInvitations(req.params.organizationId);
  return ok(res, invs.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    status: i.status,
    expiresAt: i.expiresAt,
    createdAt: i.createdAt,
    invitedByUserId: i.invitedByUserId,
  })));
});

const inviteMember = asyncHandler(async (req, res) => {
  const result = await invitationService.inviteMember({
    organizationId: req.params.organizationId,
    inviterUserId: req.userId,
    email: req.body.email,
    role: req.body.role,
  });
  const payload = { invitation: result.invitation };
  if (result.token) payload.invitationToken = result.token;
  return created(res, payload, "Invitation sent");
});

const revokeInvitation = asyncHandler(async (req, res) => {
  await invitationService.revokeInvitation({
    organizationId: req.params.organizationId,
    invitationId: req.params.invitationId,
    actorUserId: req.userId,
  });
  return ok(res, null, "Invitation revoked");
});

const resendInvitation = asyncHandler(async (req, res) => {
  const result = await invitationService.resendInvitation({
    organizationId: req.params.organizationId,
    invitationId: req.params.invitationId,
    actorUserId: req.userId,
  });
  const payload = { invitation: result.invitation };
  if (result.token) payload.invitationToken = result.token;
  return ok(res, payload, "Invitation resent");
});

module.exports = {
  createOrg, listOrgs, getOrg, updateOrg, deleteOrg, transferOwnership,
  getSettings, updateSettings, listMembers, changeMemberRole, removeMember,
  listInvitations, inviteMember, revokeInvitation, resendInvitation,
};
