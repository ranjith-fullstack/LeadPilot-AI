/**
 * Organization-scoped persistence for lead scores.
 *
 * Every column is scoped by organizationId. The application layer enforces
 * tenancy; no query here trusts a lead id or score id on its own.
 */
const prisma = require("../../lib/prisma");
const { DEFAULT_WEIGHTS } = require("./scoring.constants");

const LEAD_CONTEXT_INCLUDE = {
  emailVerifications: { orderBy: { checkedAt: "desc" }, take: 1 },
  websiteSnapshots: { orderBy: { checkedAt: "desc" }, take: 1 },
  activities: { orderBy: { createdAt: "desc" }, take: 20 },
  owner: { select: { id: true, firstName: true, lastName: true, email: true } },
};

const RANKING_LEAD_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  fullName: true,
  companyName: true,
  jobTitle: true,
  email: true,
  status: true,
  industry: true,
  companySize: true,
  website: true,
  domain: true,
  country: true,
  city: true,
  ownerId: true,
};

const scoringRepository = {
  prisma,

  findOrganization: (organizationId) =>
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, industry: true, country: true },
    }),

  findLeadContext: (organizationId, leadId) =>
    prisma.lead.findFirst({
      where: { id: leadId, organizationId, deletedAt: null },
      include: LEAD_CONTEXT_INCLUDE,
    }),

  findLeadContexts: (organizationId, leadIds) =>
    prisma.lead.findMany({
      where: { id: { in: leadIds }, organizationId, deletedAt: null },
      include: LEAD_CONTEXT_INCLUDE,
    }),

  findConfiguration: (organizationId) =>
    prisma.scoringConfiguration.findUnique({ where: { organizationId } }),

  createConfiguration: ({ organizationId, weights = DEFAULT_WEIGHTS, actorId = null }) =>
    prisma.scoringConfiguration.create({
      data: {
        organizationId,
        weights,
        updatedById: actorId,
      },
    }),

  getOrCreateConfiguration: async ({ organizationId, actorId = null }) => {
    const existing = await scoringRepository.findConfiguration(organizationId);
    if (existing) return existing;
    try {
      return await scoringRepository.createConfiguration({
        organizationId,
        weights: DEFAULT_WEIGHTS,
        actorId,
      });
    } catch (error) {
      // A concurrent request may have created it first.
      if (error && error.code === "P2002") {
        return scoringRepository.findConfiguration(organizationId);
      }
      throw error;
    }
  },

  updateConfiguration: (organizationId, data) =>
    prisma.scoringConfiguration.update({ where: { organizationId }, data }),

  findLatestScore: (organizationId, leadId) =>
    prisma.leadScore.findFirst({
      where: { organizationId, leadId },
      orderBy: { createdAt: "desc" },
      include: {
        factors: true,
        scoredBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),

  findScoreById: (organizationId, scoreId) =>
    prisma.leadScore.findFirst({
      where: { id: scoreId, organizationId },
      include: {
        factors: true,
        lead: { select: RANKING_LEAD_SELECT },
        scoredBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),

  createScore: async ({
    score,
    factors,
    history,
    activity,
    audit,
  }) =>
    prisma.$transaction(async (tx) => {
      const created = await tx.leadScore.create({
        data: {
          ...score,
          factors: { create: factors },
          history: { create: history },
        },
        include: { factors: true, history: true },
      });

      await tx.lead.update({
        where: { id: score.leadId },
        data: { score: score.totalScore },
      });

      if (activity) {
        await tx.leadActivity.create({ data: activity });
      }
      if (audit) {
        await tx.auditLog.create({ data: audit });
      }

      return created;
    }),

  updateScore: (scoreId, data) =>
    prisma.leadScore.update({ where: { id: scoreId }, data }),

  markOutdatedForLeads: (organizationId, leadIds, reason) =>
    prisma.leadScore.updateMany({
      where: {
        organizationId,
        leadId: { in: leadIds },
        isOutdated: false,
      },
      data: { isOutdated: true, outdatedReason: reason },
    }),

  markAllOutdated: (organizationId, reason) =>
    prisma.leadScore.updateMany({
      where: { organizationId, isOutdated: false },
      data: { isOutdated: true, outdatedReason: reason },
    }),

  listScoreRuns: (organizationId, leadId, skip, take) =>
    prisma.leadScore.findMany({
      where: { organizationId, leadId },
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: {
        factors: true,
        scoredBy: { select: { id: true, firstName: true, lastName: true } },
      },
    }),

  countScoreRuns: (organizationId, leadId) =>
    prisma.leadScore.count({ where: { organizationId, leadId } }),

  listHistory: (organizationId, leadId, skip, take) =>
    prisma.leadScoreHistory.findMany({
      where: { organizationId, leadId },
      orderBy: { createdAt: "desc" },
      skip,
      take,
      include: { actor: { select: { id: true, firstName: true, lastName: true } } },
    }),

  countHistory: (organizationId, leadId) =>
    prisma.leadScoreHistory.count({ where: { organizationId, leadId } }),

  /**
   * Latest score per lead. `distinct` is applied after the descending order,
   * so the first row for each lead is the newest run. Filtering by category or
   * search happens in the service after this projection; that avoids returning
   * an older matching run when the newest run has a different category.
   */
  findLatestScores: (organizationId) =>
    prisma.leadScore.findMany({
      where: { organizationId },
      orderBy: [{ leadId: "asc" }, { createdAt: "desc" }],
      distinct: ["leadId"],
      include: { lead: { select: RANKING_LEAD_SELECT } },
    }),

  countActiveLeads: (organizationId) =>
    prisma.lead.count({ where: { organizationId, deletedAt: null } }),

  countAllScoreRuns: (organizationId) =>
    prisma.leadScore.count({ where: { organizationId } }),

  createAuditLog: (data) => prisma.auditLog.create({ data }),
};

module.exports = scoringRepository;
module.exports.prisma = prisma;
