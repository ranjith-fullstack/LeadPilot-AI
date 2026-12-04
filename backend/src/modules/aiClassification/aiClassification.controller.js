const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./aiClassification.service");
const repo = require("./aiClassification.repository");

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
  return fail(res, error.status || fallbackStatus, error.message || "Classification request failed", error.code ? { code: error.code } : null);
}

const classifyMessage = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.classifyMessage({ organizationId, messageId: req.params.messageId, actorId: req.userId, useAi: req.body?.useAi !== false });
    return created(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const bulkClassify = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.bulkClassify({ organizationId, messageIds: req.body.messageIds, actorId: req.userId, useAi: req.body?.useAi !== false });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const getMessageClassification = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const classification = await service.getClassification({ organizationId, messageId: req.params.messageId });
    return ok(res, { classification });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const history = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listHistory({ organizationId, page: req.query.page || 1, limit: req.query.limit || 50 });
  return ok(res, result);
});

const statistics = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.getStatistics({ organizationId });
  return ok(res, result);
});

const review = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const classification = await service.reviewClassification({ organizationId, id: req.params.id, data: req.body || {}, actorId: req.userId });
    return ok(res, { classification });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const approveAction = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const recommendation = await service.approveAction({ organizationId, id: req.params.id, actorId: req.userId });
    return ok(res, { recommendation });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

module.exports = {
  classifyMessage,
  bulkClassify,
  getMessageClassification,
  history,
  statistics,
  review,
  approveAction,
};
