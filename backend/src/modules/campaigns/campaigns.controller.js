const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./campaigns.service");
const billing = require("../billing/billing.service");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query?.organizationId || (req.body && req.body.organizationId);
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
  req.orgMembership = membership;
  return organizationId;
}

function failFromError(res, fallbackStatus, error) {
  return fail(res, error.status || fallbackStatus, error.message || "Campaign request failed", error.code ? { code: error.code } : null);
}

const create = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  let reserved = false;
  try {
    await billing.enforceUsage({ organizationId, metric: "campaigns", quantity: 1, source: "campaigns" });
    reserved = true;
    const campaign = await service.createCampaign({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { campaign });
  } catch (error) {
    if (reserved) await billing.releaseUsage({ organizationId, metric: "campaigns", quantity: 1, source: "campaigns" }).catch(() => {});
    return failFromError(res, 400, error);
  }
});

const list = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listCampaigns({
    organizationId,
    status: req.query.status,
    search: req.query.search,
    page: req.query.page || 1,
    limit: req.query.limit || 25,
  });
  return ok(res, result);
});

const get = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const campaign = await service.getCampaign({ organizationId, campaignId: req.params.id });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const update = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const campaign = await service.updateCampaign({
      organizationId,
      campaignId: req.params.id,
      actorId: req.userId,
      data: req.body || {},
    });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const remove = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.deleteCampaign({ organizationId, campaignId: req.params.id, actorId: req.userId });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const addRecipients = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.addRecipients({
      organizationId,
      campaignId: req.params.id,
      actorId: req.userId,
      leadIds: req.body.leadIds,
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const removeRecipient = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.removeRecipient({
      organizationId,
      campaignId: req.params.id,
      recipientId: req.params.recipientId,
      actorId: req.userId,
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const preview = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const result = await service.previewCampaign({ organizationId, campaignId: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const approve = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const campaign = await service.approveCampaign({
      organizationId,
      campaignId: req.params.id,
      actorId: req.userId,
      notes: req.body?.notes,
    });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const schedule = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const campaign = await service.scheduleCampaign({
      organizationId,
      campaignId: req.params.id,
      actorId: req.userId,
      schedule: req.body || {},
    });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const pause = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const campaign = await service.pauseCampaign({ organizationId, campaignId: req.params.id, actorId: req.userId });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const resume = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const campaign = await service.resumeCampaign({ organizationId, campaignId: req.params.id, actorId: req.userId });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const cancel = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const campaign = await service.cancelCampaign({ organizationId, campaignId: req.params.id, actorId: req.userId });
    return ok(res, { campaign });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

module.exports = {
  create,
  list,
  get,
  update,
  remove,
  addRecipients,
  removeRecipient,
  preview,
  approve,
  schedule,
  pause,
  resume,
  cancel,
};
