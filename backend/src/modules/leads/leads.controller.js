const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const service = require("./leads.service");
const repo = require("./leads.repository");
const prisma = require("../../lib/prisma");
const { loadMembershipFromQuery } = require("../../middleware/organization");
const billing = require("../billing/billing.service");

// Resolve org membership for lead routes where orgId comes from query/body
async function resolveOrg(req, res) {
  const organizationId = req.query.organizationId || req.body.organizationId;
  if (!organizationId) {
    res.status(400).json({ success: false, message: "organizationId required", data: null, errors: null, timestamp: new Date().toISOString() });
    return null;
  }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) {
    res.status(403).json({ success: false, message: "Access denied", data: null, errors: null, timestamp: new Date().toISOString() });
    return null;
  }
  req.orgMembership = membership;
  return organizationId;
}

function canWrite(role) {
  return ["OWNER", "ADMIN", "MANAGER", "MEMBER"].includes(role);
}
function canDelete(role) {
  return ["OWNER", "ADMIN", "MANAGER"].includes(role);
}

const createLead = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  let reserved = false;
  try {
    await billing.enforceUsage({ organizationId, metric: "leads", quantity: 1, source: "leads" });
    reserved = true;
    const result = await service.createLead({ organizationId, actorId: req.userId, data: req.body });
    return created(res, result, "Lead created");
  } catch (e) {
    if (reserved) await billing.releaseUsage({ organizationId, metric: "leads", quantity: 1, source: "leads" }).catch(() => {});
    return fail(res, e.status || 400, e.message);
  }
});

const listLeads = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const page = req.query.page ? parseInt(req.query.page, 10) : 1;
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
  const tags = req.query.tags ? (Array.isArray(req.query.tags) ? req.query.tags : [req.query.tags]) : undefined;
  const data = await service.listLeads({
    organizationId,
    page,
    limit,
    search: req.query.search,
    status: req.query.status,
    source: req.query.source,
    industry: req.query.industry,
    ownerId: req.query.ownerId,
    country: req.query.country,
    city: req.query.city,
    createdFrom: req.query.createdFrom,
    createdTo: req.query.createdTo,
    sortBy: req.query.sortBy,
    sortOrder: req.query.sortOrder,
    tags,
  });
  return ok(res, data);
});

const getLead = asyncHandler(async (req, res) => {
  const lead = await service.getLead(req.params.leadId, null);
  // need org check: fetch lead first
  if (!lead) return fail(res, 404, "Lead not found");
  const organizationId = lead.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  // reload with relations (already included)
  return ok(res, { lead });
});

