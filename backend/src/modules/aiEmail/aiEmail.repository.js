const prisma = require("../../lib/prisma");
const { DEFAULT_SETTINGS } = require("./aiEmail.constants");

const aiEmailRepository = {
  prisma,

  findLeadContext: (organizationId, leadId) =>
    prisma.lead.findFirst({
      where: { id: leadId, organizationId, deletedAt: null },
      include: {
        emailVerifications: { orderBy: { checkedAt: "desc" }, take: 1 },
        websiteSnapshots: { orderBy: { checkedAt: "desc" }, take: 1 },
        activities: { orderBy: { createdAt: "desc" }, take: 10 },
      },
    }),

  findLeadsContext: (organizationId, leadIds) =>
    prisma.lead.findMany({
      where: { id: { in: leadIds }, organizationId, deletedAt: null },
      include: {
        emailVerifications: { orderBy: { checkedAt: "desc" }, take: 1 },
        websiteSnapshots: { orderBy: { checkedAt: "desc" }, take: 1 },
      },
    }),

  findLatestScore: (organizationId, leadId) =>
    prisma.leadScore.findFirst({
      where: { organizationId, leadId },
      orderBy: { createdAt: "desc" },
      include: { factors: true },
    }),

  findOrganization: (organizationId) =>
    prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true, name: true, industry: true, country: true, website: true },
    }),

  getSettings: (organizationId) =>
    prisma.emailGenerationSettings.findUnique({ where: { organizationId } }),

  createSettings: ({ organizationId, actorId = null }) =>
    prisma.emailGenerationSettings.create({
      data: { organizationId, updatedById: actorId, ...DEFAULT_SETTINGS },
    }),

  getOrCreateSettings: async ({ organizationId, actorId = null }) => {
    const existing = await aiEmailRepository.getSettings(organizationId);
    if (existing) return existing;
    try {
      return await aiEmailRepository.createSettings({ organizationId, actorId });
    } catch (error) {
      if (error && error.code === "P2002") {
        return aiEmailRepository.getSettings(organizationId);
      }
      throw error;
    }
  },

  updateSettings: (organizationId, data) =>
    prisma.emailGenerationSettings.update({ where: { organizationId }, data }),

  createDraft: (data) => prisma.emailDraft.create({ data }),

  findDraft: (organizationId, draftId) =>
    prisma.emailDraft.findFirst({
      where: { id: draftId, organizationId },
      include: { lead: { select: { id: true, firstName: true, lastName: true, companyName: true, email: true } } },
    }),

  updateDraft: (draftId, data) => prisma.emailDraft.update({ where: { id: draftId }, data }),

  deleteDraft: (draftId) => prisma.emailDraft.delete({ where: { id: draftId } }),

  listDrafts: ({ organizationId, leadId, status, search, skip, take }) => {
    const where = { organizationId };
    if (leadId) where.leadId = leadId;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: "insensitive" } },
        { body: { contains: search, mode: "insensitive" } },
        { title: { contains: search, mode: "insensitive" } },
      ];
    }
    return prisma.emailDraft.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip,
      take,
      include: { lead: { select: { id: true, firstName: true, lastName: true, companyName: true } } },
    });
  },

  countDrafts: ({ organizationId, leadId, status, search }) => {
    const where = { organizationId };
    if (leadId) where.leadId = leadId;
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { subject: { contains: search, mode: "insensitive" } },
        { body: { contains: search, mode: "insensitive" } },
        { title: { contains: search, mode: "insensitive" } },
      ];
    }
    return prisma.emailDraft.count({ where });
  },

  createTemplate: (data) => prisma.emailTemplate.create({ data }),

  listTemplates: ({ organizationId, skip, take }) =>
    prisma.emailTemplate.findMany({
      where: { organizationId },
      orderBy: { updatedAt: "desc" },
      skip,
      take,
    }),

  countTemplates: (organizationId) =>
    prisma.emailTemplate.count({ where: { organizationId } }),

  createHistory: (data) => prisma.emailGenerationHistory.create({ data }),
};

module.exports = aiEmailRepository;
module.exports.prisma = prisma;
