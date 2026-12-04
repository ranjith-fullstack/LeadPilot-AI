const repo = require("./discovery.repository");
const { normalize, matchesCriteria, isValid } = require("./normalizers/businessNormalizer");
const { checkDuplicates } = require("./services/discoveryDeduplication.service");
const { createLeadRecord } = require("../leads/leads.service");
const ManualProvider = require("./providers/manualProvider");
const CsvProvider = require("./providers/csvProvider");
const WebsiteProvider = require("./providers/websiteProvider");
const OpenDataProvider = require("./providers/openDataProvider");

const providers = {
  MANUAL: new ManualProvider(),
  CSV: new CsvProvider(),
  WEBSITE: new WebsiteProvider(),
  OPEN_DATA: new OpenDataProvider(),
};

const PROVIDER_LABELS = {
  MANUAL: "Manual entry",
  CSV: "User CSV",
  WEBSITE: "User-provided websites",
  OPEN_DATA: "Open data",
};

const TERMINAL_STATUSES = new Set(["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"]);

function getProvider(name) {
  return providers[name] || null;
}

/** Test seam: registers a provider implementation by name. */
function registerProvider(name, provider) {
  providers[name] = provider;
}

function listProviders() {
  return Object.keys(providers).map((name) => {
    const provider = providers[name];
    return {
      name,
      label: PROVIDER_LABELS[name] || name,
      capabilities: provider.getCapabilities(),
    };
  });
}

async function providerHealth(name) {
  const provider = getProvider(name);
  if (!provider) return { provider: name, healthy: false, message: "Unknown provider" };
  const health = await provider.healthCheck();
  return { provider: name, ...health };
}

function splitProviderOutput(output) {
  if (Array.isArray(output)) return { results: output, failures: [] };
  if (output && Array.isArray(output.results)) {
    return { results: output.results, failures: Array.isArray(output.failures) ? output.failures : [] };
  }
  throw Object.assign(new Error("Provider returned an unsupported response"), { code: "INVALID_PROVIDER_RESPONSE" });
}

function failureSummary(failures) {
  if (!failures.length) return null;
  const preview = failures
    .slice(0, 3)
    .map((failure) => `${failure.url || "entry"}: ${failure.error || "failed"}`)
    .join("; ");
  return `${failures.length} entr${failures.length === 1 ? "y" : "ies"} could not be processed. ${preview}`;
}

async function createSearchJob({ organizationId, userId, criteria }) {
  const providerName = criteria.provider || "MANUAL";
  if (!getProvider(providerName)) {
    throw Object.assign(new Error(`Unsupported discovery provider: ${providerName}`), { status: 400 });
  }

  const job = await repo.createJob({
    organizationId,
    createdById: userId,
    provider: providerName,
    status: "QUEUED",
    criteria: { ...criteria, provider: providerName },
  });

  // Jobs are short-lived and run in-process. Failures are persisted on the job.
  setImmediate(() => {
    runJob(job.id, organizationId).catch((error) => {
      repo
        .updateJob(job.id, {
          status: "FAILED",
          errorMessage: error.message || "Discovery job failed",
          completedAt: new Date(),
        })
        .catch(() => {});
    });
  });

  return job;
}

async function runJob(jobId, organizationId) {
  const job = await repo.findJob(jobId);
  if (!job || job.organizationId !== organizationId || job.status !== "QUEUED") return;

  await repo.updateJob(jobId, { status: "RUNNING", startedAt: new Date() });

  try {
    const provider = getProvider(job.provider);
    if (!provider) throw new Error(`Unsupported discovery provider: ${job.provider}`);

    const output = await provider.search(job.criteria);
    const { results: rawResults, failures } = splitProviderOutput(output);

    const normalized = rawResults
      .map((raw) => normalize(raw, job.provider))
      .filter((record) => matchesCriteria(record, job.criteria));

    const valid = normalized.filter(isValid);
    const invalid = normalized.length - valid.length + failures.length;

    const latest = await repo.findJob(jobId);
    if (!latest || latest.status !== "RUNNING") return; // cancelled while searching

    const deduped = valid.length ? await checkDuplicates(organizationId, valid) : [];

    if (deduped.length > 0) {
      await repo.createResults(
        deduped.map((record) => ({
          organizationId,
          discoveryJobId: jobId,
          provider: job.provider,
          externalId: record.externalId,
          businessName: record.businessName,
          website: record.website,
          domain: record.domain,
          industry: record.industry,
          businessCategory: record.businessCategory,
          country: record.country,
          state: record.state,
          city: record.city,
          address: record.address,
          publicPhone: record.publicPhone,
          publicEmail: record.publicEmail,
          sourceUrl: record.sourceUrl,
          duplicateStatus: record.duplicateStatus,
          duplicateReason: record.duplicateReason,
          duplicateConfidence: record.duplicateConfidence,
          rawData: record.rawData,
        })),
      );
    }

    const status =
      valid.length === 0 && invalid > 0
        ? "FAILED"
        : invalid > 0
          ? "PARTIALLY_COMPLETED"
          : "COMPLETED";

    await repo.finishRunningJob(jobId, {
      status,
      totalResults: deduped.length,
      processedResults: valid.length,
      failedResults: invalid,
      errorMessage: failureSummary(failures),
      completedAt: new Date(),
    });
  } catch (error) {
    await repo.finishRunningJob(jobId, {
      status: "FAILED",
      errorMessage: error.message || "Discovery job failed",
      completedAt: new Date(),
    });
  }
}

