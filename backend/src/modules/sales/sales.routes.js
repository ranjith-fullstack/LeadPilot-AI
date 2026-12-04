const express = require("express");
const authenticate = require("../../middleware/authenticate");
const validateRequest = require("../../middleware/validateRequest");
const { enrichmentLimiter } = require("../../middleware/rateLimiter");
const {
  createPipelineSchema,
  updatePipelineSchema,
  createStageSchema,
  updateStageSchema,
  createDealSchema,
  updateDealSchema,
  moveDealSchema,
  idParams,
  createActivitySchema,
  taskSchema,
  updateTaskSchema,
  listDealsSchema,
  listTasksSchema,
  analyticsSchema,
} = require("./sales.validation");
const ctrl = require("./sales.controller");

const router = express.Router();
router.use(authenticate);

router.get("/pipelines", ctrl.ensure);
router.post("/pipelines", enrichmentLimiter, validateRequest(createPipelineSchema), ctrl.createPipeline);
router.get("/pipelines/:id", validateRequest(idParams), ctrl.getPipeline);
router.put("/pipelines/:id", enrichmentLimiter, validateRequest(updatePipelineSchema), ctrl.updatePipeline);
router.post("/pipelines/:id/stages", enrichmentLimiter, validateRequest(createStageSchema), ctrl.createStage);
router.put("/pipeline-stages/:id", enrichmentLimiter, validateRequest(updateStageSchema), ctrl.updateStage);

router.post("/deals", enrichmentLimiter, validateRequest(createDealSchema), ctrl.createDeal);
router.get("/deals", validateRequest(listDealsSchema), ctrl.listDeals);
router.get("/deals/:id", validateRequest(idParams), ctrl.getDeal);
router.put("/deals/:id", enrichmentLimiter, validateRequest(updateDealSchema), ctrl.updateDeal);
router.post("/deals/:id/move", enrichmentLimiter, validateRequest(moveDealSchema), ctrl.moveDeal);
router.get("/deals/:id/activities", validateRequest(idParams), ctrl.listDealActivities);
router.post("/deals/:id/activities", enrichmentLimiter, validateRequest(createActivitySchema), ctrl.createDealActivity);

router.post("/tasks", enrichmentLimiter, validateRequest(taskSchema), ctrl.createTask);
router.get("/tasks", validateRequest(listTasksSchema), ctrl.listTasks);
router.get("/tasks/:id", validateRequest(idParams), ctrl.getTask);
router.put("/tasks/:id", enrichmentLimiter, validateRequest(updateTaskSchema), ctrl.updateTask);

router.get("/sales/analytics", validateRequest(analyticsSchema), ctrl.analytics);

module.exports = router;
