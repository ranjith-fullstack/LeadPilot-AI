const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const { listPaymentsSchema, refundSchema } = require("./invoices.validation");
const ctrl = require("./invoices.controller");

const router = express.Router();

// Webhook - no auth, signature verified
router.post("/webhooks/:provider", ctrl.webhook);

router.use(authenticate);
router.get("/", validateRequest(listPaymentsSchema), ctrl.listPayments);
router.post("/:id/refund", enrichmentLimiter, validateRequest(refundSchema), ctrl.refund);

module.exports = router;
