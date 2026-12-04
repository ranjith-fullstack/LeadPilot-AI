const prisma = require("../../lib/prisma");

const enrichmentRepository = {
  prisma,

  findLead: (leadId) => prisma.lead.findFirst({ where: { id: leadId, deletedAt: null } }),

  createJob: (data) => prisma.enrichmentJob.create({ data }),
  findJob: (jobId) =>
    prisma.enrichmentJob.findUnique({
      where: { id: jobId },
      include: { records: { orderBy: { collectedAt: "desc" } } },
    }),
  updateJob: (jobId, data) => prisma.enrichmentJob.update({ where: { id: jobId }, data }),
  listJobsForLead: (organizationId, leadId, { take = 20 } = {}) =>
    prisma.enrichmentJob.findMany({
      where: { organizationId, leadId },
      orderBy: { createdAt: "desc" },
      take,
    }),

  createSnapshot: (data) => prisma.companyWebsiteSnapshot.create({ data }),
  latestSnapshot: (organizationId, leadId) =>
    prisma.companyWebsiteSnapshot.findFirst({
      where: { organizationId, leadId },
      orderBy: { checkedAt: "desc" },
    }),

  createRecord: (data) => prisma.enrichmentRecord.create({ data }),
  updateRecord: (recordId, data) =>
    prisma.enrichmentRecord.update({ where: { id: recordId }, data }),
  findRecord: (recordId) =>
    prisma.enrichmentRecord.findUnique({
      where: { id: recordId },
      include: { acceptedBy: true, lead: true },
    }),
  findPendingRecord: (leadId, fieldName) =>
    prisma.enrichmentRecord.findFirst({
      where: { leadId, fieldName, verificationStatus: "PENDING" },
      orderBy: { collectedAt: "desc" },
    }),
  upsertPendingRecord: async (data) => {
    const existing = await enrichmentRepository.findPendingRecord(data.leadId, data.fieldName);
    if (existing) {
      return prisma.enrichmentRecord.update({ where: { id: existing.id }, data });
    }
    return prisma.enrichmentRecord.create({ data });
  },
  listSuggestions: (organizationId, leadId) =>
    prisma.enrichmentRecord.findMany({
      where: { organizationId, leadId, verificationStatus: "PENDING" },
      orderBy: { collectedAt: "desc" },
    }),
  listHistory: (organizationId, leadId, { take = 100 } = {}) =>
    prisma.enrichmentRecord.findMany({
      where: { organizationId, leadId },
      orderBy: { collectedAt: "desc" },
      take,
      include: {
        acceptedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    }),

  createActivity: (data) => prisma.leadActivity.create({ data }),
};

module.exports = enrichmentRepository;
module.exports.prisma = prisma;
