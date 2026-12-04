const prisma = require("../../lib/prisma");

const proposalInclude = {
  lead: { select: { id: true, fullName: true, firstName: true, lastName: true, email: true, companyName: true, jobTitle: true, phone: true, website: true } },
  deal: { select: { id: true, name: true, value: true, currency: true, stageId: true, pipelineId: true, probability: true, expectedCloseDate: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  updatedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  approvedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  template: { select: { id: true, name: true, type: true } },
  sections: { orderBy: { position: "asc" } },
  items: { orderBy: { position: "asc" } },
  shareLinks: { orderBy: { createdAt: "desc" }, take: 5 },
  _count: { select: { activities: true, approvals: true } },
};

async function nextProposalNumber(organizationId, tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `PROP-${year}-`;
  const last = await tx.proposal.findFirst({
    where: { organizationId, proposalNumber: { startsWith: prefix } },
    orderBy: { proposalNumber: "desc" },
    select: { proposalNumber: true },
  });
  const seq = last ? Number(String(last.proposalNumber).slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(Number.isFinite(seq) ? seq : 1).padStart(4, "0")}`;
}

function create(data) { return prisma.proposal.create({ data, include: proposalInclude }); }
function update(id, data) { return prisma.proposal.update({ where: { id }, data, include: proposalInclude }); }
function findById(organizationId, id) {
  return prisma.proposal.findFirst({ where: { id, organizationId, deletedAt: null }, include: proposalInclude });
}
function findByIdWithOrg(id) {
  return prisma.proposal.findFirst({ where: { id, deletedAt: null }, include: proposalInclude });
}
function list(organizationId, where = {}, take = 25, cursor) {
  return prisma.proposal.findMany({
    where: { organizationId, deletedAt: null, ...where },
    include: {
      lead: { select: { id: true, fullName: true, companyName: true, email: true } },
      deal: { select: { id: true, name: true, value: true, currency: true } },
      createdBy: { select: { id: true, firstName: true, lastName: true } },
      _count: { select: { items: true, sections: true } },
    },
    orderBy: { createdAt: "desc" },
    take,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });
}
function remove(id) { return prisma.proposal.update({ where: { id }, data: { deletedAt: new Date() } }); }
function createActivity(data) { return prisma.proposalActivity.create({ data }); }
function listActivities(organizationId, proposalId) {
  return prisma.proposalActivity.findMany({
    where: { organizationId, proposalId },
    include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}
function createShareLink(data) { return prisma.proposalShareLink.create({ data }); }
function findActiveShareByHash(tokenHash) {
  return prisma.proposalShareLink.findFirst({
    where: { tokenHash },
    include: { proposal: { include: proposalInclude } },
  });
}
function revokeShareLinks(proposalId, organizationId) {
  return prisma.proposalShareLink.updateMany({
    where: { proposalId, organizationId, status: "ACTIVE" },
    data: { status: "REVOKED", revokedAt: new Date() },
  });
}
function getShareLink(organizationId, proposalId) {
  return prisma.proposalShareLink.findFirst({
    where: { organizationId, proposalId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
}
function markShareViewed(id, currentCount) {
  return prisma.proposalShareLink.update({
    where: { id },
    data: { lastViewedAt: new Date(), viewCount: (currentCount || 0) + 1 },
  });
}
function createApproval(data) { return prisma.proposalApproval.create({ data }); }
function updateApproval(id, data) { return prisma.proposalApproval.update({ where: { id }, data }); }
function findPendingApproval(proposalId) {
  return prisma.proposalApproval.findFirst({ where: { proposalId, status: "PENDING" }, orderBy: { createdAt: "desc" } });
}
function listTemplates(organizationId) {
  return prisma.proposalTemplate.findMany({ where: { organizationId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
}
function createTemplate(data) { return prisma.proposalTemplate.create({ data }); }
function findTemplate(organizationId, id) { return prisma.proposalTemplate.findFirst({ where: { organizationId, id } }); }

module.exports = {
  proposalInclude,
  nextProposalNumber,
  create,
  update,
  findById,
  findByIdWithOrg,
  list,
  remove,
  createActivity,
  listActivities,
  createShareLink,
  findActiveShareByHash,
  revokeShareLinks,
  getShareLink,
  markShareViewed,
  createApproval,
  updateApproval,
  findPendingApproval,
  listTemplates,
  createTemplate,
  findTemplate,
};
