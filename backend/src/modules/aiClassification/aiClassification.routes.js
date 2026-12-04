const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  messageParams,
  bulkSchema,
  idParams,
  historySchema,
  statisticsSchema,
} = require("./aiClassification.validation");
const ctrl = require("./aiClassification.controller");

const router = express.Router();
router.use(authenticate);

router.post("/messages/:messageId", enrichmentLimiter, validateRequest(messageParams), ctrl.classifyMessage);
router.post("/bulk", enrichmentLimiter, validateRequest(bulkSchema), ctrl.bulkClassify);
router.get("/messages/:messageId", validateRequest(messageParams), ctrl.getMessageClassification);
router.get("/history", validateRequest(historySchema), ctrl.history);
router.get("/statistics", validateRequest(statisticsSchema), ctrl.statistics);
router.put("/:id/review", enrichmentLimiter, validateRequest(idParams), ctrl.review);
router.post("/:id/approve-action", enrichmentLimiter, validateRequest(idParams), ctrl.approveAction);

module.exports = router;
