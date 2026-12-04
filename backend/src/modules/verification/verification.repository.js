const prisma = require("../../lib/prisma");

const verificationRepository = {
  prisma,

  findLead: (leadId, organizationId) =>
    prisma.lead.findFirst({
      where: { id: leadId, organizationId, deletedAt: null },
      select: { id: true, email: true, companyName: true, organizationId: true },
    }),

  findLeadsByIds: (organizationId, leadIds) =>
    prisma.lead.findMany({
      where: { id: { in: leadIds }, organizationId, deletedAt: null },
      select: { id: true, email: true, companyName: true, organizationId: true },
    }),

  createJob: (data) => prisma.verificationJob.create({ data }),

  findJob: (jobId) =>
    prisma.verificationJob.findUnique({
      where: { id: jobId },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    }),

  findJobForOrg: (jobId, organizationId) =>
    prisma.verificationJob.findFirst({
      where: { id: jobId, organizationId },
      include: {
        createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    }),

  listJobs: (organizationId, { take = 20 } = {}) =>
    prisma.verificationJob.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take,
    }),

  claimJob: (jobId, organizationId) =>
    prisma.verificationJob.updateMany({
      where: { id: jobId, organizationId, status: "QUEUED" },
      data: { status: "RUNNING", startedAt: new Date() },
    }),

  updateJob: (jobId, data) => prisma.verificationJob.update({ where: { id: jobId }, data }),

  recordProgress: (jobId, counters) =>
    prisma.verificationJob.update({
      where: { id: jobId },
      data: {
        processedRecords: { increment: 1 },
        validSyntaxCount: { increment: counters.validSyntax ? 1 : 0 },
        mxCount: { increment: counters.mx ? 1 : 0 },
        invalidCount: { increment: counters.invalid ? 1 : 0 },
        unknownCount: { increment: counters.unknown ? 1 : 0 },
      },
    }),

  incrementFailed: (jobId) =>
    prisma.verificationJob.update({
      where: { id: jobId },
      data: {
        processedRecords: { increment: 1 },
        failedCount: { increment: 1 },
      },
    }),

  findQueuedJobs: ({ take = 5 } = {}) =>
    prisma.verificationJob.findMany({
      where: { status: "QUEUED" },
      orderBy: { createdAt: "asc" },
      take,
    }),

  findStaleRunningJobs: (cutoff) =>
    prisma.verificationJob.findMany({
      where: { status: "RUNNING", startedAt: { lt: cutoff } },
      select: { id: true, organizationId: true, startedAt: true },
    }),

  recoverStaleJob: (jobId, message) =>
    prisma.verificationJob.update({
      where: { id: jobId },
      data: {
        status: "FAILED",
        completedAt: new Date(),
        errorMessage: message,
      },
    }),

  cancelJob: (jobId, organizationId) =>
    prisma.verificationJob.updateMany({
      where: { id: jobId, organizationId, status: { in: ["QUEUED", "RUNNING"] } },
      data: { status: "CANCELLED", completedAt: new Date() },
    }),

  createVerification: (data) => prisma.emailVerification.create({ data }),

  listVerifications: (organizationId, leadId, { status, take = 50, skip = 0 } = {}) =>
    prisma.emailVerification.findMany({
      where: {
        organizationId,
        leadId,
        ...(status ? { status } : {}),
      },
      orderBy: { checkedAt: "desc" },
      take,
      skip,
    }),

  countVerifications: (organizationId, leadId, { status } = {}) =>
    prisma.emailVerification.count({
      where: {
        organizationId,
        leadId,
        ...(status ? { status } : {}),
      },
    }),

  latestVerification: (organizationId, leadId) =>
    prisma.emailVerification.findFirst({
      where: { organizationId, leadId },
      orderBy: { checkedAt: "desc" },
    }),

  listJobVerifications: (verificationJobId, { take = 500 } = {}) =>
    prisma.emailVerification.findMany({
      where: { verificationJobId },
      orderBy: { checkedAt: "desc" },
      take,
      include: {
        lead: { select: { id: true, companyName: true, firstName: true, lastName: true, email: true } },
      },
    }),

  latestForLeads: (organizationId, leadIds) =>
    prisma.emailVerification.findMany({
      where: { organizationId, leadId: { in: leadIds } },
      orderBy: [{ leadId: "asc" }, { checkedAt: "desc" }, { createdAt: "desc" }],
      distinct: ["leadId"],
    }),

  async summary(organizationId) {
    const [aggregateRows, breakdownRows, leadCoverageRows] = await Promise.all([
      prisma.$queryRaw`
        WITH latest AS (
          SELECT DISTINCT ON (lead_id) *
          FROM email_verifications
          WHERE organization_id = ${organizationId}::uuid
          ORDER BY lead_id, checked_at DESC, created_at DESC
        )
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE syntax_valid)::int AS "syntaxValidCount",
          COUNT(*) FILTER (WHERE has_mx_records)::int AS "mxCount",
          COUNT(*) FILTER (WHERE status IN ('INVALID_SYNTAX', 'INVALID_DOMAIN', 'NO_MX_RECORDS'))::int AS "invalidCount",
          COUNT(*) FILTER (WHERE status IN ('UNKNOWN', 'DNS_TEMPORARY_FAILURE'))::int AS "unknownCount",
          COUNT(*) FILTER (WHERE is_disposable)::int AS "disposableCount",
          COUNT(*) FILTER (WHERE is_role_based)::int AS "roleBasedCount",
          MAX(checked_at) AS "lastCheckedAt"
        FROM latest
      `,
      prisma.$queryRaw`
        WITH latest AS (
          SELECT DISTINCT ON (lead_id) *
          FROM email_verifications
          WHERE organization_id = ${organizationId}::uuid
          ORDER BY lead_id, checked_at DESC, created_at DESC
        )
        SELECT status, COUNT(*)::int AS count
        FROM latest
        GROUP BY status
        ORDER BY status
      `,
      prisma.$queryRaw`
        SELECT COUNT(*)::int AS count
        FROM leads
        WHERE organization_id = ${organizationId}::uuid
          AND deleted_at IS NULL
          AND email IS NOT NULL
          AND btrim(email) <> ''
      `,
    ]);

    const aggregate = aggregateRows[0] || {};
    const statusBreakdown = {};
    for (const row of breakdownRows) statusBreakdown[row.status] = Number(row.count);

    return {
      totalChecked: Number(aggregate.total || 0),
      syntaxValidCount: Number(aggregate.syntaxValidCount || 0),
      mxCount: Number(aggregate.mxCount || 0),
      invalidCount: Number(aggregate.invalidCount || 0),
      unknownCount: Number(aggregate.unknownCount || 0),
      disposableCount: Number(aggregate.disposableCount || 0),
      roleBasedCount: Number(aggregate.roleBasedCount || 0),
      lastCheckedAt: aggregate.lastCheckedAt || null,
      statusBreakdown,
      leadsWithEmail: Number(leadCoverageRows[0]?.count || 0),
    };
  },
};

module.exports = verificationRepository;
module.exports.prisma = prisma;
