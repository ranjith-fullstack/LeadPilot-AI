const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const { createInvoiceSchema, updateInvoiceSchema, listInvoicesSchema, simpleSchema, idParams, paymentSchema, listPaymentsSchema, providerConfigSchema } = require("./invoices.validation");
const ctrl = require("./invoices.controller");

const router = express.Router();
router.use(authenticate);

router.get("/payment-providers", ctrl.listProviderConfigs);
router.post("/payment-providers", enrichmentLimiter, validateRequest(providerConfigSchema), ctrl.saveProviderConfig);

router.post("/", enrichmentLimiter, validateRequest(createInvoiceSchema), ctrl.create);
router.get("/", validateRequest(listInvoicesSchema), ctrl.list);
router.get("/overdue", ctrl.overdue);
router.get("/:id", validateRequest(idParams), ctrl.get);
router.put("/:id", enrichmentLimiter, validateRequest(updateInvoiceSchema), ctrl.update);
router.post("/:id/approve", enrichmentLimiter, validateRequest(simpleSchema), ctrl.approve);
router.post("/:id/issue", enrichmentLimiter, validateRequest(simpleSchema), ctrl.issue);
router.post("/:id/export-pdf", enrichmentLimiter, validateRequest(idParams), ctrl.exportPdf);
router.post("/:id/payments", enrichmentLimiter, validateRequest(paymentSchema), ctrl.addPayment);
router.get("/:id/payments", validateRequest(idParams), ctrl.getPayments);
router.get("/:id/activities", validateRequest(idParams), ctrl.activities);

module.exports = router;
