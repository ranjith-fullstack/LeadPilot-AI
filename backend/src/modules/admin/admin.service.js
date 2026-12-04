/**
 * Platform administration service.
 *
 * Aggregates accurate platform data for the super-admin console and performs
 * organization/user/subscription administration. Every mutation writes a
 * PlatformAuditLog (and, where relevant, a tenant audit event).
 */

const repo = require("./admin.repository");
const billing = require("../billing/billing.service");
const health = require("../../services/health.service");
const audit = require("../../services/audit.service");
const { slugifyName } = require("../organizations/organizations.service");

function adminError(message, status = 400, code = "ADMIN_ERROR") {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function toNumber(value) {
  if (value === null || value === undefined) return 0;
  return Number(value);
}

function pagination({ page = 1, pageSize = 20 } = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeSize = Math.min(100, Math.max(1, Number(pageSize) || 20));
  return { page: safePage, pageSize: safeSize, skip: (safePage - 1) * safeSize, take: safeSize };
}

function meta(total, page, pageSize) {
  return { total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
}

function isTestSubscription(subscription) {
  if (!subscription) return false;
  if (subscription.provider && subscription.provider !== "manual") return false;
  return subscription.provider === "manual" || subscription.metadata?.test === true;
}

function monthlyValue(subscription) {
  const plan = subscription.plan;
  if (!plan) return 0;
  const price = subscription.billingInterval === "ANNUAL"
    ? toNumber(plan.annualPrice) / 12
    : toNumber(plan.monthlyPrice);
  return price;
}

function serializePlanSummary(plan) {
  if (!plan) return null;
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    monthlyPrice: toNumber(plan.monthlyPrice),
    annualPrice: toNumber(plan.annualPrice),
    currency: plan.currency,
    trialDays: plan.trialDays,
    isActive: plan.isActive,
    isPublic: plan.isPublic,
  };
}

function serializeSubscription(subscription) {
  if (!subscription) return null;
  const test = isTestSubscription(subscription);
  return {
    id: subscription.id,
    status: subscription.status,
    billingInterval: subscription.billingInterval,
    currency: subscription.currency,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    cancelledAt: subscription.cancelledAt,
    suspendedAt: subscription.suspendedAt,
    pastDueAt: subscription.pastDueAt,
    provider: subscription.provider,
    test,
    plan: serializePlanSummary(subscription.plan),
    organization: subscription.organization
      ? { id: subscription.organization.id, name: subscription.organization.name, slug: subscription.organization.slug, status: subscription.organization.status }
      : undefined,
    metadata: subscription.metadata || null,
  };
}

function serializeOrganizationRow(org) {
  const ownerMembership = org.memberships?.find((m) => m.role === "OWNER" && m.status === "ACTIVE") || org.memberships?.[0];
  return {
    id: org.id,
    name: org.name,
    slug: org.slug,
    status: org.status,
    website: org.website,
    industry: org.industry,
    country: org.country,
    timezone: org.timezone,
    createdAt: org.createdAt,
    suspendedAt: org.suspendedAt,
    suspendedReason: org.suspendedReason,
    owner: ownerMembership?.user
      ? {
          id: ownerMembership.user.id,
          firstName: ownerMembership.user.firstName,
          lastName: ownerMembership.user.lastName,
          email: ownerMembership.user.email,
        }
      : null,
    plan: serializePlanSummary(org.subscription?.plan),
    subscription: org.subscription
      ? {
          status: org.subscription.status,
          billingInterval: org.subscription.billingInterval,
          currentPeriodEnd: org.subscription.currentPeriodEnd,
          trialEndsAt: org.subscription.trialEndsAt,
          test: isTestSubscription(org.subscription),
        }
      : null,
    counts: {
      members: org._count?.memberships ?? 0,
      leads: org._count?.leads ?? 0,
      campaigns: org._count?.campaigns ?? 0,
      deals: org._count?.deals ?? 0,
      workflows: org._count?.workflows ?? 0,
      invoices: org._count?.invoices ?? 0,
    },
  };
}

function serializeUser(user) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    status: user.status,
    isSuperAdmin: user.isSuperAdmin,
    mfaEnabled: user.mfaEnabled,
    emailVerified: !!user.emailVerifiedAt,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    memberships: (user.memberships || []).map((m) => ({
      id: m.id,
      role: m.role,
      status: m.status,
      organization: m.organization,
    })),
    sessionCount: user._count?.sessions ?? undefined,
    loginCount: user._count?.loginHistory ?? undefined,
  };
}

