const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./proposals.service");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query?.organizationId || req.body?.organizationId;
  if (!organizationId) { fail(res, 400, "organizationId required"); return null; }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) { fail(res, 403, "Access denied"); return null; }
  if (write && !isAtLeast(membership.role, "MEMBER")) { fail(res, 403, "Insufficient permissions"); return null; }
  req.orgMembership = membership;
  return organizationId;
}

function failFromError(res, fallback, error) {
  return fail(res, error.status || fallback, error.message || "Proposal request failed", error.code ? { code: error.code } : null);
}

const create = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return created(res, { proposal: await service.createProposal({ organizationId, userId: req.userId, body: req.body }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const list = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try { return ok(res, { items: await service.listProposals({ organizationId, query: req.query }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const get = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try { return ok(res, { proposal: await service.getProposal({ organizationId, id: req.params.id }) }); }
  catch (e) { return failFromError(res, 404, e); }
});

const update = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return ok(res, { proposal: await service.updateProposal({ organizationId, userId: req.userId, id: req.params.id, body: req.body }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const remove = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return ok(res, await service.deleteProposal({ organizationId, userId: req.userId, id: req.params.id })); }
  catch (e) { return failFromError(res, 400, e); }
});

const generateAi = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return ok(res, await service.generateAI({ organizationId, userId: req.userId, id: req.params.id, prompt: req.body.prompt })); }
  catch (e) { return failFromError(res, 400, e); }
});

const approve = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return ok(res, { proposal: await service.approveProposal({ organizationId, userId: req.userId, id: req.params.id, comment: req.body.comment }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const exportPdf = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const pdf = await service.exportPdf({ organizationId, userId: req.userId, id: req.params.id });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="proposal-${req.params.id}.pdf"`);
    return res.status(200).send(pdf);
  } catch (e) { return failFromError(res, 400, e); }
});

const share = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return ok(res, await service.shareProposal({ organizationId, userId: req.userId, id: req.params.id, expiresInDays: req.body.expiresInDays })); }
  catch (e) { return failFromError(res, 400, e); }
});

const revokeLink = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return ok(res, await service.revokeShare({ organizationId, userId: req.userId, id: req.params.id })); }
  catch (e) { return failFromError(res, 400, e); }
});

const activities = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try { return ok(res, { items: await service.getActivities({ organizationId, id: req.params.id }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const listTemplates = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try { return ok(res, { items: await service.listTemplates({ organizationId }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const createTemplate = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try { return created(res, { template: await service.createTemplate({ organizationId, userId: req.userId, body: req.body }) }); }
  catch (e) { return failFromError(res, 400, e); }
});

const publicGet = asyncHandler(async (req, res) => {
  try { return ok(res, await service.getPublicProposal({ token: req.params.token })); }
  catch (e) { return failFromError(res, 404, e); }
});

module.exports = { create, list, get, update, remove, generateAi, approve, exportPdf, share, revokeLink, activities, listTemplates, createTemplate, publicGet };
