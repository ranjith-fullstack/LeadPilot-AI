const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { loadMembershipFromQuery } = require("../../middleware/organization");
const { dateRangeSchema } = require("./dashboard.validation");
const ctrl = require("./dashboard.controller");

const router = express.Router();

router.use(authenticate);
router.use(loadMembershipFromQuery);

router.get("/summary", validateRequest(dateRangeSchema), ctrl.summary);
router.get("/lead-trends", validateRequest(dateRangeSchema), ctrl.leadTrends);
router.get("/lead-sources", validateRequest(dateRangeSchema), ctrl.leadSources);
router.get("/lead-status", validateRequest(dateRangeSchema), ctrl.leadStatus);
router.get("/pipeline-summary", ctrl.pipelineSummary);
router.get("/recent-activity", ctrl.recentActivity);
router.get("/upcoming-followups", ctrl.upcomingFollowups);
router.get("/recent-leads", ctrl.recentLeads);
router.get("/verification-summary", ctrl.verificationSummary);

module.exports = router;