async function getDashboard() {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [
    totalOrganizations,
    activeOrganizations,
    suspendedOrganizations,
    totalUsers,
    activeSubscriptions,
    trialSubscriptions,
    pastDueSubscriptions,
    failedPayments,
    totalLeads,
    totalCampaigns,
    totalWorkflowExecutions,
    platformErrors,
    activeSubs,
    recentEvents,
    recentAudit,
  ] = await Promise.all([
    repo.countOrganizations({}),
    repo.countOrganizations({ status: "ACTIVE" }),
    repo.countOrganizations({ status: "SUSPENDED" }),
    repo.countUsers({}),
    repo.countSubscriptions({ status: "ACTIVE" }),
    repo.countSubscriptions({ status: "TRIAL" }),
    repo.countSubscriptions({ status: "PAST_DUE" }),
    repo.countPayments({ status: "FAILED" }),
    repo.prisma.lead.count(),
    repo.prisma.campaign.count(),
    repo.prisma.workflowExecution.count(),
    repo.prisma.platformHealthEvent.count({ where: { status: { in: ["ERROR", "CRITICAL", "DOWN"] }, createdAt: { gte: since } } }),
    repo.listAllSubscriptions({ status: "ACTIVE" }),
    repo.prisma.platformHealthEvent.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, component: true, status: true, message: true, createdAt: true },
    }),
    repo.listPlatformAudit({ where: {}, skip: 0, take: 8 }),
  ]);

  let commercialMrr = 0;
  let testMrr = 0;
  let testSubscriptionCount = 0;
  for (const subscription of activeSubs) {
    const value = monthlyValue(subscription);
    if (isTestSubscription(subscription)) {
      testMrr += value;
      testSubscriptionCount += 1;
    } else {
      commercialMrr += value;
    }
  }

  const mrr = Math.round(commercialMrr * 100) / 100;
  const arr = Math.round(mrr * 12 * 100) / 100;
  const estimatedMrr = Math.round((commercialMrr + testMrr) * 100) / 100;
  const estimatedArr = Math.round(estimatedMrr * 12 * 100) / 100;

  return {
    organizations: {
      total: totalOrganizations,
      active: activeOrganizations,
      suspended: suspendedOrganizations,
    },
    users: { total: totalUsers },
    subscriptions: {
      active: activeSubscriptions,
      trial: trialSubscriptions,
      pastDue: pastDueSubscriptions,
      test: testSubscriptionCount,
      failedPayments,
    },
    revenue: {
      currency: "USD",
      mrr,
      arr,
      estimatedMrr,
      estimatedArr,
      note: "MRR/ARR exclude test (manual-provider) subscriptions. Estimated figures include test subscriptions and are labeled as estimates.",
    },
    usage: {
      leads: totalLeads,
      campaigns: totalCampaigns,
      workflowExecutions: totalWorkflowExecutions,
    },
    platformErrors,
    recentEvents,
    recentAudit: recentAudit.map((log) => ({
      id: log.id,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      createdAt: log.createdAt,
      actor: log.actor,
    })),
    generatedAt: new Date().toISOString(),
  };
}

