const prisma = require("../../lib/prisma");

const dashboardRepository = {
  prisma,
  // leads
  countLeads: (orgId, where = {}) => prisma.lead.count({ where: { organizationId: orgId, deletedAt: null, ...where } }),
  countLeadsCreatedInRange: (orgId, from, to, ownerId, source, status) => {
    const where = { organizationId: orgId, deletedAt: null, createdAt: { gte: from, lte: to } };
    if (ownerId) where.ownerId = ownerId;
    if (source) where.source = source;
    if (status) where.status = status;
    return prisma.lead.count({ where });
  },
  countVerified: (orgId, from, to) => prisma.lead.count({ where: { organizationId: orgId, deletedAt: null, verifiedAt: { not: null, gte: from, lte: to } } }),
  countQualified: (orgId, from, to) => prisma.lead.count({ where: { organizationId: orgId, deletedAt: null, qualifiedAt: { not: null, gte: from, lte: to } } }),

  leadTrends: (orgId, from, to, ownerId, source, status) => {
    const where = { organizationId: orgId, deletedAt: null, createdAt: { gte: from, lte: to } };
    if (ownerId) where.ownerId = ownerId;
    if (source) where.source = source;
    if (status) where.status = status;
    return prisma.lead.findMany({ where, select: { createdAt: true }, orderBy: { createdAt: "asc" } });
  },

  leadSources: (orgId, from, to) => prisma.lead.groupBy({
    by: ["source"],
    where: { organizationId: orgId, deletedAt: null, createdAt: { gte: from, lte: to } },
    _count: { _all: true },
  }),

  leadStatus: (orgId, from, to) => prisma.lead.groupBy({
    by: ["status"],
    where: { organizationId: orgId, deletedAt: null, createdAt: { gte: from, lte: to } },
    _count: { _all: true },
  }),

  recentLeads: (orgId, limit = 10, ownerId, source, status) => {
    const where = { organizationId: orgId, deletedAt: null };
    if (ownerId) where.ownerId = ownerId;
    if (source) where.source = source;
    if (status) where.status = status;
    return prisma.lead.findMany({ where, orderBy: { createdAt: "desc" }, take: limit, include: { owner: true } });
  },

  recentActivity: (orgId, limit = 20, offset = 0) => prisma.auditLog.findMany({
    where: { organizationId: orgId },
    orderBy: { createdAt: "desc" },
    take: limit,
    skip: offset,
    include: { actor: true },
  }),

  countActivity: (orgId) => prisma.auditLog.count({ where: { organizationId: orgId } }),
};

module.exports = dashboardRepository;
module.exports.prisma = prisma;
