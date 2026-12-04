const crypto = require("crypto");
const prisma = require("../../lib/prisma");
const repo = require("./proposals.repository");
const { calculateItem, calculateTotals, toNumber } = require("./proposals.money");
const { generateWithAI, generateFallback } = require("./proposals.ai");

function proposalError(message, status = 400, code = null) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

const DEFAULT_SECTIONS = [
  { key: "executive_summary", title: "Executive Summary", position: 0 },
  { key: "requirements", title: "Customer Requirements", position: 1 },
  { key: "solution", title: "Proposed Solution", position: 2 },
  { key: "scope", title: "Project Scope", position: 3 },
  { key: "deliverables", title: "Deliverables", position: 4 },
  { key: "technical_architecture", title: "Technical Architecture Summary", position: 5 },
  { key: "milestones", title: "Development Milestones", position: 6 },
  { key: "timeline", title: "Project Timeline", position: 7 },
  { key: "pricing_explanation", title: "Pricing Explanation", position: 8 },
  { key: "expected_outcomes", title: "Expected Outcomes", position: 9 },
  { key: "assumptions", title: "Assumptions", position: 10 },
  { key: "exclusions", title: "Exclusions", position: 11 },
  { key: "terms", title: "Terms and Conditions", position: 12 },
];

function normalizeItems(items = []) {
  return (items || []).map((item, index) => {
    const calc = calculateItem(item);
    return {
      id: item.id || undefined,
      name: String(item.name || "Item").trim(),
      description: item.description || null,
      quantity: calc.quantity,
      unit: item.unit || "item",
      unitPrice: calc.unitPrice,
      discountPercent: calc.discountPercent,
      taxPercent: calc.taxPercent,
      lineSubtotal: calc.lineSubtotal,
      lineDiscount: calc.lineDiscount,
      lineTax: calc.lineTax,
      lineTotal: calc.lineTotal,
      position: Number.isInteger(item.position) ? item.position : index,
    };
  });
}

function normalizeSections(sections = []) {
  const source = sections && sections.length ? sections : DEFAULT_SECTIONS.map((s) => ({ ...s, content: "", visible: true, isCustom: false }));
  return source.map((section, index) => ({
    id: section.id || undefined,
    key: String(section.key || `section_${index + 1}`).trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_"),
    title: String(section.title || "Section").trim(),
    content: section.content ?? "",
    position: Number.isInteger(section.position) ? section.position : index,
    visible: section.visible !== false,
    isCustom: Boolean(section.isCustom),
    metadata: section.metadata || null,
  }));
}

function totalsFromItems(items) {
  const totals = calculateTotals(items);
  return {
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxTotal: totals.taxTotal,
    grandTotal: totals.grandTotal,
  };
}

function serializeProposal(proposal) {
  if (!proposal) return proposal;
  const moneyFields = ["subtotal", "discountTotal", "taxTotal", "grandTotal"];
  const out = { ...proposal };
  moneyFields.forEach((field) => { out[field] = toNumber(out[field]); });
  out.items = (out.items || []).map((item) => ({
    ...item,
    quantity: toNumber(item.quantity),
    unitPrice: toNumber(item.unitPrice),
    discountPercent: toNumber(item.discountPercent),
    taxPercent: toNumber(item.taxPercent),
    lineSubtotal: toNumber(item.lineSubtotal),
    lineDiscount: toNumber(item.lineDiscount),
    lineTax: toNumber(item.lineTax),
    lineTotal: toNumber(item.lineTotal),
  }));
  return out;
}

async function logActivity({ organizationId, proposalId, actorUserId, type, title, detail, metadata }) {
  return repo.createActivity({ organizationId, proposalId, actorUserId: actorUserId || null, type, title, detail: detail || null, metadata: metadata || null });
}

async function resolveRelated(organizationId, { leadId, dealId }) {
  let lead = null;
  let deal = null;
  if (dealId) {
    deal = await prisma.deal.findFirst({ where: { id: dealId, organizationId }, include: { lead: true, stage: true, pipeline: true } });
    if (!deal) throw proposalError("Deal not found", 404, "DEAL_NOT_FOUND");
  }
  if (leadId) {
    lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId, deletedAt: null } });
    if (!lead) throw proposalError("Lead not found", 404, "LEAD_NOT_FOUND");
  }
  if (!lead && deal?.leadId) {
    lead = await prisma.lead.findFirst({ where: { id: deal.leadId, organizationId, deletedAt: null } });
  }
  return { lead, deal };
}

