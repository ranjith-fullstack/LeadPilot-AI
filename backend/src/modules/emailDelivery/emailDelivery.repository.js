const prisma = require("../../lib/prisma");
const crypto = require("crypto");

const emailDeliveryRepository = {
  prisma,

  findProviderConfig: (organizationId, id) =>
    prisma.emailProviderConfiguration.findFirst({ where: { id, organizationId } }),

  listProviderConfigs: (organizationId) =>
    prisma.emailProviderConfiguration.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } }),

  createProviderConfig: (data) => prisma.emailProviderConfiguration.create({ data }),
  updateProviderConfig: (id, data) => prisma.emailProviderConfiguration.update({ where: { id }, data }),
  deleteProviderConfig: (id) => prisma.emailProviderConfiguration.delete({ where: { id } }),

  findJob: (organizationId, id) =>
    prisma.emailJob.findFirst({
      where: { id, organizationId },
      include: { events: { orderBy: { createdAt: "desc" } }, providerConfig: true },
    }),

  listJobs: ({ organizationId, status, campaignId, skip, take }) => {
    const where = { organizationId };
    if (status) where.status = status;
    if (campaignId) where.campaignId = campaignId;
    return prisma.emailJob.findMany({ where, orderBy: { createdAt: "desc" }, skip, take });
  },

  countJobs: ({ organizationId, status, campaignId }) => {
    const where = { organizationId };
    if (status) where.status = status;
    if (campaignId) where.campaignId = campaignId;
    return prisma.emailJob.count({ where });
  },

  createJob: (data) => prisma.emailJob.create({ data }),
  updateJob: (id, data) => prisma.emailJob.update({ where: { id }, data }),

  claimDueJobs: async ({ limit = 5 }) => {
    const now = new Date();
    const candidates = await prisma.emailJob.findMany({
      where: { status: "QUEUED", scheduledAt: { lte: now } },
      orderBy: { scheduledAt: "asc" },
      take: limit,
      select: { id: true },
    });
    const claimed = [];
    for (const candidate of candidates) {
      const result = await prisma.emailJob.updateMany({
        where: { id: candidate.id, status: "QUEUED" },
        data: { status: "PROCESSING", startedAt: new Date(), attemptCount: { increment: 1 } },
      });
      if (result.count === 1) claimed.push(candidate.id);
    }
    if (claimed.length === 0) return [];
    return prisma.emailJob.findMany({ where: { id: { in: claimed } } });
  },

  createEvent: (data) => prisma.emailDeliveryEvent.create({ data }),

  findSuppression: (organizationId, email, reason) =>
    prisma.emailSuppression.findFirst({ where: { organizationId, email: email.toLowerCase(), reason } }),

  listSuppressions: ({ organizationId, skip, take }) =>
    prisma.emailSuppression.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, skip, take }),

  countSuppressions: (organizationId) => prisma.emailSuppression.count({ where: { organizationId } }),

  createSuppression: (data) => prisma.emailSuppression.create({ data }),

  deleteSuppression: (id) => prisma.emailSuppression.delete({ where: { id } }),

  findUnsubscribeByToken: (token) => prisma.emailUnsubscribe.findUnique({ where: { token } }),

  createUnsubscribe: (data) => prisma.emailUnsubscribe.create({ data }),

  listUnsubscribes: ({ organizationId, skip, take }) =>
    prisma.emailUnsubscribe.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, skip, take }),

  countUnsubscribes: (organizationId) => prisma.emailUnsubscribe.count({ where: { organizationId } }),

  findWebhookEvent: (provider, providerEventId) =>
    prisma.emailWebhookEvent.findUnique({ where: { provider_providerEventId: { provider, providerEventId } } }),

  createWebhookEvent: (data) => prisma.emailWebhookEvent.create({ data }),
  updateWebhookEvent: (id, data) => prisma.emailWebhookEvent.update({ where: { id }, data }),

  countRecentJobsForProvider: (providerConfigId, since) =>
    prisma.emailJob.count({
      where: { providerConfigId, status: "SENT", sentAt: { gte: since } },
    }),

  countRecentJobsToDomain: (domain, since) =>
    prisma.emailJob.count({
      where: { toEmail: { endsWith: `@${domain}` }, status: "SENT", sentAt: { gte: since } },
    }),

  generateToken: () => crypto.randomBytes(32).toString("hex"),
};

module.exports = emailDeliveryRepository;
module.exports.prisma = prisma;
