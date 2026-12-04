const prisma = require("../../lib/prisma");

const conversationInclude = {
  messages: { orderBy: { createdAt: "asc" }, take: 200 },
};

function createConversation({ organizationId, userId, title }) {
  return prisma.aIConversation.create({
    data: { organizationId, userId, title: title || "New conversation" },
  });
}

function findConversation({ organizationId, userId, id }) {
  return prisma.aIConversation.findFirst({
    where: { id, organizationId, userId },
    include: conversationInclude,
  });
}

function listConversations({ organizationId, userId, take = 50 }) {
  return prisma.aIConversation.findMany({
    where: { organizationId, userId },
    orderBy: { updatedAt: "desc" },
    take,
    include: { _count: { select: { messages: true } } },
  });
}

function updateConversation(id, data) {
  return prisma.aIConversation.update({ where: { id }, data });
}

function deleteConversation(id) {
  return prisma.aIConversation.delete({ where: { id } });
}

function countMessages(conversationId) {
  return prisma.aIConversationMessage.count({ where: { conversationId } });
}

function createMessage(data) {
  return prisma.aIConversationMessage.create({ data });
}

function listMessages({ organizationId, conversationId, since = null, take = 20 }) {
  const where = { organizationId, conversationId };
  if (since) where.createdAt = { gte: since };
  return prisma.aIConversationMessage.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take,
  });
}

function createRecommendation(data) {
  return prisma.aIRecommendation.create({ data });
}

function listRecommendations({ organizationId, userId, status = "ACTIVE", take = 50 }) {
  const where = { organizationId, userId };
  if (status) where.status = status;
  return prisma.aIRecommendation.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take,
  });
}

function findRecommendation({ organizationId, userId, id }) {
  return prisma.aIRecommendation.findFirst({ where: { id, organizationId, userId } });
}

function findActiveRecommendation({ organizationId, userId, type, title }) {
  return prisma.aIRecommendation.findFirst({
    where: { organizationId, userId, type, title, status: "ACTIVE" },
  });
}

function updateRecommendation(id, data) {
  return prisma.aIRecommendation.update({ where: { id }, data });
}

function createActionRequest(data) {
  return prisma.aIActionRequest.create({ data });
}

function listActionRequests({ organizationId, userId, conversationId = null, take = 50 }) {
  const where = { organizationId, userId };
  if (conversationId) where.conversationId = conversationId;
  return prisma.aIActionRequest.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take,
    include: { executions: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
}

function findActionRequest({ organizationId, userId, id }) {
  return prisma.aIActionRequest.findFirst({
    where: { id, organizationId, userId },
    include: {
      conversation: { select: { id: true, title: true } },
      executions: { orderBy: { createdAt: "desc" } },
    },
  });
}

function updateActionRequest(id, data) {
  return prisma.aIActionRequest.update({ where: { id }, data });
}

function createActionExecution(data) {
  return prisma.aIActionExecution.create({ data });
}

module.exports = {
  createConversation,
  findConversation,
  listConversations,
  updateConversation,
  deleteConversation,
  countMessages,
  createMessage,
  listMessages,
  createRecommendation,
  listRecommendations,
  findRecommendation,
  findActiveRecommendation,
  updateRecommendation,
  createActionRequest,
  listActionRequests,
  findActionRequest,
  updateActionRequest,
  createActionExecution,
};
