const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const service = require("./discovery.service");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query.organizationId || (req.body && req.body.organizationId);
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

const search = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  const job = await service.createSearchJob({
    organizationId,
    userId: req.userId,
    criteria: { ...req.body, organizationId },
  });
  return created(res, { jobId: job.id, status: job.status, provider: job.provider });
});

const listJobs = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const jobs = await service.listJobs(organizationId);
  return ok(res, { items: jobs, total: jobs.length });
});

const getJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const job = await service.getJob(req.params.jobId, organizationId);
  if (!job) return fail(res, 404, "Discovery job not found");
  return ok(res, { job });
});

const getResults = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.getResults(req.params.jobId, organizationId, req.query);
  if (!data) return fail(res, 404, "Discovery job not found");
  return ok(res, data);
});

const getResult = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.getResult(req.params.resultId, organizationId);
  if (!result) return fail(res, 404, "Discovery result not found");
  return ok(res, { result });
});

const saveAsLead = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const data = await service.saveAsLead(req.params.resultId, organizationId, req.userId);
    return ok(res, data);
  } catch (error) {
    return fail(res, error.status || 400, error.message);
  }
});

const bulkSave = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  const data = await service.bulkSave(req.body.resultIds, organizationId, req.userId);
  return ok(res, data);
});

const cancelJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const job = await service.cancelJob(req.params.jobId, organizationId);
    return ok(res, { job });
  } catch (error) {
    return fail(res, error.status || 400, error.message);
  }
});

const listProviders = asyncHandler(async (req, res) => {
  return ok(res, service.listProviders());
});

const providerHealth = asyncHandler(async (req, res) => {
  const data = await service.providerHealth(req.params.provider);
  return ok(res, data);
});

module.exports = {
  search,
  listJobs,
  getJob,
  getResults,
  getResult,
  saveAsLead,
  bulkSave,
  cancelJob,
  listProviders,
  providerHealth,
};
