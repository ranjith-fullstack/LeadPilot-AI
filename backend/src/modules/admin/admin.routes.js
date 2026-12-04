const express = require("express");
const authenticate = require("../../middleware/authenticate");
const { requireSuperAdmin } = require("../../middleware/admin");
const validateRequest = require("../../middleware/validateRequest");
const ctrl = require("./admin.controller");
const v = require("./admin.validation");

const router = express.Router();

// Every platform route requires a valid session and platform super admin.
router.use(authenticate, requireSuperAdmin);

router.get("/dashboard", ctrl.dashboard);

router.get("/organizations", validateRequest(v.listOrganizationsSchema), ctrl.listOrganizations);
router.post("/organizations", validateRequest(v.createOrganizationSchema), ctrl.createOrganization);
router.get("/organizations/:id", validateRequest(v.getOrganizationSchema), ctrl.getOrganization);
router.put("/organizations/:id", validateRequest(v.updateOrganizationSchema), ctrl.updateOrganization);
router.post("/organizations/:id/suspend", validateRequest(v.suspendOrganizationSchema), ctrl.suspendOrganization);
router.post("/organizations/:id/reactivate", validateRequest(v.reactivateOrganizationSchema), ctrl.reactivateOrganization);

router.get("/users", validateRequest(v.listUsersSchema), ctrl.listUsers);
router.get("/subscriptions", validateRequest(v.listSubscriptionsSchema), ctrl.listSubscriptions);

router.get("/plans", ctrl.listPlans);
router.post("/plans", validateRequest(v.createPlanSchema), ctrl.createPlan);
router.put("/plans/:id", validateRequest(v.updatePlanSchema), ctrl.updatePlan);

router.get("/usage", ctrl.usage);
router.get("/audit-logs", validateRequest(v.listAuditLogsSchema), ctrl.auditLogs);
router.get("/system-health", ctrl.systemHealth);
router.get("/search", validateRequest(v.searchSchema), ctrl.search);
router.get("/roles", ctrl.roles);

module.exports = router;