async function listOrganizations(query = {}) {
  const { page, pageSize, skip, take } = pagination(query);
  const builtWhere = repo.buildOrganizationWhere({
    search: query.search ? String(query.search).trim() : undefined,
    status: query.status || undefined,
    planId: query.planId || undefined,
  });
  const [total, rows] = await Promise.all([
    repo.countOrganizations(builtWhere),
    repo.listOrganizations({ where: builtWhere, skip, take }),
  ]);
  return { organizations: rows.map(serializeOrganizationRow), meta: meta(total, page, pageSize) };
}

async function getOrganizationDetail(id) {
  const org = await repo.findOrganization(id);
  if (!org) throw adminError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  let usage = null;
  if (org.subscription) {
    try {
      usage = await billing.getUsage({ organizationId: id });
    } catch {
      usage = null;
    }
  }
  const owners = org.memberships.filter((m) => m.role === "OWNER" && m.status === "ACTIVE");
  return {
    organization: serializeOrganizationRow(org),
    settings: org.settings,
    owner: owners[0]?.user ? serializeUser({ ...owners[0].user, memberships: [] }) : null,
    members: org.memberships.map((m) => ({
      id: m.id,
      role: m.role,
      status: m.status,
      joinedAt: m.joinedAt,
      deactivatedAt: m.deactivatedAt,
      deactivationReason: m.deactivationReason,
      user: serializeUser({ ...m.user, memberships: [] }),
    })),
    subscription: serializeSubscription(org.subscription),
    usage: usage
      ? {
          periodStart: usage.periodStart,
          periodEnd: usage.periodEnd,
          metrics: usage.metrics,
          history: usage.history.slice(0, 50),
        }
      : null,
    invoices: org.subscriptionInvoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      status: inv.status,
      total: toNumber(inv.total),
      amountPaid: toNumber(inv.amountPaid),
      currency: inv.currency,
      periodStart: inv.periodStart,
      periodEnd: inv.periodEnd,
      issuedAt: inv.issuedAt,
      paidAt: inv.paidAt,
    })),
    payments: org.subscriptionPayments.map((payment) => ({
      id: payment.id,
      status: payment.status,
      amount: toNumber(payment.amount),
      currency: payment.currency,
      provider: payment.provider,
      method: payment.method,
      paymentDate: payment.paymentDate,
      failureReason: payment.failureReason,
      createdAt: payment.createdAt,
    })),
    events: org.subscriptionEvents.map((event) => ({
      id: event.id,
      type: event.type,
      description: event.description,
      createdAt: event.createdAt,
      actor: event.actor,
    })),
    counts: {
      members: org._count.memberships,
      leads: org._count.leads,
      campaigns: org._count.campaigns,
      deals: org._count.deals,
      workflows: org._count.workflows,
      invoices: org._count.invoices,
    },
  };
}

async function uniqueSlug(base) {
  let slug = base || "organization";
  let i = 0;
  while (await repo.prisma.organization.findUnique({ where: { slug } })) {
    i += 1;
    slug = `${base}-${i}`;
  }
  return slug;
}

