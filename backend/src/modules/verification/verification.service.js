const repo = require("./verification.repository");
const { normalizeEmail, extractDomain, extractLocalPart } = require("./services/emailNormalizer");
const { validateSyntax } = require("./services/emailSyntax.service");
const { validateDomain } = require("./services/domainValidation.service");
const { detectRoleAddress, setRolePatternsForTests } = require("./services/roleAddress.service");
const { setDnsResolverForTests } = require("./providers/dns.provider");
const { lookupMx } = require("./services/mxLookup.service");
const {
  isDisposableDomain,
  getDisposableListMetadata,
  setDisposableDomainsForTests,
} = require("./providers/disposableDomain.provider");
const { scoreVerification, countersFor } = require("./services/verificationScoring.service");

/**
 * Verification engine
 * -------------------
 * Free, standards-based checks only: syntax, domain format, disposable-domain
 * list, role pattern and DNS MX. No SMTP probe, paid API or email is ever sent.
 * Mailbox existence is therefore always UNKNOWN.
 *
 * Jobs run asynchronously. By default a bounded in-process scheduler processes
 * them after the request returns. A dedicated worker process is provided in
 * src/workers/verification.worker.js for deployments that prefer process
 * isolation; set VERIFICATION_IN_PROCESS_WORKER=false there.
 */
const MAX_BULK_LEADS = 200;
const DEFAULT_BATCH_SIZE = 50;
const DEFAULT_CONCURRENCY = 5;
const DEFAULT_DNS_TIMEOUT_MS = 3000;
const DEFAULT_DNS_RETRIES = 1;
const STALE_JOB_MS = 15 * 60 * 1000;

const runtime = {
  batchSize: DEFAULT_BATCH_SIZE,
  concurrency: DEFAULT_CONCURRENCY,
  dnsTimeoutMs: DEFAULT_DNS_TIMEOUT_MS,
  dnsRetries: DEFAULT_DNS_RETRIES,
};

function setRuntimeOptionsForTests(options = {}) {
  if (options.batchSize) runtime.batchSize = options.batchSize;
  if (options.concurrency) runtime.concurrency = options.concurrency;
  if (options.dnsTimeoutMs) runtime.dnsTimeoutMs = options.dnsTimeoutMs;
  if (typeof options.dnsRetries === "number") runtime.dnsRetries = options.dnsRetries;
}

function resetRuntimeOptionsForTests() {
  runtime.batchSize = DEFAULT_BATCH_SIZE;
  runtime.concurrency = DEFAULT_CONCURRENCY;
  runtime.dnsTimeoutMs = DEFAULT_DNS_TIMEOUT_MS;
  runtime.dnsRetries = DEFAULT_DNS_RETRIES;
}

function httpError(status, message, code) {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const size = Math.max(1, Math.min(limit, items.length || 1));

  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: size }, run));
  return results;
}

/**
 * Runs every technical check for one address. This function performs network
 * DNS lookups but never writes to the database.
 */
async function verifyEmail(email, options = {}) {
  const { original, normalized } = normalizeEmail(email);
  const syntax = validateSyntax(normalized);
  const domainPart = extractDomain(normalized);
  const domainResult = validateDomain(domainPart);
  const localPart = extractLocalPart(normalized);
  const role = detectRoleAddress(localPart);
  const isDisposable = domainResult.domainValid ? isDisposableDomain(domainResult.domain) : false;

  let mx = {
    hasMxRecords: false,
    records: [],
    temporaryFailure: false,
    errorCode: null,
    errorMessage: null,
    attempts: 0,
  };

  // A DNS lookup is only meaningful when the address has valid syntax and a
  // valid domain. Invalid input is reported without touching the network.
  if (syntax.syntaxValid && domainResult.domainValid) {
    mx = await lookupMx(domainResult.domain, {
      timeoutMs: options.timeoutMs || runtime.dnsTimeoutMs,
      retries: typeof options.retries === "number" ? options.retries : runtime.dnsRetries,
    });
  }

  const scored = scoreVerification({
    syntaxValid: syntax.syntaxValid,
    syntaxReason: syntax.reason,
    domainValid: domainResult.domainValid,
    domainReason: domainResult.reason,
    domain: domainResult.domain,
    mx,
    isDisposable,
    isRoleBased: role.isRoleBased,
    rolePattern: role.matchedPattern,
  });

  return {
    email: original,
    normalizedEmail: normalized,
    domain: domainResult.domain || null,
    syntaxValid: syntax.syntaxValid,
    domainValid: domainResult.domainValid,
    hasMxRecords: Boolean(mx.hasMxRecords),
    isDisposable,
    isRoleBased: role.isRoleBased,
    rolePattern: role.matchedPattern,
    mailboxExistence: scored.mailboxExistence,
    status: scored.status,
    confidence: scored.confidence,
    explanation: scored.explanation,
    mxHost: mx.records?.[0]?.exchange || null,
    dnsErrorCode: mx.errorCode || null,
    checkedAt: new Date(),
  };
}

