const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { verificationLimiter } = require("../../middleware/rateLimiter");
const {
  leadParams,
  listVerificationsSchema,
  bulkSchema,
  jobParams,
  summarySchema,
  listJobsSchema,
} = require("./verification.validation");
const ctrl = require("./verification.controller");

// Mounted at /api/v1/leads so single-lead verification is addressed from the
// lead whose email is checked.
const leadRouter = express.Router();
leadRouter.use(authenticate);
leadRouter.post(
  "/:leadId/verify-email",
  verificationLimiter,
  validateRequest(leadParams),
  ctrl.verifyLead,
);
leadRouter.get(
  "/:leadId/verifications",
  validateRequest(listVerificationsSchema),
  ctrl.listLeadVerifications,
);

// Mounted at /api/v1/verification.
const router = express.Router();
router.use(authenticate);
router.post("/bulk", verificationLimiter, validateRequest(bulkSchema), ctrl.bulkVerify);
router.get("/summary", validateRequest(summarySchema), ctrl.summary);
router.get("/jobs", validateRequest(listJobsSchema), ctrl.listJobs);
router.get("/jobs/:jobId", validateRequest(jobParams), ctrl.getJob);
router.post("/jobs/:jobId/retry", verificationLimiter, validateRequest(jobParams), ctrl.retryJob);
router.post("/jobs/:jobId/cancel", verificationLimiter, validateRequest(jobParams), ctrl.cancelJob);

module.exports = { router, leadRouter };
