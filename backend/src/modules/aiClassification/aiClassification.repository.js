const prisma = require("../../lib/prisma");

const aiClassificationRepository = {
  prisma,

  findMessage: (organizationId, messageId) =>
    prisma.emailMessage.findFirst({
      where: { id: messageId, organizationId },
      include: { conversation: { include: { lead: true, campaign: true } } },
    }),

  findClassification: (organizationId, messageId) =>
    prisma.emailClassification.findFirst({ where: { organizationId, messageId }, include: { intent: true, actions: true } }),

  createClassification: (data) => prisma.emailClassification.create({ data, include: { intent: true, actions: true } }),

  updateClassification: (id, data) => prisma.emailClassification.update({ where: { id }, data, include: { intent: true, actions: true } }),

  createIntent: (data) => prisma.emailIntent.create({ data }),

  updateIntent: (classificationId, data) =>
    prisma.emailIntent.upsert({ where: { classificationId }, create: { classificationId, ...data }, update: data }),

  createHistory: (data) => prisma.emailClassificationHistory.create({ data }),

  listHistory: ({ organizationId, skip, take }) =>
    prisma.emailClassificationHistory.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" }, skip, take }),

  countHistory: (organizationId) => prisma.emailClassificationHistory.count({ where: { organizationId } }),

  createRecommendation: (data) => prisma.emailActionRecommendation.create({ data }),

  findRecommendation: (organizationId, id) =>
    prisma.emailActionRecommendation.findFirst({ where: { id, organizationId } }),

  updateRecommendation: (id, data) => prisma.emailActionRecommendation.update({ where: { id }, data }),

  listClassifications: ({ organizationId, category, skip, take }) => {
    const where = { organizationId };
    if (category) where.category = category;
    return prisma.emailClassification.findMany({ where, orderBy: { createdAt: "desc" }, skip, take, include: { message: true, intent: true, actions: true } });
  },

  countClassifications: (organizationId, category) => {
    const where = { organizationId };
    if (category) where.category = category;
    return prisma.emailClassification.count({ where });
  },
};

module.exports = aiClassificationRepository;
module.exports.prisma = prisma;
