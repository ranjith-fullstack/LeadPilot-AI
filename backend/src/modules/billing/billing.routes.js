const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const ctrl = require("./billing.controller");
const v = require("./billing.validation");

const router = express.Router();

// Public catalogue (pricing page). Private/inactive plans require admin auth.
router.get("/plans", validateRequest(v.listSchema), ctrl.listPlans);

// Provider webhooks authenticate with a signature, not a session/CSRF token.
router.post("/webhooks/:provider", validateRequest(v.webhookSchema), ctrl.webhook);

router.use(authenticate);

router.get("/subscription", validateRequest(v.listSchema), ctrl.getSubscription);
router.get("/entitlements", validateRequest(v.listSchema), ctrl.getEntitlements);
router.get("/dashboard", validateRequest(v.listSchema), ctrl.dashboard);

router.post("/subscribe", enrichmentLimiter, validateRequest(v.subscribeSchema), ctrl.subscribe);
router.post("/trial", enrichmentLimiter, validateRequest(v.subscribeSchema), ctrl.startTrial);
router.post("/upgrade", enrichmentLimiter, validateRequest(v.changePlanSchema), ctrl.upgrade);
router.post("/downgrade", enrichmentLimiter, validateRequest(v.changePlanSchema), ctrl.downgrade);
router.post("/cancel", enrichmentLimiter, validateRequest(v.cancelSchema), ctrl.cancel);
router.post("/reactivate", enrichmentLimiter, validateRequest(v.simpleSchema), ctrl.reactivate);
router.post("/renew", enrichmentLimiter, validateRequest(v.simpleSchema), ctrl.renew);

router.get("/invoices", validateRequest(v.listSchema), ctrl.invoices);
router.get("/payments", validateRequest(v.listSchema), ctrl.payments);
router.get("/usage", validateRequest(v.usageSchema), ctrl.usage);
router.post("/usage", enrichmentLimiter, validateRequest(v.usageRecordSchema), ctrl.recordUsage);

router.put("/plans/:id", enrichmentLimiter, validateRequest(v.planUpdateSchema), ctrl.updatePlan);

module.exports = router;
