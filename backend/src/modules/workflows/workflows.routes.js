const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const { workflowSchema, updateSchema, idParams, executionParams, versionParams, eventSchema } = require("./workflows.validation");
const ctrl = require("./workflows.controller");

const router = express.Router();
router.use(authenticate);

router.post("/", enrichmentLimiter, validateRequest(workflowSchema), ctrl.create);
router.post("/events", enrichmentLimiter, validateRequest(eventSchema), ctrl.dispatchEvent);
router.get("/", ctrl.list);
router.get("/executions/:id", validateRequest(executionParams), ctrl.getExecution);
router.get("/:id/versions", validateRequest(idParams), ctrl.listVersions);
router.post("/:id/versions/:version/restore", enrichmentLimiter, validateRequest(versionParams), ctrl.restoreVersion);
router.get("/:id", validateRequest(idParams), ctrl.get);
router.put("/:id", enrichmentLimiter, validateRequest(updateSchema), ctrl.update);
router.delete("/:id", enrichmentLimiter, validateRequest(idParams), ctrl.remove);
router.post("/:id/validate", enrichmentLimiter, validateRequest(idParams), ctrl.validate);
router.post("/:id/publish", enrichmentLimiter, validateRequest(idParams), ctrl.publish);
router.post("/:id/pause", enrichmentLimiter, validateRequest(idParams), ctrl.pause);
router.post("/:id/resume", enrichmentLimiter, validateRequest(idParams), ctrl.resume);
router.post("/:id/duplicate", enrichmentLimiter, validateRequest(idParams), ctrl.duplicate);
router.post("/:id/test", enrichmentLimiter, validateRequest(idParams), ctrl.test);
router.get("/:id/executions", validateRequest(idParams), ctrl.executions);

module.exports = router;
