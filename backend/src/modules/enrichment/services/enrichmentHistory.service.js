const repo = require("../enrichment.repository");

const TERMINAL_JOB_STATUSES = new Set(["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"]);

function withTerminal(job) {
  if (!job) return null;
  return { ...job, terminal: TERMINAL_JOB_STATUSES.has(job.status) };
}

/**
 * Read model for enrichment jobs, suggestions and decision history. Every query
 * is scoped by organization id so a lead or record id from another tenant can
 * never be read.
 */
const enrichmentHistoryService = {
  TERMINAL_JOB_STATUSES,

  async getJob(jobId, organizationId) {
    const job = await repo.findJob(jobId);
    if (!job || job.organizationId !== organizationId) return null;
    return withTerminal(job);
  },

  async listJobsForLead(organizationId, leadId) {
    const jobs = await repo.listJobsForLead(organizationId, leadId);
    return jobs.map(withTerminal);
  },

  async listSuggestions(organizationId, leadId) {
    return repo.listSuggestions(organizationId, leadId);
  },

  async listHistory(organizationId, leadId) {
    return repo.listHistory(organizationId, leadId);
  },

  async latestSnapshot(organizationId, leadId) {
    return repo.latestSnapshot(organizationId, leadId);
  },
};

module.exports = enrichmentHistoryService;
module.exports.TERMINAL_JOB_STATUSES = TERMINAL_JOB_STATUSES;
