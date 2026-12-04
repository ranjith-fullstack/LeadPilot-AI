const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./inbox.service");
const repo = require("./inbox.repository");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query?.organizationId || (req.body && req.body.organizationId);
  if (!organizationId) {
    fail(res, 400, "organizationId required");
    return null;
  }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) {
    fail(res, 403, "Access denied");
    return null;
  }
  if (write && !isAtLeast(membership.role, "MEMBER")) {
    fail(res, 403, "Insufficient permissions");
    return null;
  }
  req.orgMembership = membership;
  return organizationId;
}

function failFromError(res, fallbackStatus, error) {
  return fail(res, error.status || fallbackStatus, error.message || "Inbox request failed", error.code ? { code: error.code } : null);
}

const createMailbox = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const mailbox = await service.createMailboxAccount({ organizationId, actorId: req.userId, data: req.body || {} });
    return created(res, { mailbox });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listMailboxes = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const mailboxes = await service.listMailboxAccounts(organizationId);
  return ok(res, { items: mailboxes });
});

const testMailbox = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.testMailboxAccount({ organizationId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const syncMailbox = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.syncMailbox({ organizationId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listConversations = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listConversations({ organizationId, filters: { ...req.query, page: req.query.page, limit: req.query.limit } });
  return ok(res, result);
});

const getConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const conversation = await service.getConversation({ organizationId, id: req.params.id });
    return ok(res, { conversation });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const conversation = await service.updateConversation({ organizationId, id: req.params.id, data: { ...req.body, actorId: req.userId } });
    return ok(res, { conversation });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const replyConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const message = await service.sendReply({ organizationId, conversationId: req.params.id, actorId: req.userId, data: req.body || {} });
    return created(res, { message });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const forwardConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const message = await service.forwardMessage({ organizationId, conversationId: req.params.id, actorId: req.userId, data: req.body || {} });
    return created(res, { message });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const assignConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const conversation = await service.assignConversation({ organizationId, id: req.params.id, assignedUserId: req.body.assignedUserId, actorId: req.userId });
    return ok(res, { conversation });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const markRead = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const conversation = await service.markRead({ organizationId, id: req.params.id });
    return ok(res, { conversation });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const archiveConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const conversation = await service.archiveConversation({ organizationId, id: req.params.id });
    return ok(res, { conversation });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const searchConversations = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.searchConversations({ organizationId, query: req.query.q });
  return ok(res, result);
});

module.exports = {
  createMailbox,
  listMailboxes,
  testMailbox,
  syncMailbox,
  listConversations,
  getConversation,
  updateConversation,
  replyConversation,
  forwardConversation,
  assignConversation,
  markRead,
  archiveConversation,
  searchConversations,
};
