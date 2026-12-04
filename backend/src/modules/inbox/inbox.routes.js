const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  mailboxSchema,
  idParams,
  conversationParams,
  listConversationsSchema,
  replySchema,
  forwardSchema,
  assignSchema,
  searchSchema,
  syncParams,
} = require("./inbox.validation");
const ctrl = require("./inbox.controller");

const router = express.Router();
router.use(authenticate);

router.post("/mailboxes", enrichmentLimiter, validateRequest(mailboxSchema), ctrl.createMailbox);
router.get("/mailboxes", ctrl.listMailboxes);
router.post("/mailboxes/:id/test", enrichmentLimiter, validateRequest(syncParams), ctrl.testMailbox);
router.post("/mailboxes/:id/sync", enrichmentLimiter, validateRequest(syncParams), ctrl.syncMailbox);

router.get("/conversations", validateRequest(listConversationsSchema), ctrl.listConversations);
router.get("/conversations/:id", validateRequest(conversationParams), ctrl.getConversation);
router.put("/conversations/:id", enrichmentLimiter, validateRequest(conversationParams), ctrl.updateConversation);
router.post("/conversations/:id/reply", enrichmentLimiter, validateRequest(replySchema), ctrl.replyConversation);
router.post("/conversations/:id/forward", enrichmentLimiter, validateRequest(forwardSchema), ctrl.forwardConversation);
router.post("/conversations/:id/assign", enrichmentLimiter, validateRequest(assignSchema), ctrl.assignConversation);
router.post("/conversations/:id/read", enrichmentLimiter, validateRequest(conversationParams), ctrl.markRead);
router.post("/conversations/:id/archive", enrichmentLimiter, validateRequest(conversationParams), ctrl.archiveConversation);

router.get("/search", validateRequest(searchSchema), ctrl.searchConversations);

module.exports = router;
