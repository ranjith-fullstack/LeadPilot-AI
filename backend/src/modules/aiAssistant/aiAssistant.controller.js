const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./aiAssistant.service");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query?.organizationId || (req.body && req.body.organizationId);
  if (!organizationId) {
    fail(res, 400, "organizationId required");
    return null;
  }
  const membership = await prisma.membership.findFirst({
    where: { organizationId, userId: req.userId, status: "ACTIVE" },
  });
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
  return fail(
    res,
    error.status || fallbackStatus,
    error.message || "AI assistant request failed",
    error.code ? { code: error.code } : null,
  );
}

function writeSse(res, event, data) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

const chat = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.chat({
      organizationId,
      userId: req.userId,
      body: { ...req.body, organizationId },
    });

    if (req.body.stream) {
      res.status(200);
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      writeSse(res, "meta", {
        conversation: result.conversation,
        sources: result.sources,
        aiAvailable: result.aiAvailable,
        provider: result.provider,
        model: result.model,
        warning: result.warning,
      });
      const answer = String(result.reply.answer || "");
      const chunkSize = 120;
      for (let index = 0; index < answer.length; index += chunkSize) {
        writeSse(res, "chunk", { text: answer.slice(index, index + chunkSize) });
      }
      writeSse(res, "done", {
        assistantMessage: result.assistantMessage,
        reply: result.reply,
        recommendations: result.recommendations,
        actions: result.actions,
      });
      return res.end();
    }

    return created(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listConversations = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const items = await service.listConversations({ organizationId, userId: req.userId });
  return ok(res, { items });
});

const getConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const result = await service.getConversation({ organizationId, userId: req.userId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 404, error);
  }
});

const deleteConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.deleteConversation({ organizationId, userId: req.userId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 404, error);
  }
});

const clearConversation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.clearConversation({ organizationId, userId: req.userId, id: req.params.id });
    return ok(res, { conversation: result });
  } catch (error) {
    return failFromError(res, 404, error);
  }
});

const listRecommendations = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const items = await service.listRecommendations({
    organizationId,
    userId: req.userId,
    status: req.query.status || "ACTIVE",
  });
  return ok(res, { items });
});

const dismissRecommendation = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const recommendation = await service.dismissRecommendation({
      organizationId,
      userId: req.userId,
      id: req.params.id,
    });
    return ok(res, { recommendation });
  } catch (error) {
    return failFromError(res, 404, error);
  }
});

const listActions = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const items = await service.listActions({
    organizationId,
    userId: req.userId,
    conversationId: req.query.conversationId || null,
  });
  return ok(res, { items });
});

const approveAction = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.approveAction({ organizationId, userId: req.userId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const rejectAction = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.rejectAction({ organizationId, userId: req.userId, id: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

module.exports = {
  chat,
  listConversations,
  getConversation,
  deleteConversation,
  clearConversation,
  listRecommendations,
  dismissRecommendation,
  listActions,
  approveAction,
  rejectAction,
};
