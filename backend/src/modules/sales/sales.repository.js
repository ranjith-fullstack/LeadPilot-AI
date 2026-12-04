const prisma = require("../../lib/prisma");

const salesRepository = {
  prisma,

  listPipelines: (organizationId) =>
    prisma.salesPipeline.findMany({ where: { organizationId }, include: { stages: { orderBy: { position: "asc" } } }, orderBy: { createdAt: "asc" } }),

  createPipeline: (data) => prisma.salesPipeline.create({ data }),

  findPipeline: (organizationId, id) =>
    prisma.salesPipeline.findFirst({ where: { id, organizationId }, include: { stages: { orderBy: { position: "asc" } } } }),

  updatePipeline: (id, data) => prisma.salesPipeline.update({ where: { id }, data }),

  createStage: (data) => prisma.pipelineStage.create({ data }),

  findStage: (organizationId, id) => prisma.pipelineStage.findFirst({ where: { id, organizationId } }),

  updateStage: (id, data) => prisma.pipelineStage.update({ where: { id }, data }),

  listDeals: ({ organizationId, pipelineId, stageId, assignedUserId, search, minValue, maxValue, from, to, skip, take }) => {
    const where = { organizationId };
    if (pipelineId) where.pipelineId = pipelineId;
    if (stageId) where.stageId = stageId;
    if (assignedUserId) where.assignedUserId = assignedUserId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { lead: { companyName: { contains: search, mode: "insensitive" } } },
      ];
    }
    if (minValue !== undefined || maxValue !== undefined) {
      where.value = {};
      if (minValue !== undefined) where.value.gte = minValue;
      if (maxValue !== undefined) where.value.lte = maxValue;
    }
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }
    return prisma.deal.findMany({ where, orderBy: { updatedAt: "desc" }, skip, take, include: { stage: true, lead: true, assignedUser: { select: { id: true, firstName: true, lastName: true } } } });
  },

  countDeals: ({ organizationId, pipelineId, stageId, assignedUserId, search, minValue, maxValue, from, to }) => {
    const where = { organizationId };
    if (pipelineId) where.pipelineId = pipelineId;
    if (stageId) where.stageId = stageId;
    if (assignedUserId) where.assignedUserId = assignedUserId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { lead: { companyName: { contains: search, mode: "insensitive" } } },
      ];
    }
    if (minValue !== undefined || maxValue !== undefined) {
      where.value = {};
      if (minValue !== undefined) where.value.gte = minValue;
      if (maxValue !== undefined) where.value.lte = maxValue;
    }
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) where.createdAt.lte = new Date(to);
    }
    return prisma.deal.count({ where });
  },

  findDeal: (organizationId, id) =>
    prisma.deal.findFirst({ where: { id, organizationId }, include: { stage: true, pipeline: true, lead: true, assignedUser: { select: { id: true, firstName: true, lastName: true, email: true } }, stageHistory: { orderBy: { createdAt: "desc" }, include: { fromStage: true, toStage: true } }, activities: { orderBy: { createdAt: "desc" }, take: 50 }, tasks: { orderBy: { createdAt: "desc" } } } }),

  createDeal: (data) => prisma.deal.create({ data, include: { stage: true, lead: true } }),

  updateDeal: (id, data) => prisma.deal.update({ where: { id }, data }),

  createStageHistory: (data) => prisma.dealStageHistory.create({ data }),

  createActivity: (data) => prisma.dealActivity.create({ data }),

  listActivities: (dealId) => prisma.dealActivity.findMany({ where: { dealId }, orderBy: { createdAt: "desc" }, take: 100 }),

  createTask: (data) => prisma.salesTask.create({ data }),

  listTasks: ({ organizationId, dealId, assignedUserId, status, skip, take }) => {
    const where = { organizationId };
    if (dealId) where.dealId = dealId;
    if (assignedUserId) where.assignedUserId = assignedUserId;
    if (status) where.status = status;
    return prisma.salesTask.findMany({ where, orderBy: { dueAt: "asc" }, skip, take, include: { deal: { select: { id: true, name: true } }, assignedUser: { select: { id: true, firstName: true, lastName: true } } } });
  },

  countTasks: ({ organizationId, dealId, assignedUserId, status }) => {
    const where = { organizationId };
    if (dealId) where.dealId = dealId;
    if (assignedUserId) where.assignedUserId = assignedUserId;
    if (status) where.status = status;
    return prisma.salesTask.count({ where });
  },

  findTask: (organizationId, id) => prisma.salesTask.findFirst({ where: { id, organizationId }, include: { comments: { orderBy: { createdAt: "asc" } } } }),

  updateTask: (id, data) => prisma.salesTask.update({ where: { id }, data }),

  createTaskComment: (data) => prisma.salesTaskComment.create({ data }),
};

module.exports = salesRepository;
module.exports.prisma = prisma;
