const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  createProposalSchema,
  updateProposalSchema,
  listProposalsSchema,
  generateSchema,
  shareSchema,
  simpleActionSchema,
  idParams,
  templateSchema,
} = require("./proposals.validation");
const ctrl = require("./proposals.controller");

const router = express.Router();

// Public customer proposal view (no auth)
router.get("/public/:token", ctrl.publicGet);

router.use(authenticate);

router.get("/templates", ctrl.listTemplates);
router.post("/templates", enrichmentLimiter, validateRequest(templateSchema), ctrl.createTemplate);

router.post("/", enrichmentLimiter, validateRequest(createProposalSchema), ctrl.create);
router.get("/", validateRequest(listProposalsSchema), ctrl.list);
router.get("/:id", validateRequest(idParams), ctrl.get);
router.put("/:id", enrichmentLimiter, validateRequest(updateProposalSchema), ctrl.update);
router.delete("/:id", enrichmentLimiter, validateRequest(idParams), ctrl.remove);
router.post("/:id/generate-ai", enrichmentLimiter, validateRequest(generateSchema), ctrl.generateAi);
router.post("/:id/approve", enrichmentLimiter, validateRequest(simpleActionSchema), ctrl.approve);
router.post("/:id/export-pdf", enrichmentLimiter, validateRequest(idParams), ctrl.exportPdf);
router.post("/:id/share", enrichmentLimiter, validateRequest(shareSchema), ctrl.share);
router.post("/:id/revoke-link", enrichmentLimiter, validateRequest(simpleActionSchema), ctrl.revokeLink);
router.get("/:id/activities", validateRequest(idParams), ctrl.activities);

module.exports = router;
