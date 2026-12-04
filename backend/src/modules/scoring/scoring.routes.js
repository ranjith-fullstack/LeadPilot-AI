const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { scoringLimiter } = require("../../middleware/rateLimiter");
const {
  leadParams,
  leadHistorySchema,
  rankingSchema,
  bulkSchema,
  statisticsSchema,
  configurationSchema,
  updateConfigurationSchema,
} = require("./scoring.validation");
const ctrl = require("./scoring.controller");

// Mounted at both /api/scoring (module contract) and /api/v1/scoring
// (application convention). Both share the same authenticated router.
const router = express.Router();
router.use(authenticate);

router.get("/leads", validateRequest(rankingSchema), ctrl.listRanking);
router.get("/leads/:leadId/history", validateRequest(leadHistorySchema), ctrl.getHistory);
router.get("/leads/:leadId", validateRequest(leadParams), ctrl.getLeadScore);
router.post("/leads/:leadId/score", scoringLimiter, validateRequest(leadParams), ctrl.scoreLead);
router.post("/bulk", scoringLimiter, validateRequest(bulkSchema), ctrl.bulkScore);
router.get("/statistics", validateRequest(statisticsSchema), ctrl.statistics);
router.get("/configuration", validateRequest(configurationSchema), ctrl.getConfiguration);
router.put(
  "/configuration",
  scoringLimiter,
  validateRequest(updateConfigurationSchema),
  ctrl.updateConfiguration,
);

module.exports = router;
