const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  createEnrichmentSchema,
  leadIdParams,
  jobParams,
  recordParams,
  bulkAcceptSchema,
} = require("./enrichment.validation");
const ctrl = require("./enrichment.controller");

// Mounted at /api/v1/leads so enrichment is addressed from the lead it changes.
const leadRouter = express.Router();
leadRouter.use(authenticate);
leadRouter.post("/:leadId/enrichment", enrichmentLimiter, validateRequest(createEnrichmentSchema), ctrl.startEnrichment);
leadRouter.get("/:leadId/enrichment/history", validateRequest(leadIdParams), ctrl.getHistory);
leadRouter.get("/:leadId/enrichment/suggestions", validateRequest(leadIdParams), ctrl.getSuggestions);
leadRouter.get("/:leadId/website-snapshot", validateRequest(leadIdParams), ctrl.getSnapshot);

// Mounted at /api/v1/enrichment.
const router = express.Router();
router.use(authenticate);
router.get("/jobs/:jobId", validateRequest(jobParams), ctrl.getJob);
router.post("/records/bulk-accept", enrichmentLimiter, validateRequest(bulkAcceptSchema), ctrl.bulkAccept);
router.post("/records/:recordId/accept", enrichmentLimiter, validateRequest(recordParams), ctrl.acceptRecord);
router.post("/records/:recordId/reject", enrichmentLimiter, validateRequest(recordParams), ctrl.rejectRecord);

module.exports = { router, leadRouter };