async function getProposalOrThrow(organizationId, id) {
  const proposal = await repo.findById(organizationId, id);
  if (!proposal) throw proposalError("Proposal not found", 404, "PROPOSAL_NOT_FOUND");
  return proposal;
}

function assertEditable(proposal) {
  if (["ACCEPTED", "REJECTED", "EXPIRED"].includes(proposal.status)) {
    throw proposalError(`Proposal cannot be edited in ${proposal.status} status`, 409, "PROPOSAL_NOT_EDITABLE");
  }
}

async function createProposal({ organizationId, userId, body }) {
  const { lead, deal } = await resolveRelated(organizationId, body);
  const template = body.templateId ? await repo.findTemplate(organizationId, body.templateId) : null;
  const sections = normalizeSections(body.sections || template?.sections || undefined);
  const items = normalizeItems(body.items || []);
  const totals = totalsFromItems(items);
  const proposalNumber = await repo.nextProposalNumber(organizationId);

  const proposal = await prisma.$transaction(async (tx) => {
    const created = await tx.proposal.create({
      data: {
        organizationId,
        proposalNumber,
        title: body.title,
        type: body.type || template?.type || "CUSTOM",
        status: "DRAFT",
        leadId: lead?.id || body.leadId || null,
        dealId: deal?.id || body.dealId || null,
        templateId: template?.id || null,
        customerName: body.customerName || lead?.fullName || [lead?.firstName, lead?.lastName].filter(Boolean).join(" ") || null,
        customerEmail: body.customerEmail || lead?.email || null,
        customerCompany: body.customerCompany || lead?.companyName || deal?.name || null,
        customerAddress: body.customerAddress || lead?.address || null,
        customerPhone: body.customerPhone || lead?.phone || null,
        projectDescription: body.projectDescription || null,
        requirements: body.requirements || null,
        scopeOfWork: body.scopeOfWork || null,
        deliverables: body.deliverables || null,
        technologies: body.technologies || null,
        timeline: body.timeline || null,
        paymentTerms: body.paymentTerms || template?.defaultPaymentTerms || null,
        termsAndConditions: body.termsAndConditions || template?.defaultTerms || null,
        notes: body.notes || null,
        assumptions: body.assumptions || null,
        exclusions: body.exclusions || null,
        currency: (body.currency || deal?.currency || template?.defaultCurrency || "USD").toUpperCase(),
        issueDate: body.issueDate ? new Date(body.issueDate) : new Date(),
        validUntil: body.validUntil ? new Date(body.validUntil) : null,
        createdById: userId,
        updatedById: userId,
        ...totals,
        sections: { create: sections.map(({ id, ...s }) => ({ ...s, organizationId })) },
        items: { create: items.map(({ id, ...i }) => ({ ...i, organizationId })) },
      },
      include: repo.proposalInclude,
    });
    await tx.proposalActivity.create({
      data: { organizationId, proposalId: created.id, actorUserId: userId, type: "CREATED", title: "Proposal created", detail: created.title },
    });
    return created;
  });

  return serializeProposal(proposal);
}

async function listProposals({ organizationId, query }) {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.type) where.type = query.type;
  if (query.leadId) where.leadId = query.leadId;
  if (query.dealId) where.dealId = query.dealId;
  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { proposalNumber: { contains: query.q, mode: "insensitive" } },
      { customerCompany: { contains: query.q, mode: "insensitive" } },
      { customerName: { contains: query.q, mode: "insensitive" } },
    ];
  }
  const items = await repo.list(organizationId, where, query.limit || 25, query.cursor || undefined);
  return items.map(serializeProposal);
}

async function getProposal({ organizationId, id }) {
  const proposal = await getProposalOrThrow(organizationId, id);
  return serializeProposal(proposal);
}

