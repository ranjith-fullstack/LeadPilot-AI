const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  generateSchema,
  bulkSchema,
  draftParams,
  listDraftsSchema,
  templateSchema,
  listTemplatesSchema,
  settingsSchema,
  updateSettingsSchema,
  regenerateSchema,
} = require("./aiEmail.validation");
const ctrl = require("./aiEmail.controller");

const router = express.Router();
router.use(authenticate);

router.post("/generate", enrichmentLimiter, validateRequest(generateSchema), ctrl.generate);
router.post("/generate-bulk", enrichmentLimiter, validateRequest(bulkSchema), ctrl.generateBulk);
router.get("/drafts", validateRequest(listDraftsSchema), ctrl.listDrafts);
router.get("/drafts/:id", validateRequest(draftParams), ctrl.getDraft);
router.put("/drafts/:id", enrichmentLimiter, validateRequest(draftParams), ctrl.updateDraft);
router.delete("/drafts/:id", enrichmentLimiter, validateRequest(draftParams), ctrl.deleteDraft);
router.post("/drafts/:id/regenerate", enrichmentLimiter, validateRequest(regenerateSchema), ctrl.regenerateDraft);
router.post("/templates", enrichmentLimiter, validateRequest(templateSchema), ctrl.createTemplate);
router.get("/templates", validateRequest(listTemplatesSchema), ctrl.listTemplates);
router.get("/settings", validateRequest(settingsSchema), ctrl.getSettings);
router.put("/settings", enrichmentLimiter, validateRequest(updateSettingsSchema), ctrl.updateSettings);

module.exports = router;
