const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { analyticsQuery, idParams } = require("./analytics.validation");
const ctrl = require("./analytics.controller");

const router = express.Router();
router.use(authenticate);
router.get("/overview", validateRequest(analyticsQuery), ctrl.overview);
router.get("/campaigns", validateRequest(analyticsQuery), ctrl.campaigns);
router.get("/campaigns/:id", validateRequest(idParams), ctrl.campaignDetail);
router.get("/trends", validateRequest(analyticsQuery), ctrl.trends);

module.exports = router;
