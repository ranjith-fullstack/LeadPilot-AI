const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  ruleSchema,
  updateRuleSchema,
  idParams,
  listExecutionsSchema,
  engagementSchema,
} = require("./followups.validation");
const ctrl = require("./followups.controller");

const leadRouter = express.Router();
leadRouter.use(authenticate);
leadRouter.post("/:leadId/engagement", enrichmentLimiter, validateRequest(engagementSchema), ctrl.createEngagement);

const router = express.Router();
router.use(authenticate);
router.post("/rules", enrichmentLimiter, validateRequest(ruleSchema), ctrl.createRule);
router.get("/rules", ctrl.listRules);
router.put("/rules/:id", enrichmentLimiter, validateRequest(updateRuleSchema), ctrl.updateRule);
router.delete("/rules/:id", enrichmentLimiter, validateRequest(idParams), ctrl.deleteRule);
router.post("/:id/approve", enrichmentLimiter, validateRequest(idParams), ctrl.approveExecution);
router.post("/:id/cancel", enrichmentLimiter, validateRequest(idParams), ctrl.cancelExecution);
router.get("/executions", validateRequest(listExecutionsSchema), ctrl.listExecutions);

module.exports = { router, leadRouter };
