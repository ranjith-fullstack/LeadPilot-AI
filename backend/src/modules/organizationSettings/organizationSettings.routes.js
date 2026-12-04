const express = require("express");
const authenticate = require("../../middleware/authenticate");
const { resolveTenant } = require("../../middleware/tenant");
const validateRequest = require("../../middleware/validateRequest");
const { settingsSchema } = require("../organizations/organizations.validation");
const {
  orgMemberRoleSchema,
  orgInviteSchema,
  orgDeactivateSchema,
} = require("../admin/admin.validation");
const ctrl = require("./organizationSettings.controller");

const router = express.Router();
router.use(authenticate);

router.get("/members", resolveTenant({ permission: "MEMBERS_READ" }), ctrl.listMembers);
router.post(
  "/invitations",
  resolveTenant({ permission: "MEMBERS_INVITE" }),
  validateRequest(orgInviteSchema),
  ctrl.inviteMember,
);
router.put(
  "/members/:id/role",
  resolveTenant({ permission: "MEMBERS_UPDATE_ROLE" }),
  validateRequest(orgMemberRoleSchema),
  ctrl.changeMemberRole,
);
router.delete(
  "/members/:id",
  resolveTenant({ permission: "MEMBERS_REMOVE" }),
  ctrl.removeMember,
);
router.post(
  "/members/:id/deactivate",
  resolveTenant({ permission: "MEMBERS_DEACTIVATE" }),
  validateRequest(orgDeactivateSchema),
  ctrl.deactivateMember,
);
router.post(
  "/members/:id/reactivate",
  resolveTenant({ permission: "MEMBERS_DEACTIVATE" }),
  ctrl.reactivateMember,
);
router.get("/settings", resolveTenant({ permission: "ORG_SETTINGS_READ" }), ctrl.getSettings);
router.put(
  "/settings",
  resolveTenant({ permission: "ORG_SETTINGS_UPDATE" }),
  validateRequest(settingsSchema),
  ctrl.updateSettings,
);
router.get("/permissions", resolveTenant({ permission: "MEMBERS_READ" }), ctrl.permissions);

module.exports = router;
