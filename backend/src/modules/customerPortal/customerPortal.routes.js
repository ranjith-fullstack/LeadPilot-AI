const express = require("express");
const customerAuthenticate = require("../../middleware/customerAuthenticate");
const authenticate = require("../../middleware/authenticate");
const { authLimiter, passwordResetLimiter, enrichmentLimiter } = require("../../middleware/rateLimiter");
const ctrl = require("./customerPortal.controller");

const router = express.Router();

router.post("/auth/activate", authLimiter, ctrl.activate);
router.post("/auth/login", authLimiter, ctrl.login);
router.post("/auth/forgot-password", passwordResetLimiter, ctrl.forgotPassword);
router.post("/auth/reset-password", passwordResetLimiter, ctrl.resetPassword);
router.post("/auth/verify-email", enrichmentLimiter, ctrl.verifyEmail);

router.use(customerAuthenticate);
router.post("/auth/logout", ctrl.logout);
router.get("/dashboard", ctrl.dashboard);
router.get("/proposals", ctrl.listProposals);
router.get("/proposals/:id", ctrl.getProposal);
router.get("/proposals/:id/pdf", ctrl.getProposalPdf);
router.post("/proposals/:id/accept", enrichmentLimiter, ctrl.acceptProposal);
router.post("/proposals/:id/reject", enrichmentLimiter, ctrl.rejectProposal);
router.post("/proposals/:id/request-changes", enrichmentLimiter, ctrl.requestChanges);
router.get("/invoices", ctrl.listInvoices);
router.get("/invoices/:id", ctrl.getInvoice);
router.get("/invoices/:id/pdf", ctrl.getInvoicePdf);
router.get("/invoices/:id/receipt", ctrl.getInvoiceReceipt);
router.get("/projects", ctrl.listProjects);
router.get("/projects/:id", ctrl.getProject);
router.post("/messages", enrichmentLimiter, ctrl.createMessage);
router.get("/messages", ctrl.listMessages);
router.get("/profile", ctrl.getProfile);
router.put("/profile", enrichmentLimiter, ctrl.updateProfile);

const internalRouter = express.Router();
internalRouter.use(authenticate);
internalRouter.post("/invitations", enrichmentLimiter, ctrl.invite);

module.exports = { router, internalRouter };