function dedupeLeadIds(leadIds) {
  const seen = new Set();
  const result = [];
  for (const value of leadIds || []) {
    if (typeof value !== "string" || !value) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

async function createJob({ organizationId, userId, leadIds, sourceJobId = null }) {
  const uniqueIds = dedupeLeadIds(leadIds);
  if (uniqueIds.length === 0) {
    throw httpError(400, "At least one lead is required.", "NO_LEADS_SELECTED");
  }
  if (uniqueIds.length > MAX_BULK_LEADS) {
    throw httpError(
      400,
      `A verification job can contain at most ${MAX_BULK_LEADS} leads.`,
      "BULK_LIMIT_EXCEEDED",
    );
  }

  const leads = await repo.findLeadsByIds(organizationId, uniqueIds);
  if (leads.length !== uniqueIds.length) {
    throw httpError(404, "One or more leads were not found.", "LEAD_NOT_FOUND");
  }

  const job = await repo.createJob({
    organizationId,
    createdById: userId,
    status: "QUEUED",
    leadIds: uniqueIds,
    totalRecords: uniqueIds.length,
    sourceJobId,
  });

  scheduleJob(job.id, organizationId);
  return job;
}

function scheduleJob(jobId, organizationId) {
  if (process.env.VERIFICATION_IN_PROCESS_WORKER === "false") return;

  setImmediate(() => {
    runVerificationJob(jobId, organizationId).catch(async (error) => {
      try {
        await repo.updateJob(jobId, {
          status: "FAILED",
          completedAt: new Date(),
          errorMessage: error?.message || "Verification job failed.",
        });
      } catch {
        // The job or its organization may have been deleted.
      }
    });
  });
}

/**
 * Processes a queued job. The QUEUED -> RUNNING update is atomic, so an
 * in-process scheduler and a standalone worker cannot both run the same job.
 */
async function runVerificationJob(jobId, organizationId) {
  const claim = await repo.claimJob(jobId, organizationId);
  if (claim.count === 0) return null;

  const job = await repo.findJob(jobId);
  if (!job || job.organizationId !== organizationId) return null;

  const errors = [];
  const emailCache = new Map();

  try {
    const leads = await repo.findLeadsByIds(organizationId, job.leadIds);
    const leadById = new Map(leads.map((lead) => [lead.id, lead]));

    for (let start = 0; start < job.leadIds.length; start += runtime.batchSize) {
      const current = await repo.findJob(jobId);
      if (!current) return null;
      if (current.status === "CANCELLED") return current;

      const chunk = job.leadIds.slice(start, start + runtime.batchSize);

      await mapWithConcurrency(chunk, runtime.concurrency, async (leadId) => {
        const lead = leadById.get(leadId);

        if (!lead) {
          await repo.incrementFailed(jobId);
          errors.push({ leadId, code: "LEAD_NOT_FOUND", message: "Lead was removed before verification." });
          return;
        }

        if (!lead.email || String(lead.email).trim() === "") {
          await repo.incrementFailed(jobId);
          errors.push({ leadId, code: "NO_EMAIL", message: "Lead has no email address." });
          return;
        }

        const { normalized } = normalizeEmail(lead.email);

        // Duplicate addresses within a job share one DNS lookup but still get
        // one persisted record per lead.
        let resultPromise = emailCache.get(normalized);
        if (!resultPromise) {
          resultPromise = verifyEmail(lead.email);
          emailCache.set(normalized, resultPromise);
        }

        try {
          const result = await resultPromise;
          await repo.createVerification({
            organizationId,
            leadId: lead.id,
            verificationJobId: jobId,
            email: result.email,
            normalizedEmail: result.normalizedEmail,
            domain: result.domain,
            syntaxValid: result.syntaxValid,
            domainValid: result.domainValid,
            hasMxRecords: result.hasMxRecords,
            isDisposable: result.isDisposable,
            isRoleBased: result.isRoleBased,
            rolePattern: result.rolePattern,
            mailboxExistence: result.mailboxExistence,
            status: result.status,
            confidence: result.confidence,
            explanation: result.explanation,
            mxHost: result.mxHost,
            dnsErrorCode: result.dnsErrorCode,
            checkedAt: result.checkedAt,
          });
          await repo.recordProgress(jobId, countersFor(result));
        } catch (error) {
          await repo.incrementFailed(jobId);
          errors.push({
            leadId,
            code: "VERIFICATION_FAILED",
            message: error?.message || "Verification failed for this lead.",
          });
        }
      });
    }

    const finalJob = await repo.findJob(jobId);
    if (!finalJob) return null;
    if (finalJob.status === "CANCELLED") return finalJob;

    let status = "COMPLETED";
    if (errors.length > 0) {
      status = finalJob.processedRecords > errors.length ? "PARTIALLY_COMPLETED" : "FAILED";
    }

    const updated = await repo.updateJob(jobId, {
      status,
      completedAt: new Date(),
      ...(errors.length > 0
        ? {
            errorMessage: `${errors.length} lead${errors.length === 1 ? "" : "s"} could not be verified.`,
            errorSummary: { errors },
          }
        : { errorMessage: null, errorSummary: null }),
    });

    // Module 09 automation: email verification is a scoring input. Marking is
    // best effort and never changes the verification result.
    try {
      await require("../scoring/scoring.service").markLeadScoresOutdated({
        organizationId,
        leadIds: job.leadIds,
        reason: "Email verification changed after this score was calculated.",
      });
    } catch {
      // Scoring availability must not break verification.
    }

    return updated;
  } catch (error) {
    const current = await repo.findJob(jobId).catch(() => null);
    if (current && current.status !== "CANCELLED") {
      await repo.updateJob(jobId, {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: error?.message || "Verification job failed.",
        errorSummary: errors.length > 0 ? { errors } : null,
      }).catch(() => null);
    }
    return null;
  }
}

async function getJob(jobId, organizationId) {
  const job = await repo.findJobForOrg(jobId, organizationId);
  if (!job) return null;
  const items = await repo.listJobVerifications(job.id);
  return { job, items };
}

async function listLeadVerifications(organizationId, leadId, { status, take = 50, skip = 0 } = {}) {
  const [items, total, latest] = await Promise.all([
    repo.listVerifications(organizationId, leadId, { status, take, skip }),
    repo.countVerifications(organizationId, leadId, { status }),
    repo.latestVerification(organizationId, leadId),
  ]);
  return { items, total, latest };
}

async function getSummary(organizationId) {
  const summary = await repo.summary(organizationId);
  return {
    ...summary,
    mailboxExistence: "UNKNOWN",
    confidence: "TECHNICAL_ONLY",
    disposableList: getDisposableListMetadata(),
  };
}

async function listJobs(organizationId, { take = 20 } = {}) {
  return repo.listJobs(organizationId, { take });
}

async function retryJob(jobId, organizationId, userId) {
  const original = await repo.findJobForOrg(jobId, organizationId);
  if (!original) throw httpError(404, "Verification job not found.", "JOB_NOT_FOUND");
  if (original.status === "QUEUED" || original.status === "RUNNING") {
    throw httpError(409, "This verification job is still running.", "JOB_IN_PROGRESS");
  }

  const latest = await repo.latestForLeads(organizationId, original.leadIds);
  const latestByLead = new Map(latest.map((record) => [record.leadId, record]));
  const retryLeadIds = original.leadIds.filter((leadId) => {
    const record = latestByLead.get(leadId);
    if (!record) return true;
    return ["DNS_TEMPORARY_FAILURE", "UNKNOWN"].includes(record.status);
  });

  // If the previous run had no inconclusive records, an explicit retry of the
  // whole selection is still allowed; the user may have corrected an address.
  const leadIds = retryLeadIds.length > 0 ? retryLeadIds : original.leadIds;

  return createJob({
    organizationId,
    userId,
    leadIds,
    sourceJobId: original.id,
  });
}

async function cancelJob(jobId, organizationId) {
  const existing = await repo.findJobForOrg(jobId, organizationId);
  if (!existing) throw httpError(404, "Verification job not found.", "JOB_NOT_FOUND");

  if (["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"].includes(existing.status)) {
    return { cancelled: false, job: existing };
  }

  const result = await repo.cancelJob(jobId, organizationId);
  if (result.count === 0) {
    const current = await repo.findJobForOrg(jobId, organizationId);
    return { cancelled: false, job: current };
  }

  const job = await repo.findJobForOrg(jobId, organizationId);
  return { cancelled: true, job };
}

/**
 * Standalone worker entry point. Returns the number of jobs it attempted.
 */
async function processNextQueuedJobs({ take = 3 } = {}) {
  const jobs = await repo.findQueuedJobs({ take });
  for (const job of jobs) {
    await runVerificationJob(job.id, job.organizationId);
  }
  return jobs.length;
}

/**
 * Crash recovery: a RUNNING job older than the threshold is marked FAILED so it
 * cannot appear to run forever. History is preserved and the user can retry
 * explicitly, which creates a new job instead of silently duplicating records.
 */
async function recoverStaleJobs({ olderThanMs = STALE_JOB_MS } = {}) {
  const cutoff = new Date(Date.now() - olderThanMs);
  const stale = await repo.findStaleRunningJobs(cutoff);
  for (const job of stale) {
    await repo.recoverStaleJob(
      job.id,
      "Verification worker stopped before this job completed. Retry to run it again.",
    );
  }
  return stale.length;
}

module.exports = {
  MAX_BULK_LEADS,
  createJob,
  runVerificationJob,
  verifyEmail,
  getJob,
  listLeadVerifications,
  getSummary,
  listJobs,
  retryJob,
  cancelJob,
  processNextQueuedJobs,
  recoverStaleJobs,
  setDnsResolverForTests,
  setDisposableDomainsForTests,
  setRolePatternsForTests,
  setRuntimeOptionsForTests,
  resetRuntimeOptionsForTests,
  mapWithConcurrency,
};
