const prisma = require("../../lib/prisma");

const orgRepository = {
  prisma,
  createOrganization: (data) => prisma.organization.create({ data }),
  findOrganizationById: (id) => prisma.organization.findUnique({ where: { id }, include: { settings: true } }),
  findOrganizationBySlug: (slug) => prisma.organization.findUnique({ where: { slug } }),
  updateOrganization: (id, data) => prisma.organization.update({ where: { id }, data }),
  deleteOrganization: (id) => prisma.organization.delete({ where: { id } }),

  createMembership: (data) => prisma.membership.create({ data }),
  findMembership: (orgId, userId) => prisma.membership.findUnique({ where: { organizationId_userId: { organizationId: orgId, userId } } }),
  findMembershipById: (id) => prisma.membership.findUnique({ where: { id } }),
  listMemberships: (orgId) => prisma.membership.findMany({ where: { organizationId: orgId }, include: { user: true }, orderBy: { joinedAt: "asc" } }),
  updateMembership: (id, data) => prisma.membership.update({ where: { id }, data }),
  deleteMembership: (id) => prisma.membership.delete({ where: { id } }),
  countOwners: (orgId) => prisma.membership.count({ where: { organizationId: orgId, role: "OWNER", status: "ACTIVE" } }),

  createInvitation: (data) => prisma.invitation.create({ data }),
  findInvitationById: (id) => prisma.invitation.findUnique({ where: { id } }),
  findInvitationByTokenHash: (hash) => prisma.invitation.findUnique({ where: { tokenHash: hash } }),
  findPendingInvitation: (orgId, email) => prisma.invitation.findFirst({ where: { organizationId: orgId, email, status: "PENDING" } }),
  listInvitations: (orgId) => prisma.invitation.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" } }),
  updateInvitation: (id, data) => prisma.invitation.update({ where: { id }, data }),
  deleteInvitation: (id) => prisma.invitation.delete({ where: { id } }),

  createSettings: (data) => prisma.organizationSettings.create({ data }),
  updateSettings: (orgId, data) => prisma.organizationSettings.update({ where: { organizationId: orgId }, data }),
  findSettings: (orgId) => prisma.organizationSettings.findUnique({ where: { organizationId: orgId } }),

  createAuditLog: (data) => prisma.auditLog.create({ data }),

  listUserOrganizations: (userId) => prisma.membership.findMany({
    where: { userId, status: "ACTIVE" },
    include: { organization: true },
    orderBy: { joinedAt: "asc" },
  }),
};

module.exports = orgRepository;
module.exports.prisma = prisma;
