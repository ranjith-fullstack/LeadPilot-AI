/**
 * Repository for platform administration. All queries are platform-wide but
 * return only the fields the super admin console needs; secrets (password
 * hashes, MFA secrets, provider credentials) are never selected.
 */

const prisma = require("../../lib/prisma");

const userSelect = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  status: true,
  isSuperAdmin: true,
  mfaEnabled: true,
  emailVerifiedAt: true,
  lastLoginAt: true,
  createdAt: true,
};

function buildOrganizationWhere({ search, status, planId } = {}) {
  const where = {};
  if (status) where.status = status;
  if (planId) where.subscription = { is: { planId } };
  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { slug: { contains: search, mode: "insensitive" } },
    ];
  }
  return where;
}

const adminRepository = {
  prisma,
  userSelect,

  countOrganizations: (where) => prisma.organization.count({ where }),
  listOrganizations: ({ where, skip, take }) =>
    prisma.organization.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: {
        settings: true,
        subscription: { include: { plan: true } },
        memberships: {
          where: { role: "OWNER", status: "ACTIVE" },
          take: 1,
          include: { user: { select: userSelect } },
        },
        _count: {
          select: {
            memberships: true,
            leads: true,
            campaigns: true,
            deals: true,
            workflows: true,
            invoices: true,
          },
        },
      },
    }),

  findOrganization: (id) =>
    prisma.organization.findUnique({
      where: { id },
      include: {
        settings: true,
        subscription: { include: { plan: { include: { features: true } } } },
        memberships: {
          orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
          include: { user: { select: userSelect } },
        },
        usageCounters: true,
        subscriptionInvoices: { orderBy: { createdAt: "desc" }, take: 25 },
        subscriptionPayments: { orderBy: { createdAt: "desc" }, take: 25 },
        subscriptionEvents: {
          orderBy: { createdAt: "desc" },
          take: 25,
          include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
        },
        _count: {
          select: {
            memberships: true,
            leads: true,
            campaigns: true,
            deals: true,
            workflows: true,
            invoices: true,
          },
        },
      },
    }),

  findOrganizationBasic: (id) =>
    prisma.organization.findUnique({ where: { id }, include: { subscription: true } }),

  updateOrganization: (id, data) =>
    prisma.organization.update({ where: { id }, data }),

  createOrganizationWithOwner: ({ organization, ownerUserId, subscription }) =>
    prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({ data: organization });
      await tx.membership.create({
        data: { organizationId: org.id, userId: ownerUserId, role: "OWNER", status: "ACTIVE" },
      });
      if (subscription) {
        await tx.organizationSubscription.create({
          data: {
            organizationId: org.id,
            planId: subscription.planId,
            status: subscription.status,
            billingInterval: subscription.billingInterval || "MONTHLY",
            currency: subscription.currency || "USD",
            currentPeriodStart: subscription.currentPeriodStart,
            currentPeriodEnd: subscription.currentPeriodEnd,
            trialEndsAt: subscription.trialEndsAt || null,
            provider: "manual",
            metadata: { test: true, assignedByAdmin: true },
          },
        });
      }
      return org;
    }),

  countUsers: (where) => prisma.user.count({ where }),
  listUsers: ({ where, skip, take }) =>
    prisma.user.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: {
        ...userSelect,
        memberships: {
          where: { status: { in: ["ACTIVE", "SUSPENDED"] } },
          include: { organization: { select: { id: true, name: true, slug: true, status: true } } },
        },
        _count: { select: { sessions: true, loginHistory: true } },
      },
    }),

  findUserByEmail: (email) => prisma.user.findUnique({ where: { email }, select: userSelect }),
  findUserById: (id) => prisma.user.findUnique({ where: { id }, select: userSelect }),
  updateUser: (id, data) => prisma.user.update({ where: { id }, data, select: userSelect }),

  findMembership: (id) => prisma.membership.findUnique({ where: { id }, include: { user: { select: userSelect }, organization: true } }),
  updateMembership: (id, data) => prisma.membership.update({ where: { id }, data }),
  countActiveOwners: (organizationId) =>
    prisma.membership.count({ where: { organizationId, role: "OWNER", status: "ACTIVE" } }),

  countSubscriptions: (where) => prisma.organizationSubscription.count({ where }),
  listSubscriptions: ({ where, skip, take }) =>
    prisma.organizationSubscription.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: {
        organization: { select: { id: true, name: true, slug: true, status: true } },
        plan: { include: { features: true } },
      },
    }),

  listAllSubscriptions: (where = {}) =>
    prisma.organizationSubscription.findMany({
      where,
      include: { organization: { select: { id: true, name: true } }, plan: true },
    }),

  countPayments: (where) => prisma.subscriptionPayment.count({ where }),
  countInvoiceStatus: (status) => prisma.subscriptionInvoice.count({ where: { status } }),

  usageTotals: () =>
    prisma.usageCounter.groupBy({
      by: ["metric"],
      _sum: { quantity: true },
    }),

  usageByOrganization: (take = 10) =>
    prisma.usageCounter.groupBy({
      by: ["organizationId"],
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: "desc" } },
      take,
    }),

  listPlatformAudit: ({ where, skip, take }) =>
    prisma.platformAuditLog.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
    }),
  countPlatformAudit: (where) => prisma.platformAuditLog.count({ where }),

  listOrgAudit: ({ organizationId, where, skip, take }) =>
    prisma.auditLog.findMany({
      where: { ...where, organizationId },
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } },
    }),
  countOrgAudit: ({ organizationId, where }) =>
    prisma.auditLog.count({ where: { ...where, organizationId } }),

  listLoginHistory: ({ where, skip, take }) =>
    prisma.loginHistory.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    }),
  countLoginHistory: (where) => prisma.loginHistory.count({ where }),

  searchOrganizations: (query, take = 5) =>
    prisma.organization.findMany({
      where: { OR: [{ name: { contains: query, mode: "insensitive" } }, { slug: { contains: query, mode: "insensitive" } }] },
      take,
      select: { id: true, name: true, slug: true, status: true },
    }),
  searchUsers: (query, take = 5) =>
    prisma.user.findMany({
      where: {
        OR: [
          { email: { contains: query, mode: "insensitive" } },
          { firstName: { contains: query, mode: "insensitive" } },
          { lastName: { contains: query, mode: "insensitive" } },
        ],
      },
      take,
      select: { id: true, firstName: true, lastName: true, email: true, status: true, isSuperAdmin: true },
    }),

  planCount: () => prisma.subscriptionPlan.count(),
  findPlanByCode: (code) => prisma.subscriptionPlan.findUnique({ where: { code }, include: { features: true } }),

  // Brand-new organizations get default settings.
  defaultSettings: (timezone) => ({ create: { defaultTimezone: timezone || "UTC" } }),
};

adminRepository.buildOrganizationWhere = buildOrganizationWhere;

module.exports = adminRepository;
