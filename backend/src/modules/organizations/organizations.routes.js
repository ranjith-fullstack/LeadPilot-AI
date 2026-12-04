const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { loadMembership, requirePermission } = require("../../middleware/organization");
const { authLimiter } = require("../../middleware/rateLimiter");
const {
  createOrgSchema, updateOrgSchema, settingsSchema, inviteSchema, changeRoleSchema, transferOwnershipSchema,
} = require("./organizations.validation");
const ctrl = require("./organizations.controller");

const router = express.Router();

// Collection
router.post("/", authenticate, validateRequest(createOrgSchema), ctrl.createOrg);
router.get("/", authenticate, ctrl.listOrgs);

// Single org scope
router.get("/:organizationId", authenticate, loadMembership, ctrl.getOrg);
router.patch("/:organizationId", authenticate, loadMembership, requirePermission("ORG_UPDATE"), validateRequest(updateOrgSchema), ctrl.updateOrg);
router.delete("/:organizationId", authenticate, loadMembership, requirePermission("ORG_DELETE"), ctrl.deleteOrg);
router.post("/:organizationId/transfer-ownership", authenticate, loadMembership, requirePermission("ORG_TRANSFER_OWNERSHIP"), validateRequest(transferOwnershipSchema), ctrl.transferOwnership);

// Settings
router.get("/:organizationId/settings", authenticate, loadMembership, requirePermission("ORG_SETTINGS_READ"), ctrl.getSettings);
router.patch("/:organizationId/settings", authenticate, loadMembership, requirePermission("ORG_SETTINGS_UPDATE"), validateRequest(settingsSchema), ctrl.updateSettings);

// Members
router.get("/:organizationId/members", authenticate, loadMembership, requirePermission("MEMBERS_READ"), ctrl.listMembers);
router.patch("/:organizationId/members/:membershipId", authenticate, loadMembership, requirePermission("MEMBERS_UPDATE_ROLE"), validateRequest(changeRoleSchema), ctrl.changeMemberRole);
router.delete("/:organizationId/members/:membershipId", authenticate, loadMembership, requirePermission("MEMBERS_REMOVE"), ctrl.removeMember);

// Invitations (org-scoped)
router.get("/:organizationId/invitations", authenticate, loadMembership, requirePermission("INVITATIONS_READ"), ctrl.listInvitations);
router.post("/:organizationId/invitations", authenticate, loadMembership, requirePermission("MEMBERS_INVITE"), validateRequest(inviteSchema), ctrl.inviteMember);
router.delete("/:organizationId/invitations/:invitationId", authenticate, loadMembership, requirePermission("INVITATIONS_REVOKE"), ctrl.revokeInvitation);
router.post("/:organizationId/invitations/:invitationId/resend", authenticate, loadMembership, requirePermission("INVITATIONS_RESEND"), ctrl.resendInvitation);

module.exports = router;