async function createOrganization(input = {}, actorUserId) {
  let owner = null;
  if (input.ownerUserId) owner = await repo.findUserById(input.ownerUserId);
  else if (input.ownerEmail) owner = await repo.findUserByEmail(String(input.ownerEmail).trim().toLowerCase());
  if (!owner) throw adminError("Owner user not found. Create the user or invite them first.", 400, "OWNER_NOT_FOUND");

  const slug = await uniqueSlug(slugifyName(input.name));
  const organization = {
    name: String(input.name).trim(),
    slug,
    website: input.website || null,
    industry: input.industry || null,
    country: input.country || null,
    timezone: input.timezone || "UTC",
    settings: repo.defaultSettings(input.timezone),
  };

  let subscription = null;
  if (input.planCode) {
    const plan = await repo.findPlanByCode(String(input.planCode).toUpperCase());
    if (!plan) throw adminError("Plan not found", 404, "PLAN_NOT_FOUND");
    const now = new Date();
    const periodEnd = new Date(now);
    const interval = input.billingInterval === "ANNUAL" ? "ANNUAL" : "MONTHLY";
    if (interval === "ANNUAL") periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
    else periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
    const trialEndsAt = plan.trialDays > 0 ? new Date(now.getTime() + plan.trialDays * 86400000) : null;
    subscription = {
      planId: plan.id,
      status: trialEndsAt ? "TRIAL" : "ACTIVE",
      billingInterval: interval,
      currency: plan.currency,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt,
    };
  }

  const org = await repo.createOrganizationWithOwner({
    organization,
    ownerUserId: owner.id,
    subscription,
  });

  await audit.platformAudit({
    actorUserId,
    action: "ORGANIZATION_CREATED",
    resourceType: "Organization",
    resourceId: org.id,
    organizationId: org.id,
    metadata: { name: org.name, ownerUserId: owner.id, planCode: input.planCode || null },
  });
  await audit.orgAudit({
    organizationId: org.id,
    actorUserId,
    action: "ORGANIZATION_CREATED_BY_PLATFORM_ADMIN",
    resourceType: "Organization",
    resourceId: org.id,
    metadata: { name: org.name },
  });

  return getOrganizationDetail(org.id);
}

async function updateOrganization(id, input = {}, actorUserId) {
  const existing = await repo.findOrganizationBasic(id);
  if (!existing) throw adminError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  const data = {};
  for (const field of ["name", "website", "industry", "country", "timezone", "logoUrl"]) {
    if (input[field] !== undefined) data[field] = input[field] === "" ? null : input[field];
  }
  if (data.name !== undefined) data.name = String(data.name).trim();
  const updated = await repo.updateOrganization(id, data);
  await audit.platformAudit({
    actorUserId,
    action: "ORGANIZATION_UPDATED",
    resourceType: "Organization",
    resourceId: id,
    organizationId: id,
    metadata: { changes: Object.keys(data) },
  });
  await audit.orgAudit({
    organizationId: id,
    actorUserId,
    action: "ORGANIZATION_UPDATED_BY_PLATFORM_ADMIN",
    resourceType: "Organization",
    resourceId: id,
    metadata: { changes: Object.keys(data) },
  });
  return updated;
}

async function suspendOrganization(id, { reason } = {}, actorUserId) {
  const org = await repo.findOrganizationBasic(id);
  if (!org) throw adminError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  if (org.status === "SUSPENDED") return { alreadySuspended: true };
  const subscription = org.subscription;
  await repo.prisma.$transaction(async (tx) => {
    await tx.organization.update({
      where: { id },
      data: { status: "SUSPENDED", suspendedAt: new Date(), suspendedReason: reason || null },
    });
    if (subscription && !["CANCELLED", "EXPIRED", "SUSPENDED"].includes(subscription.status)) {
      await tx.organizationSubscription.update({
        where: { id: subscription.id },
        data: {
          status: "SUSPENDED",
          suspendedAt: new Date(),
          metadata: { ...(subscription.metadata || {}), previousSubscriptionStatus: subscription.status },
        },
      });
    }
  });
  await audit.platformAudit({
    actorUserId,
    action: "ORGANIZATION_SUSPENDED",
    resourceType: "Organization",
    resourceId: id,
    organizationId: id,
    metadata: { reason: reason || null },
  });
  await audit.orgAudit({
    organizationId: id,
    actorUserId,
    action: "ORGANIZATION_SUSPENDED",
    resourceType: "Organization",
    resourceId: id,
    metadata: { reason: reason || null },
  });
  return { suspended: true };
}

