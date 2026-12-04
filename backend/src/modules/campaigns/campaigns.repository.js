const prisma = require("../../lib/prisma");

const campaignsRepository = {
  prisma,

  findOrganization: (organizationId) =>
    prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true, timezone: true } }),

  findCampaign: (organizationId, campaignId) =>
    prisma.campaign.findFirst({
      where: { id: campaignId, organizationId },
      include: {
        template: true,
        recipients: { include: { lead: true, emailDraft: true }, orderBy: { createdAt: "desc" } },
        schedule: true,
        approvals: { include: { approver: { select: { id: true, firstName: true, lastName: true, email: true } } }, orderBy: { createdAt: "desc" } },
        activities: { include: { actor: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { createdAt: "desc" }, take: 50 },
      },
    }),

  listCampaigns: ({ organizationId, status, search, skip, take }) => {
    const where = { organizationId };
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { objective: { contains: search, mode: "insensitive" } },
      ];
    }
    return prisma.campaign.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip,
      take,
      include: {
        template: { select: { id: true, name: true } },
        _count: { select: { recipients: true } },
      },
    });
  },

  countCampaigns: ({ organizationId, status, search }) => {
    const where = { organizationId };
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { objective: { contains: search, mode: "insensitive" } },
      ];
    }
    return prisma.campaign.count({ where });
  },

  createCampaign: (data) => prisma.campaign.create({ data }),

  updateCampaign: (campaignId, data) => prisma.campaign.update({ where: { id: campaignId }, data }),

  deleteCampaign: (campaignId) => prisma.campaign.delete({ where: { id: campaignId } }),

  findLeadContexts: (organizationId, leadIds) =>
    prisma.lead.findMany({
      where: { id: { in: leadIds }, organizationId, deletedAt: null },
      include: {
        emailVerifications: { orderBy: { checkedAt: "desc" }, take: 1 },
        scores: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    }),

  findRecipients: (campaignId) =>
    prisma.campaignRecipient.findMany({ where: { campaignId }, include: { lead: true } }),

  createRecipients: (data) => prisma.campaignRecipient.createMany({ data, skipDuplicates: true }),

  findRecipient: (campaignId, recipientId) =>
    prisma.campaignRecipient.findFirst({ where: { id: recipientId, campaignId } }),

  deleteRecipient: (recipientId) => prisma.campaignRecipient.delete({ where: { id: recipientId } }),

  upsertSchedule: (data) =>
    prisma.campaignSchedule.upsert({
      where: { campaignId: data.campaignId },
      create: data,
      update: data,
    }),

  createApproval: (data) => prisma.campaignApproval.create({ data }),

  createActivity: (data) => prisma.campaignActivity.create({ data }),
};

module.exports = campaignsRepository;
module.exports.prisma = prisma;