async function updateProposal({ organizationId, userId, id, body }) {
  const existing = await getProposalOrThrow(organizationId, id);
  assertEditable(existing);
  const { lead, deal } = await resolveRelated(organizationId, { leadId: body.leadId !== undefined ? body.leadId : existing.leadId, dealId: body.dealId !== undefined ? body.dealId : existing.dealId });

  const data = { updatedById: userId };
  const scalarFields = ["title","type","customerName","customerEmail","customerCompany","customerAddress","customerPhone","projectDescription","requirements","scopeOfWork","deliverables","technologies","timeline","paymentTerms","termsAndConditions","notes","assumptions","exclusions","currency"];
  for (const field of scalarFields) if (body[field] !== undefined) data[field] = field === "currency" ? String(body[field]).toUpperCase() : body[field];
  if (body.leadId !== undefined) data.leadId = lead?.id || null;
  if (body.dealId !== undefined) data.dealId = deal?.id || null;
  if (body.templateId !== undefined) data.templateId = body.templateId || null;
  if (body.issueDate !== undefined) data.issueDate = body.issueDate ? new Date(body.issueDate) : null;
  if (body.validUntil !== undefined) data.validUntil = body.validUntil ? new Date(body.validUntil) : null;

  if (body.status !== undefined) {
    const allowed = ["DRAFT", "INTERNAL_REVIEW"]; // other transitions via actions
    if (!allowed.includes(body.status)) throw proposalError("Use approval/share endpoints for this status transition", 400, "INVALID_STATUS_TRANSITION");
    data.status = body.status;
  }

  const result = await prisma.$transaction(async (tx) => {
    if (Array.isArray(body.items)) {
      await tx.proposalItem.deleteMany({ where: { proposalId: id, organizationId } });
      const items = normalizeItems(body.items);
      if (items.length) await tx.proposalItem.createMany({ data: items.map(({ id: _id, ...item }) => ({ ...item, organizationId, proposalId: id })) });
      Object.assign(data, totalsFromItems(items));
    }
    if (Array.isArray(body.sections)) {
      await tx.proposalSection.deleteMany({ where: { proposalId: id, organizationId } });
      const sections = normalizeSections(body.sections);
      if (sections.length) await tx.proposalSection.createMany({ data: sections.map(({ id: _id, ...section }) => ({ ...section, organizationId, proposalId: id })) });
    }
    const updated = await tx.proposal.update({ where: { id }, data, include: repo.proposalInclude });
    await tx.proposalActivity.create({ data: { organizationId, proposalId: id, actorUserId: userId, type: "UPDATED", title: "Proposal updated", detail: updated.title } });
    return updated;
  });

  return serializeProposal(result);
}

async function deleteProposal({ organizationId, userId, id }) {
  const existing = await getProposalOrThrow(organizationId, id);
  await prisma.$transaction(async (tx) => {
    await tx.proposal.update({ where: { id }, data: { deletedAt: new Date(), updatedById: userId } });
    await tx.proposalActivity.create({ data: { organizationId, proposalId: id, actorUserId: userId, type: "DELETED", title: "Proposal deleted", detail: existing.title } });
  });
  return { id, deleted: true };
}

