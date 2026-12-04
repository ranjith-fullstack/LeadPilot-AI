const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./workflows.service");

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
  return fail(res, error.status || fallbackStatus, error.message || "Workflow request failed", error.code ? { code: error.code } : null);
}

const list = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const items = await service.listWorkflows(organizationId);
  return ok(res, { items });
});

const create = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.createWorkflow({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const get = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const workflow = await service.getWorkflow({ organizationId, id: req.params.id });
    return ok(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const update = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.updateWorkflow({ organizationId, id: req.params.id, data: req.body || {} });
    return ok(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const remove = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.deleteWorkflow({ organizationId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const validate = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.validateWorkflow({ organizationId, workflowId: req.params.id });
  return ok(res, result);
});

const publish = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.publishWorkflow({ organizationId, id: req.params.id, actorId: req.userId });
    return ok(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const pause = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.pauseWorkflow({ organizationId, id: req.params.id });
    return ok(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const resume = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.resumeWorkflow({ organizationId, id: req.params.id });
    return ok(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const duplicate = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.duplicateWorkflow({ organizationId, id: req.params.id, actorId: req.userId });
    return created(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const test = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const execution = await service.testWorkflow({ organizationId, id: req.params.id, actorId: req.userId, payload: req.body?.payload || {} });
    return ok(res, { execution });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const executions = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const items = await service.listExecutions({ organizationId, workflowId: req.params.id });
  return ok(res, { items });
});

const getExecution = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const execution = await service.getExecution({ organizationId, id: req.params.id });
    return ok(res, { execution });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const cancelExecution = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const execution = await service.cancelExecution({ organizationId, id: req.params.id });
    return ok(res, { execution });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const dispatchEvent = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.dispatchEvent({
      organizationId,
      triggerType: req.body.triggerType,
      payload: req.body.payload || {},
      actorId: req.userId,
      idempotencyKey: req.body.idempotencyKey || null,
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listVersions = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const versions = await service.listVersions({ organizationId, workflowId: req.params.id });
    return ok(res, { versions });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const restoreVersion = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const workflow = await service.restoreVersion({ organizationId, workflowId: req.params.id, version: req.params.version });
    return ok(res, { workflow });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

module.exports = {
  list,
  create,
  get,
  update,
  remove,
  validate,
  publish,
  pause,
  resume,
  duplicate,
  test,
  executions,
  getExecution,
  cancelExecution,
  dispatchEvent,
  listVersions,
  restoreVersion,
};
