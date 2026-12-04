const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./sales.service");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query?.organizationId || (req.body && req.body.organizationId);
  if (!organizationId) {
    fail(res, 400, "organizationId required");
    return null;
  }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) {
    fail(res, 403, "Access denied");
    return null;
  }
  if (write && !isAtLeast(membership.role, "MEMBER")) {
    fail(res, 403, "Insufficient permissions");
    return null;
  }
  req.orgMembership = membership;
  return organizationId;
}

function failFromError(res, fallbackStatus, error) {
  return fail(res, error.status || fallbackStatus, error.message || "Sales request failed", error.code ? { code: error.code } : null);
}

const ensure = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const pipelines = await service.listPipelines(organizationId, req.userId);
  return ok(res, { items: pipelines });
});

const createPipeline = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const pipeline = await service.createPipeline({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { pipeline });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const getPipeline = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const pipeline = await service.getPipeline(organizationId, req.params.id);
    return ok(res, { pipeline });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updatePipeline = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const pipeline = await service.updatePipeline({ organizationId, id: req.params.id, data: req.body || {} });
    return ok(res, { pipeline });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const createStage = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const stage = await service.createStage({ organizationId, pipelineId: req.params.id, data: req.body || {} });
    return created(res, { stage });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateStage = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const stage = await service.updateStage({ organizationId, id: req.params.id, data: req.body || {} });
    return ok(res, { stage });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const createDeal = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const deal = await service.createDeal({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { deal });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listDeals = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listDeals({ organizationId, filters: req.query || {} });
  return ok(res, result);
});

const getDeal = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const deal = await service.getDeal(organizationId, req.params.id);
    return ok(res, { deal });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateDeal = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const deal = await service.updateDeal({ organizationId, id: req.params.id, actorId: req.userId, data: req.body || {} });
    return ok(res, { deal });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const moveDeal = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const deal = await service.moveDeal({ organizationId, id: req.params.id, actorId: req.userId, stageId: req.body.stageId, lostReason: req.body.lostReason });
    return ok(res, { deal });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listDealActivities = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const activities = await service.listActivities(organizationId, req.params.id);
    return ok(res, { items: activities });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const createDealActivity = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const activity = await service.createActivity({ organizationId, dealId: req.params.id, actorId: req.userId, data: req.body || {} });
    return created(res, { activity });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const createTask = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const task = await service.createTask({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { task });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listTasks = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listTasks({ organizationId, filters: req.query || {} });
  return ok(res, result);
});

const getTask = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const task = await service.getTask(organizationId, req.params.id);
    return ok(res, { task });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateTask = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const task = await service.updateTask({ organizationId, id: req.params.id, data: req.body || {} });
    return ok(res, { task });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const analytics = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.getAnalytics({ organizationId, pipelineId: req.query.pipelineId });
  return ok(res, data);
});

module.exports = {
  ensure,
  createPipeline,
  getPipeline,
  updatePipeline,
  createStage,
  updateStage,
  createDeal,
  listDeals,
  getDeal,
  updateDeal,
  moveDeal,
  listDealActivities,
  createDealActivity,
  createTask,
  listTasks,
  getTask,
  updateTask,
  analytics,
};
