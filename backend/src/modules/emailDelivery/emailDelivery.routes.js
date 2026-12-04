const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  enqueueSchema,
  listJobsSchema,
  idParams,
  providerConfigSchema,
  updateProviderConfigSchema,
  testProviderSchema,
  webhookParams,
  suppressionSchema,
  unsubscribeSchema,
  listSuppressionsSchema,
} = require("./emailDelivery.validation");
const ctrl = require("./emailDelivery.controller");

const router = express.Router();

// Webhook endpoint is authenticated by signature, not by user JWT.
router.post("/webhooks/:provider", validateRequest(webhookParams), ctrl.webhook);
router.get("/unsubscribe/:token", ctrl.unsubscribeToken);

// All other endpoints require authentication.
router.use(authenticate);

router.post("/queue", enrichmentLimiter, validateRequest(enqueueSchema), ctrl.enqueue);
router.get("/jobs", validateRequest(listJobsSchema), ctrl.listJobs);
router.get("/jobs/:id", validateRequest(idParams), ctrl.getJob);
router.post("/jobs/:id/retry", enrichmentLimiter, validateRequest(idParams), ctrl.retryJob);
router.post("/jobs/:id/cancel", enrichmentLimiter, validateRequest(idParams), ctrl.cancelJob);

router.get("/providers", ctrl.listProviders);
router.post("/providers", enrichmentLimiter, validateRequest(providerConfigSchema), ctrl.createProvider);
router.put("/providers/:id", enrichmentLimiter, validateRequest(updateProviderConfigSchema), ctrl.updateProvider);
router.delete("/providers/:id", enrichmentLimiter, validateRequest(idParams), ctrl.deleteProvider);
router.post("/providers/test", enrichmentLimiter, validateRequest(testProviderSchema), ctrl.testProvider);

router.get("/suppression", validateRequest(listSuppressionsSchema), ctrl.listSuppressions);
router.post("/suppression", enrichmentLimiter, validateRequest(suppressionSchema), ctrl.createSuppression);
router.delete("/suppression/:id", enrichmentLimiter, validateRequest(idParams), ctrl.deleteSuppression);

router.post("/unsubscribe", enrichmentLimiter, validateRequest(unsubscribeSchema), ctrl.unsubscribe);
router.get("/unsubscribes", validateRequest(listSuppressionsSchema), ctrl.listUnsubscribes);

module.exports = router;
