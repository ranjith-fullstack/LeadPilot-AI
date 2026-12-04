const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const adminService = require("../admin/admin.service");
const invitationService = require("../invitations/invitations.service");
const adminRepo = require("../admin/admin.repository");
const orgService = require("../organizations/organizations.service");
const { canManageRole, listRoles } = require("../../services/permission.service");

function failFromError(res, error, fallback) {
  return fail(res, error?.status || 500, error?.message || fallback, error?.code ? [{ code: error.code }] : null);
}

const listMembers = asyncHandler(async (req, res) => {
  const members = await adminService.listMembers(req.orgId);
  return ok(res, members);
});

const inviteMember = asyncHandler(async (req, res) => {
  try {
    const result = await invitationService.inviteMember({
      organizationId: req.orgId,
      inviterUserId: req.userId,
      email: req.body.email,
      role: req.body.role,
    });
    const payload = { invitation: result.invitation };
    if (result.token) payload.invitationToken = result.token;
    return created(res, payload, "Invitation sent");
  } catch (error) {
    return failFromError(res, error, "Unable to invite member");
  }
});

async function loadTargetMembership(req, res) {
  const target = await adminRepo.findMembership(req.params.id);
  if (!target || target.organizationId !== req.orgId) {
    fail(res, 404, "Membership not found");
    return null;
  }
  if (!canManageRole(req.membership.role, target.role)) {
    fail(res, 403, "Cannot manage this member");
    return null;
  }
  return target;
}

const changeMemberRole = asyncHandler(async (req, res) => {
  const target = await loadTargetMembership(req, res);
  if (!target) return;
  if (req.body.role === "OWNER") return fail(res, 400, "Use ownership transfer to change the owner");
  if (target.userId === req.userId) return fail(res, 400, "Cannot change your own role here");
  if (!canManageRole(req.membership.role, req.body.role)) {
    return fail(res, 403, "Cannot assign a role at or above your own");
  }
  try {
    const updated = await adminService.setMemberRole({
      organizationId: req.orgId,
      membershipId: target.id,
      role: req.body.role,
      actorUserId: req.userId,
    });
    return ok(res, { membership: updated });
  } catch (error) {
    return failFromError(res, error, "Unable to change role");
  }
});

const removeMember = asyncHandler(async (req, res) => {
  const target = await loadTargetMembership(req, res);
  if (!target) return;
  if (target.userId === req.userId) return fail(res, 400, "Cannot remove yourself");
  try {
    await adminService.removeMember({
      organizationId: req.orgId,
      membershipId: target.id,
      actorUserId: req.userId,
    });
    return ok(res, null, "Member removed");
  } catch (error) {
    return failFromError(res, error, "Unable to remove member");
  }
});

const deactivateMember = asyncHandler(async (req, res) => {
  const target = await loadTargetMembership(req, res);
  if (!target) return;
  if (target.userId === req.userId) return fail(res, 400, "Cannot deactivate yourself");
  try {
    const membership = await adminService.deactivateMember({
      organizationId: req.orgId,
      membershipId: target.id,
      reason: req.body?.reason,
      actorUserId: req.userId,
    });
    return ok(res, { membership });
  } catch (error) {
    return failFromError(res, error, "Unable to deactivate member");
  }
});

const reactivateMember = asyncHandler(async (req, res) => {
  const target = await loadTargetMembership(req, res);
  if (!target) return;
  try {
    const membership = await adminService.reactivateMember({
      organizationId: req.orgId,
      membershipId: target.id,
      actorUserId: req.userId,
    });
    return ok(res, { membership });
  } catch (error) {
    return failFromError(res, error, "Unable to reactivate member");
  }
});

const getSettings = asyncHandler(async (req, res) => {
  const settings = await orgService.getSettings(req.orgId);
  return ok(res, { settings, organization: req.organization });
});

const updateSettings = asyncHandler(async (req, res) => {
  try {
    const settings = await orgService.updateSettings(req.orgId, req.userId, req.body);
    return ok(res, { settings });
  } catch (error) {
    return failFromError(res, error, "Unable to update settings");
  }
});

const permissions = asyncHandler(async (req, res) => {
  return ok(res, {
    roles: listRoles(),
    currentRole: req.membership.role,
    permissions: listRoles().find((role) => role.key === req.membership.role)?.permissions || [],
  });
});

module.exports = {
  listMembers,
  inviteMember,
  changeMemberRole,
  removeMember,
  deactivateMember,
  reactivateMember,
  getSettings,
  updateSettings,
  permissions,
};
