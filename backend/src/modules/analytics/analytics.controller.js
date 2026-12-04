const asyncHandler = require("../../utils/asyncHandler");
const { ok, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./analytics.service");

async function resolveOrg(req, res) {
  const organizationId = req.query?.organizationId;
  if (!organizationId) {
    fail(res, 400, "organizationId required");
    return null;
  }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) {
    fail(res, 403, "Access denied");
    return null;
  }
  req.orgMembership = membership;
  return organizationId;
}

function failFromError(res, fallbackStatus, error) {
  return fail(res, error.status || fallbackStatus, error.message || "Analytics request failed", error.code ? { code: error.code } : null);
}

const overview = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.getOverview({ organizationId, campaignId: req.query.campaignId, from: req.query.from, to: req.query.to });
  return ok(res, data);
});

const campaigns = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.listCampaignAnalytics({ organizationId, from: req.query.from, to: req.query.to, limit: req.query.limit || 50 });
  return ok(res, { items: data });
});

const campaignDetail = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const data = await service.getCampaignAnalytics({ organizationId, campaignId: req.params.id, from: req.query.from, to: req.query.to });
    return ok(res, data);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const trends = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.getTrends({ organizationId, campaignId: req.query.campaignId, from: req.query.from, to: req.query.to });
  return ok(res, { items: data });
});

module.exports = { overview, campaigns, campaignDetail, trends };
