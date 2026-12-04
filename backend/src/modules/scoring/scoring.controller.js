const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const { CATEGORY_DEFINITIONS } = require("./scoring.constants");
const service = require("./scoring.service");

async function resolveOrg(req, res, { write = false, admin = false } = {}) {
  const organizationId =
    req.query?.organizationId || (req.body && req.body.organizationId);
  if (!organizationId) {
    fail(res, 400, "organizationId required");
    return null;
  }

  const membership = await prisma.membership.findFirst({
    where: { organizationId, userId: req.userId, status: "ACTIVE" },
  });
  if (!membership) {
    fail(res, 403, "Access denied");
    return null;
  }
  if (write && !isAtLeast(membership.role, "MEMBER")) {
    fail(res, 403, "Insufficient permissions");
    return null;
  }
  if (admin && !isAtLeast(membership.role, "ADMIN")) {
    fail(res, 403, "Only an administrator can change scoring configuration");
    return null;
  }

  req.orgMembership = membership;
  return organizationId;
}

function failFromError(res, fallbackStatus, error) {
  return fail(
    res,
    error.status || fallbackStatus,
    error.message || "Scoring request failed",
    error.code ? { code: error.code } : null,
  );
}

const scoreLead = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const result = await service.scoreLead({
      organizationId,
      leadId: req.params.leadId,
      actorId: req.userId,
      useAi: req.body?.useAi,
      force: req.body?.force === true,
      reason: req.body?.reason || "MANUAL",
    });

    const data = {
      score: result.score,
      deduplicated: result.deduplicated,
      deduplicationReason: result.deduplicationReason || null,
      previousScore: result.previousScore,
    };
    return result.deduplicated ? ok(res, data) : created(res, data);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const getLeadScore = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  try {
    const score = await service.getLatestScore({
      organizationId,
      leadId: req.params.leadId,
    });
    return ok(res, {
      score,
      found: Boolean(score),
      categoryDefinitions: CATEGORY_DEFINITIONS,
    });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const getHistory = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  try {
    const result = await service.getHistory({
      organizationId,
      leadId: req.params.leadId,
      page: req.query.page || 1,
      limit: req.query.limit || 20,
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listRanking = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  try {
    const result = await service.listRanking({
      organizationId,
      page: req.query.page || 1,
      limit: req.query.limit || 25,
      category: req.query.category,
      search: req.query.search,
      outdated: req.query.outdated,
      sortBy: req.query.sortBy || "totalScore",
      sortOrder: req.query.sortOrder || "desc",
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const bulkScore = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const result = await service.bulkScore({
      organizationId,
      leadIds: req.body.leadIds,
      actorId: req.userId,
      useAi: req.body.useAi === true,
      force: req.body.force === true,
      reason: req.body.reason || "BULK",
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const statistics = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  try {
    const result = await service.getStatistics({ organizationId });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const getConfiguration = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  try {
    const configuration = await service.getConfiguration({
      organizationId,
      actorId: req.userId,
    });
    return ok(res, { configuration });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateConfiguration = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true, admin: true });
  if (!organizationId) return;

  try {
    const configuration = await service.updateConfiguration({
      organizationId,
      actorId: req.userId,
      weights: req.body.weights,
      autoRescore: req.body.autoRescore,
      preferAi: req.body.preferAi,
      aiModel: req.body.aiModel,
    });
    return ok(res, { configuration });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

module.exports = {
  scoreLead,
  getLeadScore,
  getHistory,
  listRanking,
  bulkScore,
  statistics,
  getConfiguration,
  updateConfiguration,
};