async function generateAI({ organizationId, userId, id, prompt }) {
  const existing = await getProposalOrThrow(organizationId, id);
  assertEditable(existing);
  const [lead, deal, org] = await Promise.all([
    existing.leadId ? prisma.lead.findFirst({ where: { id: existing.leadId, organizationId, deletedAt: null } }) : null,
    existing.dealId ? prisma.deal.findFirst({ where: { id: existing.dealId, organizationId }, include: { stage: true, pipeline: true } }) : null,
    prisma.organization.findUnique({ where: { id: organizationId } }),
  ]);

  const generated = await generateWithAI({ proposal: existing, lead, deal, org, prompt });
  const c = generated.content;
  const byKey = new Map((existing.sections || []).map((s) => [s.key, s]));
  const upserts = [
    ["executive_summary", "Executive Summary", c.executiveSummary],
    ["requirements", "Customer Requirements", (c.requirements || []).map((v) => `- ${v}`).join("\n")],
    ["solution", "Proposed Solution", c.solution],
    ["scope", "Project Scope", (c.scope || []).map((v) => `- ${v}`).join("\n")],
    ["deliverables", "Deliverables", (c.deliverables || []).map((v) => `- ${v}`).join("\n")],
    ["technical_architecture", "Technical Architecture Summary", c.technicalArchitecture],
    ["milestones", "Development Milestones", (c.milestones || []).map((m) => `- ${m.name}${m.target ? ` (${m.target})` : ""}${m.description ? `: ${m.description}` : ""}`).join("\n")],
    ["timeline", "Project Timeline", (c.timeline || []).map((t) => `- ${t.phase}${t.duration ? ` (${t.duration})` : ""}${t.details ? `: ${t.details}` : ""}`).join("\n")],
    ["pricing_explanation", "Pricing Explanation", c.pricingExplanation],
    ["expected_outcomes", "Expected Outcomes", (c.expectedOutcomes || []).map((v) => `- ${v}`).join("\n")],
    ["assumptions", "Assumptions", (c.assumptions || []).map((v) => `- ${v}`).join("\n")],
    ["exclusions", "Exclusions", (c.exclusions || []).map((v) => `- ${v}`).join("\n")],
    ["terms", "Terms and Conditions", (c.termsAndConditions || []).map((v) => `- ${v}`).join("\n")],
  ];

  const result = await prisma.$transaction(async (tx) => {
    for (let i = 0; i < upserts.length; i++) {
      const [key, title, content] = upserts[i];
      const existingSection = byKey.get(key);
      if (existingSection) {
        await tx.proposalSection.update({ where: { id: existingSection.id }, data: { title, content: content || "", position: i, visible: true } });
      } else {
        await tx.proposalSection.create({ data: { organizationId, proposalId: id, key, title, content: content || "", position: i, visible: true, isCustom: false } });
      }
    }
    const updated = await tx.proposal.update({
      where: { id },
      data: {
        updatedById: userId,
        aiGeneratedAt: new Date(),
        aiProvider: generated.provider,
        aiModel: generated.model || null,
        assumptions: (c.assumptions || []).join("\n"),
        exclusions: (c.exclusions || []).join("\n"),
        termsAndConditions: (c.termsAndConditions || []).join("\n") || existing.termsAndConditions,
        metadata: { ...(existing.metadata || {}), aiMissingDetails: c.missingDetails || [], aiWarning: generated.warning || null },
      },
      include: repo.proposalInclude,
    });
    await tx.proposalActivity.create({ data: { organizationId, proposalId: id, actorUserId: userId, type: "AI_GENERATED", title: "AI draft generated", detail: generated.warning || "Proposal content generated", metadata: { provider: generated.provider, missingDetails: c.missingDetails || [] } } });
    return updated;
  });

  return { proposal: serializeProposal(result), aiAvailable: generated.aiAvailable, provider: generated.provider, model: generated.model, warning: generated.warning, missingDetails: c.missingDetails || [] };
}

