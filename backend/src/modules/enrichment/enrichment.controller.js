const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./enrichment.service");
const approval = require("./services/enrichmentApproval.service");

async function resolveOrg(req, res, { write = false } = {}) {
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

  req.orgMembership = membership;
  return organizationId;
}

async function resolveLead(req, res, organizationId) {
  const lead = await prisma.lead.findFirst({
    where: { id: req.params.leadId, organizationId, deletedAt: null },
  });
  if (!lead) {
    fail(res, 404, "Lead not found");
    return null;
  }
  return lead;
}

function failFromError(res, resStatus, error) {
  return fail(res, error.status || resStatus, error.message || "Enrichment request failed", error.code ? { code: error.code } : null);
}

const startEnrichment = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  const lead = await resolveLead(req, res, organizationId);
  if (!lead) return;

  try {
    const job = await service.createJob({
      organizationId,
      leadId: lead.id,
      userId: req.userId,
      fields: req.body.fields,
      website: req.body.website,
    });
    return created(res, { jobId: job.id, status: job.status, leadId: lead.id });
  } catch (error) {
    if (error.status) return failFromError(res, 400, error);
    throw error;
  }
});

const getJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;

  const job = await service.getJob(req.params.jobId, organizationId);
  if (!job) return fail(res, 404, "Enrichment job not found");
  return ok(res, { job });
});

const getHistory = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const lead = await resolveLead(req, res, organizationId);
  if (!lead) return;

  const [records, jobs, snapshot] = await Promise.all([
    service.listHistory(organizationId, lead.id),
    service.listJobsForLead(organizationId, lead.id),
    service.latestSnapshot(organizationId, lead.id),
  ]);

  return ok(res, { items: records, jobs, snapshot, populationPolicy: service.POPULATION_POLICY });
});

const getSuggestions = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const lead = await resolveLead(req, res, organizationId);
  if (!lead) return;

  const items = await service.listSuggestions(organizationId, lead.id);
  return ok(res, { items, populationPolicy: service.POPULATION_POLICY });
});

const getSnapshot = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const lead = await resolveLead(req, res, organizationId);
  if (!lead) return;

  const snapshot = await service.latestSnapshot(organizationId, lead.id);
  return ok(res, { snapshot });
});

const acceptRecord = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const result = await approval.acceptRecord(req.params.recordId, {
      organizationId,
      actorId: req.userId,
    });
    return ok(res, result);
  } catch (error) {
    if (error.status) return failFromError(res, 400, error);
    throw error;
  }
});

const rejectRecord = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  try {
    const result = await approval.rejectRecord(req.params.recordId, {
      organizationId,
      actorId: req.userId,
      reason: req.body?.reason,
    });
    return ok(res, result);
  } catch (error) {
    if (error.status) return failFromError(res, 400, error);
    throw error;
  }
});

const bulkAccept = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;

  const result = await approval.bulkAccept(req.body.recordIds, {
    organizationId,
    actorId: req.userId,
  });
  return ok(res, result);
});

module.exports = {
  startEnrichment,
  getJob,
  getHistory,
  getSuggestions,
  getSnapshot,
  acceptRecord,
  rejectRecord,
  bulkAccept,
};
