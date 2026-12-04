const repo = require("./leads.repository");
const { generateToken } = require("../../utils/tokenHash");

function normalizeEmail(email) {
  if (!email) return null;
  return email.trim().toLowerCase();
}

function normalizeDomain(website) {
  if (!website) return null;
  try {
    const u = new URL(website.startsWith("http") ? website : `https://${website}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

function normalizePhone(phone) {
  if (!phone) return null;
  return phone.replace(/[^\d+]/g, "");
}

/**
 * Creates a lead using an existing Prisma transaction client so callers such
 * as lead discovery can convert a result atomically.
 */
async function createLeadRecord(tx, { organizationId, actorId, data }) {
  const email = normalizeEmail(data.email);
  const domain = data.domain || normalizeDomain(data.website);
  const phone = normalizePhone(data.phone);
  const fullName = [data.firstName, data.lastName].filter(Boolean).join(" ").trim() || null;

  const lead = await tx.lead.create({
    data: {
      organizationId,
      firstName: data.firstName || null,
      lastName: data.lastName || null,
      fullName,
      companyName: data.companyName,
      jobTitle: data.jobTitle || null,
      email,
      phone,
      website: data.website || null,
      domain,
      industry: data.industry || null,
      companySize: data.companySize || null,
      country: data.country || null,
      state: data.state || null,
      city: data.city || null,
      postalCode: data.postalCode || null,
      address: data.address || null,
      linkedinUrl: data.linkedinUrl || null,
      source: data.source || "MANUAL",
      status: data.status || "NEW",
      ownerId: data.ownerId || null,
      score: data.score ?? null,
    },
    include: { owner: true, tagAssignments: { include: { tag: true } } },
  });
  await tx.leadActivity.create({
    data: {
      organizationId,
      leadId: lead.id,
      actorId,
      action: "LEAD_CREATED",
      description: "Lead created",
      metadata: { source: lead.source },
    },
  });
  return lead;
}

async function createLead({ organizationId, actorId, data }) {
  const email = normalizeEmail(data.email);
  const domain = data.domain || normalizeDomain(data.website);
  const phone = normalizePhone(data.phone);

  // duplicate detection
  const dupes = await repo.findDuplicates(organizationId, { email, domain, companyName: data.companyName, city: data.city, phone });
  // don't block, just record

  const lead = await repo.prisma.$transaction((tx) => createLeadRecord(tx, { organizationId, actorId, data }));
  return { lead, duplicates: dupes };
}

async function getLead(leadId, organizationId) {
  const lead = await repo.findById(leadId);
  if (!lead) return null;
  if (organizationId && lead.organizationId !== organizationId) return null;
  if (lead.deletedAt) return null;
  return lead;
}

async function updateLead({ leadId, organizationId, actorId, data }) {
  const existing = await getLead(leadId, organizationId);
  if (!existing) throw Object.assign(new Error("Lead not found"), { status: 404 });

  const changes = {};
  const fields = ["firstName", "lastName", "companyName", "jobTitle", "email", "phone", "website", "domain", "industry", "companySize", "country", "state", "city", "postalCode", "address", "linkedinUrl", "source", "status", "ownerId", "score"];
  for (const f of fields) {
    if (data[f] !== undefined) {
      if (f === "email") changes.email = normalizeEmail(data.email);
      else if (f === "phone") changes.phone = normalizePhone(data.phone);
      else if (f === "domain") changes.domain = data.domain;
      else if (f === "website") { changes.website = data.website; if (data.domain === undefined) changes.domain = normalizeDomain(data.website); }
      else changes[f] = data[f];
    }
  }
  if (data.firstName !== undefined || data.lastName !== undefined) {
    const fn = changes.firstName !== undefined ? changes.firstName : existing.firstName;
    const ln = changes.lastName !== undefined ? changes.lastName : existing.lastName;
    changes.fullName = [fn, ln].filter(Boolean).join(" ").trim() || null;
  }
  if (data.status === "VERIFIED" && !existing.verifiedAt) changes.verifiedAt = new Date();
  if (data.status === "QUALIFIED" && !existing.qualifiedAt) changes.qualifiedAt = new Date();

  const lead = await repo.prisma.$transaction(async (tx) => {
    const l = await tx.lead.update({ where: { id: leadId }, data: changes, include: { owner: true, tagAssignments: { include: { tag: true } } } });
    await tx.leadActivity.create({
      data: { organizationId, leadId, actorId, action: "LEAD_UPDATED", description: "Lead updated", metadata: { changes: Object.keys(changes) } },
    });
    return l;
  });

  // Module 09 automation: a score stops being current when a scoring-relevant
  // lead field changes. The update is best effort; score history is preserved.
  const scoringInputs = [
    "firstName", "lastName", "fullName", "companyName", "jobTitle", "email", "phone",
    "website", "domain", "industry", "companySize", "country", "state", "city",
    "linkedinUrl", "companyDescription", "businessCategory", "websiteTitle",
    "metaDescription", "contactPageUrl", "socialUrls", "status",
  ];
  if (Object.keys(changes).some((field) => scoringInputs.includes(field))) {
    try {
      await require("../scoring/scoring.service").markLeadScoreOutdated({
        organizationId,
        leadId,
        reason: "Lead information changed after this score was calculated.",
      });
    } catch {
      // Scoring must never make a successful lead update fail.
    }
  }

  return lead;
}

async function deleteLead({ leadId, organizationId, actorId }) {
  const existing = await getLead(leadId, organizationId);
  if (!existing) throw Object.assign(new Error("Lead not found"), { status: 404 });
  await repo.prisma.$transaction(async (tx) => {
    await tx.lead.update({ where: { id: leadId }, data: { deletedAt: new Date() } });
    await tx.leadActivity.create({
      data: { organizationId, leadId, actorId, action: "LEAD_DELETED", description: "Lead soft-deleted", metadata: {} },
    });
  });
}

async function restoreLead({ leadId, organizationId, actorId }) {
  const lead = await repo.findById(leadId);
  if (!lead || lead.organizationId !== organizationId) throw Object.assign(new Error("Lead not found"), { status: 404 });
  if (!lead.deletedAt) return lead;
  await repo.prisma.$transaction(async (tx) => {
    await tx.lead.update({ where: { id: leadId }, data: { deletedAt: null } });
    await tx.leadActivity.create({
      data: { organizationId, leadId, actorId, action: "LEAD_RESTORED", description: "Lead restored", metadata: {} },
    });
  });
  return repo.findById(leadId);
}

async function listLeads({ organizationId, page = 1, limit = 20, search, status, source, industry, ownerId, country, city, createdFrom, createdTo, sortBy = "createdAt", sortOrder = "desc", tags }) {
  const where = { organizationId, deletedAt: null };
  if (status) where.status = status;
  if (source) where.source = source;
  if (industry) where.industry = { contains: industry, mode: "insensitive" };
  if (ownerId) where.ownerId = ownerId;
  if (country) where.country = { contains: country, mode: "insensitive" };
  if (city) where.city = { contains: city, mode: "insensitive" };
  if (createdFrom || createdTo) {
    where.createdAt = {};
    if (createdFrom) where.createdAt.gte = new Date(createdFrom);
    if (createdTo) where.createdAt.lte = new Date(createdTo);
  }
  if (search) {
    where.OR = [
      { firstName: { contains: search, mode: "insensitive" } },
      { lastName: { contains: search, mode: "insensitive" } },
      { fullName: { contains: search, mode: "insensitive" } },
      { companyName: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }
  if (tags) {
    const tagIds = Array.isArray(tags) ? tags : [tags];
    where.tagAssignments = { some: { tagId: { in: tagIds } } };
  }

  const allowedSort = ["createdAt", "updatedAt", "companyName", "status", "firstName"];
  const sortField = allowedSort.includes(sortBy) ? sortBy : "createdAt";
  const order = sortOrder === "asc" ? "asc" : "desc";

  const [items, total] = await Promise.all([
    repo.list(where, { [sortField]: order }, (page - 1) * limit, limit),
    repo.count(where),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function duplicateCheck({ organizationId, email, companyName, city, phone, website }) {
  const domain = normalizeDomain(website);
  const dupes = await repo.findDuplicates(organizationId, { email: normalizeEmail(email), domain, companyName, city, phone: normalizePhone(phone) });
  return dupes.map((d) => {
    const fields = [];
    if (email && d.email && d.email.toLowerCase() === email.toLowerCase()) fields.push("email");
    if (domain && d.domain && d.domain === domain) fields.push("domain");
    if (companyName && d.companyName && d.companyName.toLowerCase() === companyName.toLowerCase() && city && d.city && d.city.toLowerCase() === city.toLowerCase()) fields.push("company+city");
    if (phone && d.phone && normalizePhone(phone) === d.phone) fields.push("phone");
    return { lead: d, matchingFields: fields, confidence: fields.length >= 2 ? "high" : fields.length === 1 ? "medium" : "low" };
  });
}

async function mergePreview({ leadId, organizationId, otherId }) {
  const a = await getLead(leadId, organizationId);
  const b = await getLead(otherId, organizationId);
  if (!a || !b) throw Object.assign(new Error("Lead not found"), { status: 404 });
  if (leadId === otherId) throw Object.assign(new Error("Cannot merge with itself"), { status: 400 });
  // field conflicts
  const fields = ["firstName", "lastName", "companyName", "jobTitle", "email", "phone", "website", "industry", "country", "city"];
  const conflicts = [];
  for (const f of fields) {
    if (a[f] && b[f] && a[f] !== b[f]) conflicts.push({ field: f, a: a[f], b: b[f] });
  }
  return { primary: a, secondary: b, conflicts };
}

async function mergeLeads({ primaryId, secondaryId, organizationId, actorId, fieldChoices }) {
  return repo.prisma.$transaction(async (tx) => {
    const primary = await tx.lead.findUnique({ where: { id: primaryId } });
    const secondary = await tx.lead.findUnique({ where: { id: secondaryId } });
    if (!primary || !secondary || primary.organizationId !== organizationId || secondary.organizationId !== organizationId) {
      throw Object.assign(new Error("Lead not found"), { status: 404 });
    }
    // apply field choices (object: field -> 'primary'|'secondary')
    const updates = {};
    if (fieldChoices) {
      for (const [field, choice] of Object.entries(fieldChoices)) {
        updates[field] = choice === "secondary" ? secondary[field] : primary[field];
      }
    }
    await tx.lead.update({ where: { id: primaryId }, data: updates });
    // move notes/activities/tags
    await tx.leadNote.updateMany({ where: { leadId: secondaryId }, data: { leadId: primaryId } });
    await tx.leadActivity.updateMany({ where: { leadId: secondaryId }, data: { leadId: primaryId } });
    await tx.leadTagAssignment.updateMany({ where: { leadId: secondaryId }, data: { leadId: primaryId } });
    // soft delete secondary
    await tx.lead.update({ where: { id: secondaryId }, data: { deletedAt: new Date() } });
    await tx.leadActivity.create({
      data: { organizationId, leadId: primaryId, actorId, action: "LEAD_MERGED", description: "Leads merged", metadata: { secondaryId } },
    });
    return { success: true, primaryId };
  });
}

// Notes
async function listNotes(leadId, organizationId) {
  const lead = await getLead(leadId, organizationId);
  if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
  return repo.listNotes(leadId);
}

async function createNote({ leadId, organizationId, authorId, content }) {
  const lead = await getLead(leadId, organizationId);
  if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
  const note = await repo.createNote({ organizationId, leadId, authorId, content });
  await repo.createActivity({ organizationId, leadId, actorId: authorId, action: "NOTE_ADDED", description: "Note added", metadata: {} });
  return note;
}

async function updateNote({ noteId, leadId, organizationId, actorId, content }) {
  const note = await repo.findNote(noteId);
  if (!note || note.leadId !== leadId) throw Object.assign(new Error("Note not found"), { status: 404 });
  const lead = await getLead(leadId, organizationId);
  if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
  // author or admin check done in controller
  return repo.updateNote(noteId, { content });
}

async function deleteNote({ noteId, leadId, organizationId }) {
  const note = await repo.findNote(noteId);
  if (!note || note.leadId !== leadId) throw Object.assign(new Error("Note not found"), { status: 404 });
  const lead = await getLead(leadId, organizationId);
  if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
  await repo.deleteNote(noteId);
  await repo.createActivity({ organizationId, leadId, actorId: null, action: "NOTE_DELETED", description: "Note deleted", metadata: {} });
}

// Tags
async function listTags(organizationId) {
  return repo.listTags(organizationId);
}

async function createTag({ organizationId, name, color }) {
  const existing = await repo.findTagByName(organizationId, name);
  if (existing) throw Object.assign(new Error("Tag already exists"), { status: 409 });
  return repo.createTag({ organizationId, name, color: color || null });
}

async function updateTag({ tagId, organizationId, data }) {
  const tag = await repo.findTag(tagId);
  if (!tag || tag.organizationId !== organizationId) throw Object.assign(new Error("Tag not found"), { status: 404 });
  return repo.updateTag(tagId, { name: data.name, color: data.color });
}

async function deleteTag({ tagId, organizationId }) {
  const tag = await repo.findTag(tagId);
  if (!tag || tag.organizationId !== organizationId) throw Object.assign(new Error("Tag not found"), { status: 404 });
  await repo.deleteTag(tagId);
}

async function assignTag({ leadId, tagId, organizationId, actorId }) {
  const lead = await getLead(leadId, organizationId);
  if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
  const tag = await repo.findTag(tagId);
  if (!tag || tag.organizationId !== organizationId) throw Object.assign(new Error("Tag not found"), { status: 404 });
  try {
    await repo.assignTag({ leadId, tagId, organizationId });
  } catch (e) {
    // unique constraint -> already assigned
  }
  await repo.createActivity({ organizationId, leadId, actorId, action: "TAG_ADDED", description: `Tag ${tag.name} added`, metadata: { tagId } });
}

async function unassignTag({ leadId, tagId, organizationId, actorId }) {
  const lead = await getLead(leadId, organizationId);
  if (!lead) throw Object.assign(new Error("Lead not found"), { status: 404 });
  await repo.unassignTag(leadId, tagId);
  await repo.createActivity({ organizationId, leadId, actorId, action: "TAG_REMOVED", description: "Tag removed", metadata: { tagId } });
}

// Import
async function importPreview({ organizationId, rows }) {
  // rows: array of objects mapped
  const valid = [];
  const invalid = [];
  const duplicates = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const errors = [];
    if (!r.companyName) errors.push("companyName required");
    if (r.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email)) errors.push("invalid email");
    if (errors.length) { invalid.push({ row: i + 1, errors }); continue; }
    // duplicate check
    const dupes = await repo.findDuplicates(organizationId, { email: normalizeEmail(r.email), domain: normalizeDomain(r.website), companyName: r.companyName, city: r.city, phone: normalizePhone(r.phone) });
    if (dupes.length > 0) duplicates.push({ row: i + 1, matches: dupes.map((d) => d.id) });
    valid.push(r);
  }
  return { totalRows: rows.length, validRows: valid.length, invalidRows: invalid.length, duplicateRows: duplicates.length, invalid, duplicates };
}

async function importCommit({ organizationId, actorId, rows }) {
  const job = await repo.createImportJob({
    organizationId,
    createdById: actorId,
    originalFilename: "import.csv",
    status: "PROCESSING",
    totalRows: rows.length,
  });
  let successful = 0;
  let failed = 0;
  let duplicate = 0;
  const errors = [];
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    try {
      if (!r.companyName) { failed++; errors.push({ row: i + 1, error: "companyName required" }); continue; }
      const dupes = await repo.findDuplicates(organizationId, { email: normalizeEmail(r.email), domain: normalizeDomain(r.website), companyName: r.companyName, city: r.city, phone: normalizePhone(r.phone) });
      if (dupes.length > 0) { duplicate++; }
      await createLead({ organizationId, actorId, data: { ...r, source: r.source || "IMPORT" } });
      successful++;
    } catch (e) {
      failed++;
      errors.push({ row: i + 1, error: e.message });
    }
  }
  await repo.updateImportJob(job.id, {
    status: "COMPLETED",
    processedRows: rows.length,
    successfulRows: successful,
    failedRows: failed,
    duplicateRows: duplicate,
    errorSummary: errors.length ? errors : null,
    completedAt: new Date(),
  });
  return { jobId: job.id, totalRows: rows.length, successfulRows: successful, failedRows: failed, duplicateRows: duplicate, errors };
}

async function getImportJob(jobId, organizationId) {
  const job = await repo.findImportJob(jobId);
  if (!job || job.organizationId !== organizationId) return null;
  return job;
}

// Export
async function exportLeads({ organizationId, filters = {} }) {
  const { items } = await listLeads({ organizationId, page: 1, limit: 10000, ...filters });
  return items;
}

// Bulk
async function bulkStatus({ organizationId, actorId, leadIds, status }) {
  const results = { success: 0, failed: 0, errors: [] };
  for (const id of leadIds) {
    try {
      const lead = await getLead(id, organizationId);
      if (!lead) { results.failed++; results.errors.push({ id, error: "not found" }); continue; }
      await updateLead({ leadId: id, organizationId, actorId, data: { status } });
      results.success++;
    } catch (e) {
      results.failed++;
      results.errors.push({ id, error: e.message });
    }
  }
  return results;
}

async function bulkAssign({ organizationId, actorId, leadIds, ownerId }) {
  const results = { success: 0, failed: 0, errors: [] };
  for (const id of leadIds) {
    try {
      const lead = await getLead(id, organizationId);
      if (!lead) { results.failed++; results.errors.push({ id, error: "not found" }); continue; }
      await updateLead({ leadId: id, organizationId, actorId, data: { ownerId } });
      results.success++;
    } catch (e) {
      results.failed++;
      results.errors.push({ id, error: e.message });
    }
  }
  return results;
}

async function bulkDelete({ organizationId, actorId, leadIds }) {
  const results = { success: 0, failed: 0, errors: [] };
  for (const id of leadIds) {
    try {
      await deleteLead({ leadId: id, organizationId, actorId });
      results.success++;
    } catch (e) {
      results.failed++;
      results.errors.push({ id, error: e.message });
    }
  }
  return results;
}

async function bulkTags({ organizationId, actorId, leadIds, tagId, action }) {
  const results = { success: 0, failed: 0, errors: [] };
  for (const id of leadIds) {
    try {
      if (action === "add") await assignTag({ leadId: id, tagId, organizationId, actorId });
      else await unassignTag({ leadId: id, tagId, organizationId, actorId });
      results.success++;
    } catch (e) {
      results.failed++;
      results.errors.push({ id, error: e.message });
    }
  }
  return results;
}

module.exports = {
  createLead, createLeadRecord, getLead, updateLead, deleteLead, restoreLead, listLeads, duplicateCheck, mergePreview, mergeLeads,
  listNotes, createNote, updateNote, deleteNote,
  listTags, createTag, updateTag, deleteTag, assignTag, unassignTag,
  importPreview, importCommit, getImportJob, exportLeads,
  bulkStatus, bulkAssign, bulkDelete, bulkTags,
  normalizeEmail, normalizeDomain, normalizePhone,
};