const updateLead = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canWrite(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const lead = await service.updateLead({ leadId: req.params.leadId, organizationId, actorId: req.userId, data: req.body });
    return ok(res, { lead });
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const deleteLead = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canDelete(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    await service.deleteLead({ leadId: req.params.leadId, organizationId, actorId: req.userId });
    return ok(res, null, "Lead deleted");
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const restoreLead = asyncHandler(async (req, res) => {
  const existing = await repo.findById(req.params.leadId);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canDelete(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const lead = await service.restoreLead({ leadId: req.params.leadId, organizationId, actorId: req.userId });
    return ok(res, { lead });
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const duplicates = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.duplicateCheck({ organizationId, email: req.query.email, companyName: req.query.companyName, city: req.query.city, phone: req.query.phone, website: req.query.website });
  return ok(res, data);
});

const mergePreview = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  try {
    const data = await service.mergePreview({ leadId: req.params.leadId, organizationId, otherId: req.body.otherId });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const mergeLeads = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canDelete(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const data = await service.mergeLeads({ primaryId: req.params.leadId, secondaryId: req.body.otherId, organizationId, actorId: req.userId, fieldChoices: req.body.fieldChoices });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

// Notes
const listNotes = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  const data = await service.listNotes(req.params.leadId, organizationId);
  return ok(res, data);
});

const createNote = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canWrite(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const note = await service.createNote({ leadId: req.params.leadId, organizationId, authorId: req.userId, content: req.body.content });
    return created(res, { note });
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const updateNote = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  const note = await repo.findNote(req.params.noteId);
  if (!note || note.authorId !== req.userId) {
    // allow admin/owner
    if (!["OWNER", "ADMIN"].includes(membership.role)) return fail(res, 403, "Cannot edit this note");
  }
  try {
    const updated = await service.updateNote({ noteId: req.params.noteId, leadId: req.params.leadId, organizationId, actorId: req.userId, content: req.body.content });
    return ok(res, { note: updated });
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const deleteNote = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  const note = await repo.findNote(req.params.noteId);
  if (!note) return fail(res, 404, "Note not found");
  if (note.authorId !== req.userId && !["OWNER", "ADMIN"].includes(membership.role)) return fail(res, 403, "Cannot delete this note");
  try {
    await service.deleteNote({ noteId: req.params.noteId, leadId: req.params.leadId, organizationId });
    return ok(res, null, "Note deleted");
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

// Tags
const listTags = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const data = await service.listTags(organizationId);
  return ok(res, data);
});

const createTag = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const tag = await service.createTag({ organizationId, name: req.body.name, color: req.body.color });
    return created(res, { tag });
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const updateTag = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const tag = await service.updateTag({ tagId: req.params.tagId, organizationId, data: req.body });
    return ok(res, { tag });
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const deleteTag = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canDelete(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    await service.deleteTag({ tagId: req.params.tagId, organizationId });
    return ok(res, null, "Tag deleted");
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const assignTag = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canWrite(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    await service.assignTag({ leadId: req.params.leadId, tagId: req.params.tagId, organizationId, actorId: req.userId });
    return ok(res, null, "Tag assigned");
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const unassignTag = asyncHandler(async (req, res) => {
  const existing = await service.getLead(req.params.leadId, null);
  if (!existing) return fail(res, 404, "Lead not found");
  const organizationId = existing.organizationId;
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return fail(res, 403, "Access denied");
  if (!canWrite(membership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    await service.unassignTag({ leadId: req.params.leadId, tagId: req.params.tagId, organizationId, actorId: req.userId });
    return ok(res, null, "Tag removed");
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

// Import
const importPreview = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const data = await service.importPreview({ organizationId, rows: req.body.rows });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const importCommit = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  try {
    const data = await service.importCommit({ organizationId, actorId: req.userId, rows: req.body.rows });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const getImportJob = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const job = await service.getImportJob(req.params.jobId, organizationId);
  if (!job) return fail(res, 404, "Job not found");
  return ok(res, { job });
});

// Export
const exportLeads = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  const items = await service.exportLeads({ organizationId, filters: req.query });
  // build CSV
  const header = ["firstName", "lastName", "companyName", "jobTitle", "email", "phone", "website", "industry", "country", "city", "status", "source", "createdAt"];
  const rows = items.map((l) => header.map((h) => {
    const v = l[h];
    const s = v === null || v === undefined ? "" : String(v);
    // CSV escaping + formula safety
    if (/^[=+\-@]/.test(s)) return `"'${s.replace(/"/g, '""')}"`;
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }).join(","));
  const csv = [header.join(","), ...rows].join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=leads.csv");
  res.send(csv);
});

// Bulk
const bulkStatus = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  const data = await service.bulkStatus({ organizationId, actorId: req.userId, leadIds: req.body.leadIds, status: req.body.status });
  return ok(res, data);
});

const bulkAssign = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  const data = await service.bulkAssign({ organizationId, actorId: req.userId, leadIds: req.body.leadIds, ownerId: req.body.ownerId });
  return ok(res, data);
});

const bulkDelete = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canDelete(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  const data = await service.bulkDelete({ organizationId, actorId: req.userId, leadIds: req.body.leadIds });
  return ok(res, data);
});

const bulkTags = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  if (!canWrite(req.orgMembership.role)) return fail(res, 403, "Insufficient permissions");
  const data = await service.bulkTags({ organizationId, actorId: req.userId, leadIds: req.body.leadIds, tagId: req.body.tagId, action: req.body.action });
  return ok(res, data);
});

module.exports = {
  createLead, listLeads, getLead, updateLead, deleteLead, restoreLead,
  duplicates, mergePreview, mergeLeads,
  listNotes, createNote, updateNote, deleteNote,
  listTags, createTag, updateTag, deleteTag, assignTag, unassignTag,
  importPreview, importCommit, getImportJob, exportLeads,
  bulkStatus, bulkAssign, bulkDelete, bulkTags,
};
