const crypto = require("crypto");
const repo = require("./organizations.repository");
const { generateToken, hashToken } = require("../../utils/tokenHash");
const { sendEmail } = require("../../services/email.service");

function slugifyName(name) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

async function uniqueSlug(base) {
  let slug = base || "org";
  let i = 0;
  while (await repo.findOrganizationBySlug(slug)) {
    i += 1;
    slug = `${base}-${i}`;
  }
  return slug;
}

async function createOrganization({ userId, name, website, industry, country, timezone }) {
  const base = slugifyName(name);
  const slug = await uniqueSlug(base);
  const org = await repo.prisma.$transaction(async (tx) => {
    const o = await tx.organization.create({
      data: {
        name,
        slug,
        website: website || null,
        industry: industry || null,
        country: country || null,
        timezone: timezone || "UTC",
        settings: { create: { defaultTimezone: timezone || "UTC" } },
      },
    });
    await tx.membership.create({
      data: { organizationId: o.id, userId, role: "OWNER", status: "ACTIVE" },
    });
    await tx.auditLog.create({
      data: { organizationId: o.id, actorUserId: userId, action: "ORGANIZATION_CREATED", resourceType: "Organization", resourceId: o.id, metadata: { name } },
    });
    return o;
  });
  return org;
}

async function listUserOrganizations(userId) {
  const memberships = await repo.listUserOrganizations(userId);
  return memberships.map((m) => ({
    organization: m.organization,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
  }));
}

async function getOrganization(organizationId) {
  return repo.findOrganizationById(organizationId);
}

async function updateOrganization(organizationId, actorUserId, data) {
  const org = await repo.updateOrganization(organizationId, {
    name: data.name,
    website: data.website,
    industry: data.industry,
    country: data.country,
    timezone: data.timezone,
    logoUrl: data.logoUrl,
  });
  await repo.createAuditLog({
    organizationId,
    actorUserId,
    action: "ORGANIZATION_UPDATED",
    resourceType: "Organization",
    resourceId: organizationId,
    metadata: data,
  });
  return org;
}

async function deleteOrganization(organizationId, actorUserId) {
  // Safe deletion policy: only OWNER (enforced by middleware). Cascade removes memberships, invitations, settings, audit logs.
  await repo.prisma.$transaction(async (tx) => {
    await tx.auditLog.create({
      data: { organizationId, actorUserId, action: "ORGANIZATION_DELETED", resourceType: "Organization", resourceId: organizationId, metadata: {} },
    });
    await tx.organization.delete({ where: { id: organizationId } });
  });
}

async function transferOwnership(organizationId, actorUserId, newOwnerMembershipId) {
  return repo.prisma.$transaction(async (tx) => {
    const currentOwnerMembership = await tx.membership.findFirst({
      where: { organizationId, userId: actorUserId, role: "OWNER", status: "ACTIVE" },
    });
    if (!currentOwnerMembership) throw Object.assign(new Error("Not owner"), { status: 403 });

    const newOwner = await tx.membership.findUnique({ where: { id: newOwnerMembershipId } });
    if (!newOwner || newOwner.organizationId !== organizationId || newOwner.status !== "ACTIVE") {
      throw Object.assign(new Error("Invalid target member"), { status: 400 });
    }

    // demote current owner to admin
    await tx.membership.update({ where: { id: currentOwnerMembership.id }, data: { role: "ADMIN" } });
    await tx.membership.update({ where: { id: newOwner.id }, data: { role: "OWNER" } });

    await tx.auditLog.create({
      data: { organizationId, actorUserId, action: "OWNERSHIP_TRANSFERRED", resourceType: "Membership", resourceId: newOwner.id, metadata: { from: actorUserId, to: newOwner.userId } },
    });
    return { success: true };
  });
}

async function getSettings(organizationId) {
  let settings = await repo.findSettings(organizationId);
  if (!settings) {
    settings = await repo.createSettings({ organizationId });
  }
  return settings;
}

async function updateSettings(organizationId, actorUserId, data) {
  const settings = await repo.updateSettings(organizationId, {
    defaultLeadStatus: data.defaultLeadStatus,
    defaultTimezone: data.defaultTimezone,
    dateFormat: data.dateFormat,
  });
  await repo.createAuditLog({
    organizationId,
    actorUserId,
    action: "ORGANIZATION_SETTINGS_UPDATED",
    resourceType: "OrganizationSettings",
    resourceId: settings.id,
    metadata: data,
  });
  return settings;
}

async function changeMemberRole({ organizationId, membershipId, actorUserId, newRole }) {
  return repo.prisma.$transaction(async (tx) => {
    const target = await tx.membership.findUnique({ where: { id: membershipId } });
    if (!target || target.organizationId !== organizationId) throw Object.assign(new Error("Membership not found"), { status: 404 });
    if (target.status !== "ACTIVE") throw Object.assign(new Error("Membership not active"), { status: 400 });

    // prevent demoting only owner
    if (target.role === "OWNER" && newRole !== "OWNER") {
      const owners = await tx.membership.count({ where: { organizationId, role: "OWNER", status: "ACTIVE" } });
      if (owners <= 1) throw Object.assign(new Error("Cannot demote the only owner"), { status: 400 });
    }
    // prevent self-role change without permission handled by middleware; also prevent non-owner promoting to owner via this endpoint
    if (newRole === "OWNER") {
      throw Object.assign(new Error("Use ownership transfer"), { status: 400 });
    }

    const updated = await tx.membership.update({ where: { id: membershipId }, data: { role: newRole } });
    await tx.auditLog.create({
      data: { organizationId, actorUserId, action: "MEMBER_ROLE_CHANGED", resourceType: "Membership", resourceId: membershipId, metadata: { newRole, targetUserId: target.userId } },
    });
    return updated;
  });
}

async function removeMember({ organizationId, membershipId, actorUserId }) {
  return repo.prisma.$transaction(async (tx) => {
    const target = await tx.membership.findUnique({ where: { id: membershipId } });
    if (!target || target.organizationId !== organizationId) throw Object.assign(new Error("Membership not found"), { status: 404 });
    if (target.status !== "ACTIVE") throw Object.assign(new Error("Membership not active"), { status: 400 });

    if (target.role === "OWNER") {
      const owners = await tx.membership.count({ where: { organizationId, role: "OWNER", status: "ACTIVE" } });
      if (owners <= 1) throw Object.assign(new Error("Cannot remove the only owner"), { status: 400 });
    }

    await tx.membership.update({ where: { id: membershipId }, data: { status: "REMOVED" } });
    await tx.auditLog.create({
      data: { organizationId, actorUserId, action: "MEMBER_REMOVED", resourceType: "Membership", resourceId: membershipId, metadata: { targetUserId: target.userId } },
    });
    return { success: true };
  });
}

module.exports = {
  createOrganization,
  listUserOrganizations,
  getOrganization,
  updateOrganization,
  deleteOrganization,
  transferOwnership,
  getSettings,
  updateSettings,
  changeMemberRole,
  removeMember,
  slugifyName,
};
