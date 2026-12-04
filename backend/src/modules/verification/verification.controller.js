const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./verification.service");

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

async function resolveLead(req, res, organizationId) {
  const lead = await prisma.lead.findFirst({
    where: { id: req.params.leadId, organizationId, deletedAt: null },
    select: { id: true, email: true, companyName: true, organizationId: true },
  });
  if (!lead) {
    fail(res, 404, "Lead not found");
    return null;
  }
  return lead;
}

function failFromError(res, fallbackStatus, error) {
  return fail(
    res,
    error.status || fallbackStatus,
    error.message || "Verification request failed",
    error.code ? { code: error.code } : null,
  );
}

const verifyLead = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  const lead = await resolveLead(req, res, organizationId);
  if (!lead) return;

  if (!lead.email || String(lead.email).trim() === "") {
    return fail(res, 400, "This lead has no email address to verify.", { code: "LEAD_HAS_NO_EMAIL" });
  }

  try {
    const job = await service.createJob({
      organizationId,
      userId: req.userId,
      leadIds: [lead.id],
    });
    return created(res, {
      jobId: job.id,
      status: job.status,
      leadId: lead.id,
      totalRecords: job.totalRecords,
    });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listLeadVerifications = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  const lead = await resolveLead(req, res, organizationId);
  if (!lead) return;

  const status = req.query.status;
  const take = req.query.limit || 50;
  const skip = req.query.offset || 0;
  const result = await service.listLeadVerifications(organizationId, lead.id, {
    status,
    take,
    skip,
  });

  return ok(res, {
    items: result.items,
    total: result.total,
    latest: result.latest,
    originalEmail: lead.email || null,
    mailboxExistence: "UNKNOWN",
    confidence: "TECHNICAL_ONLY",
  });
});

const bulkVerify = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const job = await service.createJob({
      organizationId,
      userId: req.userId,
      leadIds: req.body.leadIds,
    });
    return created(res, {
      jobId: job.id,
      status: job.status,
      totalRecords: job.totalRecords,
    });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const getJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  const result = await service.getJob(req.params.jobId, organizationId);
  if (!result) return fail(res, 404, "Verification job not found");
  return ok(res, result);
});

const retryJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const job = await service.retryJob(req.params.jobId, organizationId, req.userId);
    return created(res, {
      jobId: job.id,
      status: job.status,
      totalRecords: job.totalRecords,
      sourceJobId: job.sourceJobId,
    });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const cancelJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const result = await service.cancelJob(req.params.jobId, organizationId);
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const summary = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  const result = await service.getSummary(organizationId);
  return ok(res, result);
});

const listJobs = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  const limit = req.query.limit || 20;
  const items = await service.listJobs(organizationId, { take: limit });
  return ok(res, { items });
});

module.exports = {
  verifyLead,
  listLeadVerifications,
  bulkVerify,
  getJob,
  retryJob,
  cancelJob,
  summary,
  listJobs,
};
