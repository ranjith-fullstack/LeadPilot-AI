const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { discoveryLimiter } = require("../../middleware/rateLimiter");
const { searchSchema, resultsQuerySchema, jobQuerySchema, bulkSaveSchema } = require("./discovery.validation");
const ctrl = require("./discovery.controller");

const router = express.Router();
router.use(authenticate);

router.get("/providers", ctrl.listProviders);
router.get("/providers/:provider/health", ctrl.providerHealth);

router.post("/search", discoveryLimiter, validateRequest(searchSchema), ctrl.search);
router.get("/jobs", validateRequest(jobQuerySchema), ctrl.listJobs);
router.get("/jobs/:jobId", validateRequest(jobQuerySchema), ctrl.getJob);
router.get("/jobs/:jobId/results", validateRequest(resultsQuerySchema), ctrl.getResults);
router.post("/jobs/:jobId/cancel", discoveryLimiter, ctrl.cancelJob);
router.get("/results/:resultId", ctrl.getResult);
router.post("/results/:resultId/save-as-lead", discoveryLimiter, ctrl.saveAsLead);
router.post("/bulk-save", discoveryLimiter, validateRequest(bulkSaveSchema), ctrl.bulkSave);

module.exports = router;