async function approveProposal({ organizationId, userId, id, comment }) {
  const proposal = await getProposalOrThrow(organizationId, id);
  if (!["DRAFT", "INTERNAL_REVIEW", "APPROVED"].includes(proposal.status)) {
    throw proposalError(`Proposal cannot be approved from ${proposal.status}`, 409, "INVALID_STATUS_TRANSITION");
  }
  const result = await prisma.$transaction(async (tx) => {
    await tx.proposalApproval.create({
      data: { organizationId, proposalId: id, requestedById: proposal.createdById || userId, decidedById: userId, status: "APPROVED", comment: comment || null, decidedAt: new Date() },
    });
    const updated = await tx.proposal.update({
      where: { id },
      data: { status: "APPROVED", approvedAt: new Date(), approvedById: userId, updatedById: userId },
      include: repo.proposalInclude,
    });
    await tx.proposalActivity.create({ data: { organizationId, proposalId: id, actorUserId: userId, type: "APPROVED", title: "Proposal approved", detail: comment || "Approved for sending" } });
    return updated;
  });
  return serializeProposal(result);
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function shareProposal({ organizationId, userId, id, expiresInDays = 14 }) {
  const proposal = await getProposalOrThrow(organizationId, id);
  if (!["APPROVED", "SENT", "VIEWED", "ACCEPTED"].includes(proposal.status)) {
    throw proposalError("Proposal must be approved before sending/sharing", 409, "APPROVAL_REQUIRED");
  }
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  const result = await prisma.$transaction(async (tx) => {
    await tx.proposalShareLink.updateMany({ where: { proposalId: id, organizationId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date() } });
    const link = await tx.proposalShareLink.create({
      data: { organizationId, proposalId: id, createdById: userId, tokenHash, status: "ACTIVE", expiresAt },
    });
    const nextStatus = proposal.status === "APPROVED" ? "SENT" : proposal.status;
    const updated = await tx.proposal.update({
      where: { id },
      data: { status: nextStatus, sentAt: proposal.sentAt || new Date(), updatedById: userId },
      include: repo.proposalInclude,
    });
    await tx.proposalActivity.create({ data: { organizationId, proposalId: id, actorUserId: userId, type: "SHARED", title: "Share link created", detail: `Expires ${expiresAt.toISOString()}`, metadata: { shareLinkId: link.id, expiresAt } } });
    return { updated, link };
  });

  return { proposal: serializeProposal(result.updated), share: { id: result.link.id, token, expiresAt: result.link.expiresAt, status: result.link.status } };
}

async function revokeShare({ organizationId, userId, id }) {
  await getProposalOrThrow(organizationId, id);
  const result = await prisma.$transaction(async (tx) => {
    const revoked = await tx.proposalShareLink.updateMany({ where: { proposalId: id, organizationId, status: "ACTIVE" }, data: { status: "REVOKED", revokedAt: new Date() } });
    await tx.proposalActivity.create({ data: { organizationId, proposalId: id, actorUserId: userId, type: "LINK_REVOKED", title: "Share link revoked", detail: `${revoked.count} active link(s) revoked` } });
    return revoked;
  });
  return { revoked: result.count };
}

async function getActivities({ organizationId, id }) {
  await getProposalOrThrow(organizationId, id);
  return repo.listActivities(organizationId, id);
}

async function listTemplates({ organizationId }) {
  return repo.listTemplates(organizationId);
}

async function createTemplate({ organizationId, userId, body }) {
  return repo.createTemplate({
    organizationId,
    name: body.name,
    type: body.type || "CUSTOM",
    description: body.description || null,
    sections: body.sections || DEFAULT_SECTIONS,
    defaultTerms: body.defaultTerms || null,
    defaultPaymentTerms: body.defaultPaymentTerms || null,
    defaultCurrency: (body.defaultCurrency || "USD").toUpperCase(),
    createdById: userId,
  });
}

async function getPublicProposal({ token }) {
  const tokenHash = hashToken(String(token || ""));
  const link = await repo.findActiveShareByHash(tokenHash);
  if (!link) throw proposalError("Share link not found", 404, "SHARE_LINK_NOT_FOUND");
  if (link.status === "REVOKED" || link.revokedAt) throw proposalError("Share link revoked", 410, "SHARE_LINK_REVOKED");
  if (new Date(link.expiresAt).getTime() < Date.now()) {
    await prisma.proposalShareLink.update({ where: { id: link.id }, data: { status: "EXPIRED" } }).catch(() => {});
    throw proposalError("Share link expired", 410, "SHARE_LINK_EXPIRED");
  }
  const proposal = link.proposal;
  if (!proposal || proposal.deletedAt) throw proposalError("Proposal not found", 404, "PROPOSAL_NOT_FOUND");
  await prisma.$transaction(async (tx) => {
    await tx.proposalShareLink.update({ where: { id: link.id }, data: { lastViewedAt: new Date(), viewCount: { increment: 1 } } });
    if (proposal.status === "SENT") {
      await tx.proposal.update({ where: { id: proposal.id }, data: { status: "VIEWED", viewedAt: new Date() } });
      await tx.proposalActivity.create({ data: { organizationId: proposal.organizationId, proposalId: proposal.id, type: "VIEWED", title: "Proposal viewed", detail: "Customer viewed the shared proposal" } });
    } else if (!proposal.viewedAt) {
      await tx.proposal.update({ where: { id: proposal.id }, data: { viewedAt: new Date() } });
    }
  });
  const fresh = await repo.findById(proposal.organizationId, proposal.id);
  const org = await prisma.organization.findUnique({ where: { id: proposal.organizationId }, select: { name: true, logoUrl: true, website: true, industry: true, country: true } });
  return { proposal: serializeProposal(fresh), organization: org, share: { expiresAt: link.expiresAt } };
}

async function exportPdf({ organizationId, userId, id }) {
  const proposal = await getProposalOrThrow(organizationId, id);
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  const { renderProposalPdf } = require("./pdf/proposals.pdf");
  const pdf = await renderProposalPdf({ proposal: serializeProposal(proposal), organization: org });
  await logActivity({ organizationId, proposalId: id, actorUserId: userId, type: "EXPORTED_PDF", title: "PDF exported" });
  return pdf;
}

module.exports = {
  createProposal,
  listProposals,
  getProposal,
  updateProposal,
  deleteProposal,
  generateAI,
  approveProposal,
  shareProposal,
  revokeShare,
  getActivities,
  listTemplates,
  createTemplate,
  getPublicProposal,
  exportPdf,
  serializeProposal,
};
