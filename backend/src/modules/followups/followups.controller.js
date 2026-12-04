const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./followups.service");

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
  return fail(res, error.status || fallbackStatus, error.message || "Follow-up request failed", error.code ? { code: error.code } : null);
}

const createRule = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const rule = await service.createRule({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { rule });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listRules = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const rules = await service.listRules({ organizationId });
  return ok(res, { items: rules });
});

const updateRule = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const rule = await service.updateRule({ organizationId, id: req.params.id, data: req.body || {} });
    return ok(res, { rule });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const deleteRule = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.deleteRule({ organizationId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const approveExecution = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const execution = await service.approveExecution({ organizationId, id: req.params.id, actorId: req.userId });
    return ok(res, { execution });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const cancelExecution = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const execution = await service.cancelExecution({ organizationId, id: req.params.id, actorId: req.userId });
    return ok(res, { execution });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listExecutions = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listExecutions({ organizationId, status: req.query.status, page: req.query.page || 1, limit: req.query.limit || 50 });
  return ok(res, result);
});

const createEngagement = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const event = await service.createEngagementEvent({ organizationId, leadId: req.params.leadId, type: req.body.type, source: req.body.source, metadata: req.body.metadata });
    return created(res, { event });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

module.exports = {
  createRule,
  listRules,
  updateRule,
  deleteRule,
  approveExecution,
  cancelExecution,
  listExecutions,
  createEngagement,
};