async function reactivateOrganization(id, actorUserId) {
  const org = await repo.findOrganizationBasic(id);
  if (!org) throw adminError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  if (org.status === "ACTIVE") return { alreadyActive: true };
  const subscription = org.subscription;
  await repo.prisma.$transaction(async (tx) => {
    await tx.organization.update({
      where: { id },
      data: { status: "ACTIVE", suspendedAt: null, suspendedReason: null },
    });
    if (subscription) {
      const metadata = { ...(subscription.metadata || {}) };
      const previous = metadata.previousSubscriptionStatus;
      delete metadata.previousSubscriptionStatus;
      await tx.organizationSubscription.update({
        where: { id: subscription.id },
        data: {
          status: previous && !["SUSPENDED", "CANCELLED", "EXPIRED"].includes(previous) ? previous : "ACTIVE",
          suspendedAt: null,
          metadata,
        },
      });
    }
  });
  await audit.platformAudit({
    actorUserId,
    action: "ORGANIZATION_REACTIVATED",
    resourceType: "Organization",
    resourceId: id,
    organizationId: id,
    metadata: {},
  });
  await audit.orgAudit({
    organizationId: id,
    actorUserId,
    action: "ORGANIZATION_REACTIVATED",
    resourceType: "Organization",
    resourceId: id,
    metadata: {},
  });
  return { active: true };
}

async function listUsers(query = {}) {
  const { page, pageSize, skip, take } = pagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  const membershipFilter = {};
  if (query.role) membershipFilter.role = query.role;
  if (query.organizationId) membershipFilter.organizationId = query.organizationId;
  if (Object.keys(membershipFilter).length > 0) {
    where.memberships = { some: { ...membershipFilter, status: "ACTIVE" } };
  }
  if (query.search) {
    where.OR = [
      { email: { contains: String(query.search), mode: "insensitive" } },
      { firstName: { contains: String(query.search), mode: "insensitive" } },
      { lastName: { contains: String(query.search), mode: "insensitive" } },
    ];
  }
  const [total, rows] = await Promise.all([
    repo.countUsers(where),
    repo.listUsers({ where, skip, take }),
  ]);
  return { users: rows.map(serializeUser), meta: meta(total, page, pageSize) };
}

async function listSubscriptions(query = {}) {
  const { page, pageSize, skip, take } = pagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.planId) where.planId = query.planId;
  if (query.search) where.organization = { name: { contains: String(query.search), mode: "insensitive" } };
  const [total, rows] = await Promise.all([
    repo.countSubscriptions(where),
    repo.listSubscriptions({ where, skip, take }),
  ]);
  return { subscriptions: rows.map(serializeSubscription), meta: meta(total, page, pageSize) };
}

async function listPlans() {
  const plans = await billing.listAllPlans();
  return { plans };
}

async function createPlan(body, actorUserId) {
  const plan = await billing.createPlan({ actorUserId, body });
  await audit.platformAudit({
    actorUserId,
    action: "PLAN_CREATED",
    resourceType: "SubscriptionPlan",
    resourceId: plan.id,
    metadata: { code: plan.code, name: plan.name },
  });
  return plan;
}

async function updatePlan(planId, body, actorUserId) {
  const plan = await billing.updatePlan({ planId, actorUserId, organizationId: null, body });
  await audit.platformAudit({
    actorUserId,
    action: "PLAN_UPDATED",
    resourceType: "SubscriptionPlan",
    resourceId: planId,
    metadata: { changes: Object.keys(body || {}) },
  });
  return plan;
}

