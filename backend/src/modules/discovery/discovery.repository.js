const prisma = require("../../lib/prisma");

const EMPTY_FILTERS = {
  search: undefined,
  industry: undefined,
  city: undefined,
  duplicateStatus: undefined,
  savedStatus: undefined,
};

function resultWhere(organizationId, jobId, filters = {}) {
  const where = { organizationId, discoveryJobId: jobId };
  if (filters.search) where.businessName = { contains: filters.search, mode: "insensitive" };
  if (filters.industry) where.industry = { contains: filters.industry, mode: "insensitive" };
  if (filters.city) where.city = { contains: filters.city, mode: "insensitive" };
  if (filters.duplicateStatus) where.duplicateStatus = filters.duplicateStatus;
  if (filters.savedStatus === "saved") where.savedAsLeadId = { not: null };
  if (filters.savedStatus === "unsaved") where.savedAsLeadId = null;
  return where;
}

const discoveryRepository = {
  prisma,
  createJob: (data) => prisma.discoveryJob.create({ data }),
  findJob: (id) => prisma.discoveryJob.findUnique({ where: { id } }),
  updateJob: (id, data) => prisma.discoveryJob.update({ where: { id }, data }),
  finishRunningJob: (id, data) =>
    prisma.discoveryJob.updateMany({ where: { id, status: "RUNNING" }, data }),
  listJobs: (orgId) =>
    prisma.discoveryJob.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  createResults: (data) => prisma.discoveryResult.createMany({ data }),
  listResults: (orgId, jobId, { page = 1, limit = 20, ...filters } = {}) =>
    prisma.discoveryResult.findMany({
      where: resultWhere(orgId, jobId, filters),
      orderBy: { discoveredAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
  countResults: (orgId, jobId, filters = EMPTY_FILTERS) =>
    prisma.discoveryResult.count({ where: resultWhere(orgId, jobId, filters) }),
  findResult: (id) => prisma.discoveryResult.findUnique({ where: { id } }),
  updateResult: (id, data) => prisma.discoveryResult.update({ where: { id }, data }),
};

module.exports = discoveryRepository;
module.exports.prisma = prisma;