async function getJob(jobId, organizationId) {
  const job = await repo.findJob(jobId);
  if (!job || job.organizationId !== organizationId) return null;
  return { ...job, terminal: TERMINAL_STATUSES.has(job.status) };
}

async function getResults(jobId, organizationId, filters = {}) {
  const job = await repo.findJob(jobId);
  if (!job || job.organizationId !== organizationId) return null;

  const page = Math.max(1, Number.parseInt(filters.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(filters.limit, 10) || 20));
  const query = {
    search: filters.search,
    industry: filters.industry,
    city: filters.city,
    duplicateStatus: filters.duplicateStatus,
    savedStatus: filters.savedStatus,
  };

  const [items, total] = await Promise.all([
    repo.listResults(organizationId, jobId, { page, limit, ...query }),
    repo.countResults(organizationId, jobId, query),
  ]);

  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
}

async function getResult(resultId, organizationId) {
  const result = await repo.findResult(resultId);
  if (!result || result.organizationId !== organizationId) return null;
  return result;
}

function isWriteConflict(error) {
  return error && (error.code === "P2034" || /write conflict|deadlock/i.test(error.message || ""));
}

async function saveAsLeadOnce(resultId, organizationId, actorId) {
  return repo.prisma.$transaction(
    async (tx) => {
      const result = await tx.discoveryResult.findFirst({ where: { id: resultId, organizationId } });
      if (!result) throw Object.assign(new Error("Discovery result not found"), { status: 404 });

      if (result.savedAsLeadId) {
        return { leadId: result.savedAsLeadId, alreadySaved: true, linkedToExisting: false };
      }

      const matchConditions = [];
      if (result.domain) matchConditions.push({ domain: result.domain.toLowerCase() });
      if (result.publicEmail) matchConditions.push({ email: result.publicEmail.toLowerCase() });
      if (result.publicPhone) matchConditions.push({ phone: result.publicPhone });

      const existing =
        matchConditions.length > 0
          ? await tx.lead.findFirst({
              where: { organizationId, deletedAt: null, OR: matchConditions },
              select: { id: true },
            })
          : null;

      let leadId;
      if (existing) {
        // Linking keeps provenance intact without merging or overwriting lead data.
        leadId = existing.id;
      } else {
        const lead = await createLeadRecord(tx, {
          organizationId,
          actorId,
          data: {
            companyName: result.businessName,
            website: result.website,
            industry: result.industry,
            city: result.city,
            state: result.state,
            country: result.country,
            address: result.address,
            phone: result.publicPhone,
            email: result.publicEmail,
            source: "DISCOVERY",
          },
        });
        leadId = lead.id;
      }

      await tx.discoveryResult.update({
        where: { id: resultId },
        data: {
          savedAsLeadId: leadId,
          duplicateStatus: "SAVED",
          duplicateReason: existing ? "linked to an existing lead" : result.duplicateReason,
        },
      });
      await tx.discoveryJob.update({
        where: { id: result.discoveryJobId },
        data: { savedResults: { increment: 1 } },
      });

      return { leadId, alreadySaved: false, linkedToExisting: Boolean(existing) };
    },
    { isolationLevel: "Serializable" },
  );
}

async function saveAsLead(resultId, organizationId, actorId) {
  try {
    return await saveAsLeadOnce(resultId, organizationId, actorId);
  } catch (error) {
    // One retry makes concurrent double-clicks return the already-saved lead
    // instead of creating two leads.
    if (isWriteConflict(error)) return saveAsLeadOnce(resultId, organizationId, actorId);
    throw error;
  }
}

async function bulkSave(resultIds, organizationId, actorId) {
  const summary = { success: 0, alreadySaved: 0, failed: 0, errors: [], leadIds: [] };
  for (const id of resultIds) {
    try {
      const saved = await saveAsLead(id, organizationId, actorId);
      if (saved.alreadySaved) summary.alreadySaved += 1;
      else summary.success += 1;
      summary.leadIds.push(saved.leadId);
    } catch (error) {
      summary.failed += 1;
      summary.errors.push({ id, error: error.message });
    }
  }
  return summary;
}

async function cancelJob(jobId, organizationId) {
  const job = await repo.findJob(jobId);
  if (!job || job.organizationId !== organizationId) {
    throw Object.assign(new Error("Discovery job not found"), { status: 404 });
  }
  if (TERMINAL_STATUSES.has(job.status)) return job;
  await repo.updateJob(jobId, { status: "CANCELLED", completedAt: new Date() });
  return repo.findJob(jobId);
}

async function listJobs(organizationId) {
  return repo.listJobs(organizationId);
}

module.exports = {
  createSearchJob,
  getJob,
  getResults,
  getResult,
  saveAsLead,
  bulkSave,
  cancelJob,
  listJobs,
  listProviders,
  providerHealth,
  getProvider,
  registerProvider,
  // exported for tests
  runJob,
  TERMINAL_STATUSES,
};