async function getUsageOverview() {
  const [totals, topOrgGroups, subscriptionStatus] = await Promise.all([
    repo.usageTotals(),
    repo.usageByOrganization(10),
    repo.prisma.organizationSubscription.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const orgIds = topOrgGroups.map((row) => row.organizationId);
  const orgs = orgIds.length
    ? await repo.prisma.organization.findMany({ where: { id: { in: orgIds } }, select: { id: true, name: true, slug: true } })
    : [];
  const orgMap = Object.fromEntries(orgs.map((o) => [o.id, o]));
  return {
    metrics: totals.map((row) => ({
      metric: row.metric,
      total: Number(row._sum.quantity || 0),
    })),
    topOrganizations: topOrgGroups.map((row) => ({
      organizationId: row.organizationId,
      organization: orgMap[row.organizationId] || null,
      total: Number(row._sum.quantity || 0),
    })),
    subscriptionsByStatus: Object.fromEntries(
      subscriptionStatus.map((row) => [row.status, row._count._all]),
    ),
  };
}

async function listAuditLogs(query = {}) {
  const { page, pageSize, skip, take } = pagination(query);
  if (query.type === "login") {
    const where = {};
    if (query.search) where.email = { contains: String(query.search), mode: "insensitive" };
    if (query.actorUserId) where.userId = query.actorUserId;
    if (query.success !== undefined) where.success = query.success === "true" || query.success === true;
    const [total, logs] = await Promise.all([
      repo.countLoginHistory(where),
      repo.listLoginHistory({ where, skip, take }),
    ]);
    return {
      scope: "login",
      logs: logs.map((log) => ({
        id: log.id,
        email: log.email,
        success: log.success,
        reason: log.reason,
        ipAddress: log.ipAddress,
        userAgent: log.userAgent,
        createdAt: log.createdAt,
        user: log.user,
      })),
      meta: meta(total, page, pageSize),
    };
  }

  const where = {};
  if (query.action) where.action = { contains: String(query.action), mode: "insensitive" };
  if (query.organizationId) where.organizationId = query.organizationId;
  if (query.actorUserId) where.actorUserId = query.actorUserId;

  if (query.scope === "organization") {
    if (!query.organizationId) throw adminError("organizationId is required for organization audit logs", 400);
    const [total, logs] = await Promise.all([
      repo.countOrgAudit({ organizationId: query.organizationId, where }),
      repo.listOrgAudit({ organizationId: query.organizationId, where, skip, take }),
    ]);
    return {
      scope: "organization",
      logs: logs.map((log) => ({
        id: log.id,
        action: log.action,
        resourceType: log.resourceType,
        resourceId: log.resourceId,
        metadata: log.metadata,
        createdAt: log.createdAt,
        actor: log.actor,
      })),
      meta: meta(total, page, pageSize),
    };
  }

  const [total, logs] = await Promise.all([
    repo.countPlatformAudit(where),
    repo.listPlatformAudit({ where, skip, take }),
  ]);
  return {
    scope: "platform",
    logs: logs.map((log) => ({
      id: log.id,
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId,
      organizationId: log.organizationId,
      metadata: log.metadata,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt,
      actor: log.actor,
    })),
    meta: meta(total, page, pageSize),
  };
}

async function getSystemHealth() {
  return health.getSystemHealth();
}

async function search(term) {
  const query = String(term || "").trim();
  if (!query) return { organizations: [], users: [] };
  const [organizations, users] = await Promise.all([
    repo.searchOrganizations(query),
    repo.searchUsers(query),
  ]);
  return { organizations, users };
}

/**
 * Organization administrators: list members with permission-based checks are
 * done by the caller (tenant middleware). This only loads data.
 */
async function listMembers(organizationId) {
  const rows = await repo.prisma.membership.findMany({
    where: { organizationId },
    orderBy: [{ role: "asc" }, { joinedAt: "asc" }],
    include: { user: { select: repo.userSelect } },
  });
  return rows.map((m) => ({
    id: m.id,
    role: m.role,
    status: m.status,
    joinedAt: m.joinedAt,
    deactivatedAt: m.deactivatedAt,
    deactivationReason: m.deactivationReason,
    user: {
      id: m.user.id,
      firstName: m.user.firstName,
      lastName: m.user.lastName,
      email: m.user.email,
      status: m.user.status,
      lastLoginAt: m.user.lastLoginAt,
    },
  }));
}

async function setMemberRole({ organizationId, membershipId, role, actorUserId }) {
  const membership = await repo.findMembership(membershipId);
  if (!membership || membership.organizationId !== organizationId) {
    throw adminError("Membership not found", 404, "MEMBERSHIP_NOT_FOUND");
  }
  if (role === "OWNER") throw adminError("Use ownership transfer to change the owner", 400, "OWNER_TRANSFER_REQUIRED");
  if (membership.role === "OWNER" && role !== "OWNER") {
    const owners = await repo.countActiveOwners(organizationId);
    if (owners <= 1) throw adminError("Cannot demote the only owner", 400, "LAST_OWNER");
  }
  const updated = await repo.updateMembership(membershipId, { role });
  await audit.orgAudit({
    organizationId,
    actorUserId,
    action: "MEMBER_ROLE_CHANGED",
    resourceType: "Membership",
    resourceId: membershipId,
    metadata: { previousRole: membership.role, newRole: role, targetUserId: membership.userId },
  });
  await audit.platformAudit({
    actorUserId,
    action: "ORGANIZATION_MEMBER_ROLE_CHANGED",
    resourceType: "Membership",
    resourceId: membershipId,
    organizationId,
    metadata: { previousRole: membership.role, newRole: role },
  });
  return updated;
}

async function deactivateMember({ organizationId, membershipId, reason, actorUserId }) {
  const membership = await repo.findMembership(membershipId);
  if (!membership || membership.organizationId !== organizationId) {
    throw adminError("Membership not found", 404, "MEMBERSHIP_NOT_FOUND");
  }
  if (membership.role === "OWNER") {
    const owners = await repo.countActiveOwners(organizationId);
    if (owners <= 1) throw adminError("Cannot deactivate the only owner", 400, "LAST_OWNER");
  }
  const updated = await repo.updateMembership(membershipId, {
    status: "SUSPENDED",
    deactivatedAt: new Date(),
    deactivationReason: reason || null,
  });
  await audit.orgAudit({
    organizationId,
    actorUserId,
    action: "MEMBER_DEACTIVATED",
    resourceType: "Membership",
    resourceId: membershipId,
    metadata: { targetUserId: membership.userId, reason: reason || null },
  });
  return updated;
}

async function reactivateMember({ organizationId, membershipId, actorUserId }) {
  const membership = await repo.findMembership(membershipId);
  if (!membership || membership.organizationId !== organizationId) {
    throw adminError("Membership not found", 404, "MEMBERSHIP_NOT_FOUND");
  }
  const updated = await repo.updateMembership(membershipId, {
    status: "ACTIVE",
    deactivatedAt: null,
    deactivationReason: null,
  });
  await audit.orgAudit({
    organizationId,
    actorUserId,
    action: "MEMBER_REACTIVATED",
    resourceType: "Membership",
    resourceId: membershipId,
    metadata: { targetUserId: membership.userId },
  });
  return updated;
}

async function removeMember({ organizationId, membershipId, actorUserId }) {
  const membership = await repo.findMembership(membershipId);
  if (!membership || membership.organizationId !== organizationId) {
    throw adminError("Membership not found", 404, "MEMBERSHIP_NOT_FOUND");
  }
  if (membership.role === "OWNER") {
    const owners = await repo.countActiveOwners(organizationId);
    if (owners <= 1) throw adminError("Cannot remove the only owner", 400, "LAST_OWNER");
  }
  const updated = await repo.updateMembership(membershipId, { status: "REMOVED" });
  await audit.orgAudit({
    organizationId,
    actorUserId,
    action: "MEMBER_REMOVED",
    resourceType: "Membership",
    resourceId: membershipId,
    metadata: { targetUserId: membership.userId },
  });
  return updated;
}

module.exports = {
  getDashboard,
  listOrganizations,
  getOrganizationDetail,
  createOrganization,
  updateOrganization,
  suspendOrganization,
  reactivateOrganization,
  listUsers,
  listSubscriptions,
  listPlans,
  createPlan,
  updatePlan,
  getUsageOverview,
  listAuditLogs,
  getSystemHealth,
  search,
  listMembers,
  setMemberRole,
  deactivateMember,
  reactivateMember,
  removeMember,
  serializeOrganizationRow,
  serializeUser,
  serializeSubscription,
};
