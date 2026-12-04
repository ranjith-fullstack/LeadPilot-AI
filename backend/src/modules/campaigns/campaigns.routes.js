const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  createCampaignSchema,
  updateCampaignSchema,
  idParams,
  recipientParams,
  addRecipientsSchema,
  approveSchema,
  scheduleSchema,
  listCampaignsSchema,
} = require("./campaigns.validation");
const ctrl = require("./campaigns.controller");

const router = express.Router();
router.use(authenticate);

router.post("/", enrichmentLimiter, validateRequest(createCampaignSchema), ctrl.create);
router.get("/", validateRequest(listCampaignsSchema), ctrl.list);
router.get("/:id", validateRequest(idParams), ctrl.get);
router.put("/:id", enrichmentLimiter, validateRequest(updateCampaignSchema), ctrl.update);
router.delete("/:id", enrichmentLimiter, validateRequest(idParams), ctrl.remove);
router.post("/:id/recipients", enrichmentLimiter, validateRequest(addRecipientsSchema), ctrl.addRecipients);
router.delete("/:id/recipients/:recipientId", enrichmentLimiter, validateRequest(recipientParams), ctrl.removeRecipient);
router.post("/:id/preview", validateRequest(idParams), ctrl.preview);
router.post("/:id/approve", enrichmentLimiter, validateRequest(approveSchema), ctrl.approve);
router.post("/:id/schedule", enrichmentLimiter, validateRequest(scheduleSchema), ctrl.schedule);
router.post("/:id/pause", enrichmentLimiter, validateRequest(idParams), ctrl.pause);
router.post("/:id/resume", enrichmentLimiter, validateRequest(idParams), ctrl.resume);
router.post("/:id/cancel", enrichmentLimiter, validateRequest(idParams), ctrl.cancel);

module.exports = router;
