const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./aiEmail.service");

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
  return fail(res, error.status || fallbackStatus, error.message || "AI email request failed", error.code ? { code: error.code } : null);
}

const generate = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.generateEmail({
      organizationId,
      leadId: req.body?.leadId || null,
      actorId: req.userId,
      controlsInput: req.body || {},
      saveDrafts: req.body?.saveDrafts !== false,
    });
    return created(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const generateBulk = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.generateBulk({
      organizationId,
      leadIds: req.body.leadIds,
      actorId: req.userId,
      controlsInput: req.body || {},
    });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listDrafts = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listDrafts({
    organizationId,
    leadId: req.query.leadId,
    status: req.query.status,
    search: req.query.search,
    page: req.query.page || 1,
    limit: req.query.limit || 25,
  });
  return ok(res, result);
});

const getDraft = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const draft = await service.getDraft({ organizationId, draftId: req.params.id });
    return ok(res, { draft });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const updateDraft = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const draft = await service.updateDraft({
      organizationId,
      draftId: req.params.id,
      actorId: req.userId,
      data: req.body || {},
    });
    return ok(res, { draft });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const deleteDraft = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.deleteDraft({ organizationId, draftId: req.params.id });
    return ok(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const regenerateDraft = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.regenerateDraft({
      organizationId,
      draftId: req.params.id,
      actorId: req.userId,
      controlsInput: req.body || {},
      useAi: req.body?.useAi,
    });
    return created(res, result);
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const createTemplate = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const template = await service.createTemplate({
      organizationId,
      actorId: req.userId,
      data: req.body || {},
    });
    return created(res, { template });
  } catch (error) {
    return failFromError(res, 400, error);
  }
});

const listTemplates = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const result = await service.listTemplates({
    organizationId,
    page: req.query.page || 1,
    limit: req.query.limit || 25,
  });
  return ok(res, result);
});

const getSettings = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const settings = await service.getSettings({ organizationId, actorId: req.userId });
  return ok(res, { settings });
});

const updateSettings = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  const settings = await service.updateSettings({
    organizationId,
    actorId: req.userId,
    data: req.body || {},
  });
  return ok(res, { settings });
});

module.exports = {
  generate,
  generateBulk,
  listDrafts,
  getDraft,
  updateDraft,
  deleteDraft,
  regenerateDraft,
  createTemplate,
  listTemplates,
  getSettings,
  updateSettings,
};
