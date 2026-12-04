const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  chatSchema,
  conversationParams,
  actionParams,
  recommendationParams,
  recommendationsQuery,
  conversationListQuery,
  actionsQuery,
} = require("./aiAssistant.validation");
const ctrl = require("./aiAssistant.controller");

const router = express.Router();
router.use(authenticate);

router.post("/chat", enrichmentLimiter, validateRequest(chatSchema), ctrl.chat);

router.get("/conversations", validateRequest(conversationListQuery), ctrl.listConversations);
router.get("/conversations/:id", validateRequest(conversationParams), ctrl.getConversation);
router.delete("/conversations/:id", enrichmentLimiter, validateRequest(conversationParams), ctrl.deleteConversation);
router.post("/conversations/:id/clear", enrichmentLimiter, validateRequest(conversationParams), ctrl.clearConversation);

router.get("/recommendations", validateRequest(recommendationsQuery), ctrl.listRecommendations);
router.post(
  "/recommendations/:id/dismiss",
  enrichmentLimiter,
  validateRequest(recommendationParams),
  ctrl.dismissRecommendation,
);

router.get("/actions", validateRequest(actionsQuery), ctrl.listActions);
router.post("/actions/:id/approve", enrichmentLimiter, validateRequest(actionParams), ctrl.approveAction);
router.post("/actions/:id/reject", enrichmentLimiter, validateRequest(actionParams), ctrl.rejectAction);

module.exports = router;
