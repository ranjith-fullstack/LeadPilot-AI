const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const { executionParams } = require("./workflows.validation");
const ctrl = require("./workflows.controller");

const router = express.Router();
router.use(authenticate);

router.get("/:id", validateRequest(executionParams), ctrl.getExecution);
router.post("/:id/cancel", enrichmentLimiter, validateRequest(executionParams), ctrl.cancelExecution);

module.exports = router;
