const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./emailDelivery.service");
const repo = require("./emailDelivery.repository");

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
  return fail(res, error.status || fallbackStatus, error.message || "Email delivery request failed", error.code ? { code: error.code } : null);
}

const enqueue = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.enqueueEmails({ organizationId, actorId: req.userId, input: req.body || {} });
    return created(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listJobs = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const skip = ((req.query.page || 1) - 1) * (req.query.limit || 25);
  const [items, total] = await Promise.all([
    repo.listJobs({ organizationId, status: req.query.status, campaignId: req.query.campaignId, skip, take: req.query.limit || 25 }),
    repo.countJobs({ organizationId, status: req.query.status, campaignId: req.query.campaignId }),
  ]);
  return ok(res, { items, pagination: { page: req.query.page || 1, limit: req.query.limit || 25, total, totalPages: Math.ceil(total / (req.query.limit || 25)) } });
});

const getJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const job = await repo.findJob(organizationId, req.params.id);
  if (!job) return fail(res, 404, "Email job not found");
  return ok(res, { job });
});

const retryJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const job = await service.retryJob({ organizationId, id: req.params.id });
    return ok(res, { job });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const cancelJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const job = await service.cancelJob({ organizationId, id: req.params.id });
    return ok(res, { job });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listProviders = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const configs = await service.listProviderConfigs(organizationId);
  return ok(res, { providers: configs });
});

const createProvider = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const config = await service.createProviderConfig({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { provider: config });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateProvider = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const config = await service.updateProviderConfig({ organizationId, id: req.params.id, data: req.body || {} });
    return ok(res, { provider: config });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const deleteProvider = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  const config = await repo.findProviderConfig(organizationId, req.params.id);
  if (!config) return fail(res, 404, "Provider configuration not found");
  await repo.deleteProviderConfig(req.params.id);
  return ok(res, { deleted: true, id: req.params.id });
});

const testProvider = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.testProvider({ organizationId, id: req.body?.id, inline: req.body?.inline });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const webhook = asyncHandler(async (req, res) => {
  const provider = req.params.provider;
  const result = await service.handleWebhook({
    provider,
    providerEventId: req.body?.eventId || req.body?.id || req.headers["x-event-id"],
    signature: req.headers["x-webhook-signature"] || req.headers["x-signature"],
    rawBody: null,
    payload: req.body,
    organizationId: req.query?.organizationId,
  });
  return ok(res, result);
});

const listSuppressions = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const skip = ((req.query.page || 1) - 1) * (req.query.limit || 25);
  const [items, total] = await Promise.all([
    repo.listSuppressions({ organizationId, skip, take: req.query.limit || 25 }),
    repo.countSuppressions(organizationId),
  ]);
  return ok(res, { items, pagination: { page: req.query.page || 1, limit: req.query.limit || 25, total, totalPages: Math.ceil(total / (req.query.limit || 25)) } });
});

const createSuppression = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const suppression = await service.createSuppression({ organizationId, email: req.body.email, reason: req.body.reason, source: req.body.source });
    return created(res, { suppression });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const deleteSuppression = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  const existing = await repo.listSuppressions({ organizationId, skip: 0, take: 10000 }).then((items) => items.find((item) => item.id === req.params.id));
  if (!existing) return fail(res, 404, "Suppression not found");
  await repo.deleteSuppression(req.params.id);
  return ok(res, { deleted: true, id: req.params.id });
});

const unsubscribe = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  const record = await service.unsubscribe({ organizationId, email: req.body.email, campaignId: req.body.campaignId, reason: req.body.reason });
  return created(res, { unsubscribe: record });
});

const unsubscribeToken = asyncHandler(async (req, res) => {
  try {
    const record = await service.processUnsubscribeToken(req.params.token);
    return ok(res, { unsubscribed: true, email: record.email });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listUnsubscribes = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const skip = ((req.query.page || 1) - 1) * (req.query.limit || 25);
  const [items, total] = await Promise.all([
    repo.listUnsubscribes({ organizationId, skip, take: req.query.limit || 25 }),
    repo.countUnsubscribes(organizationId),
  ]);
  return ok(res, { items, pagination: { page: req.query.page || 1, limit: req.query.limit || 25, total, totalPages: Math.ceil(total / (req.query.limit || 25)) } });
});

module.exports = {
  enqueue,
  listJobs,
  getJob,
  retryJob,
  cancelJob,
  listProviders,
  createProvider,
  updateProvider,
  deleteProvider,
  testProvider,
  webhook,
  listSuppressions,
  createSuppression,
  deleteSuppression,
  unsubscribe,
  unsubscribeToken,
  listUnsubscribes,
};
