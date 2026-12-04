const crypto = require("crypto");
const prisma = require("../../lib/prisma");
const repo = require("./billing.repository");
const { money, toNumber, planPrice, addInterval, addDays, prorate } = require("./billing.money");
const { createSubscriptionProvider } = require("./providers/registry");
const { createEntitlements, loadEntitlements } = require("./billing.entitlements");
const { incrementUsage, getUsageSnapshot, getUsageHistory } = require("./billing.usage");
const {
  DEFAULT_PLANS,
  FEATURES,
  FEATURE_LABELS,
  METRICS,
  METRIC_LABELS,
  SUBSCRIPTION_STATUS,
  BILLING_INTERVAL,
  PAST_DUE_GRACE_DAYS,
} = require("./billing.constants");

function billingError(message, status = 400, code = null) {
  const e = new Error(message);
  e.status = status;
  if (code) e.code = code;
  return e;
}

function now() {
  return new Date();
}

function serializePlan(plan) {
  if (!plan) return null;
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    currency: plan.currency,
    monthlyPrice: toNumber(plan.monthlyPrice),
    annualPrice: toNumber(plan.annualPrice),
    trialDays: plan.trialDays,
    limits: {
      users: plan.maxUsers,
      leads: plan.maxLeads,
      campaigns: plan.maxCampaigns,
      aiGenerations: plan.maxAiGenerations,
      apiRequests: plan.maxApiRequests,
      workflowExecutions: plan.maxWorkflowExecutions,
      emailDeliveries: plan.maxEmailDeliveries,
      storageMb: plan.maxStorageMb,
    },
    features: (plan.features || []).map((f) => ({
      key: f.key,
      label: f.label,
      description: f.description,
      included: f.included,
      limitValue: f.limitValue,
      sortOrder: f.sortOrder,
    })),
    isActive: plan.isActive,
    isPublic: plan.isPublic,
    sortOrder: plan.sortOrder,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
  };
}

function serializeSubscription(subscription) {
  if (!subscription) return null;
  return {
    id: subscription.id,
    organizationId: subscription.organizationId,
    planId: subscription.planId,
    plan: serializePlan(subscription.plan),
    status: subscription.status,
    billingInterval: subscription.billingInterval,
    currency: subscription.currency,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    trialEndsAt: subscription.trialEndsAt,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    cancelledAt: subscription.cancelledAt,
    endedAt: subscription.endedAt,
    suspendedAt: subscription.suspendedAt,
    pastDueAt: subscription.pastDueAt,
    provider: subscription.provider,
    providerCustomerId: subscription.providerCustomerId || null,
    providerSubscriptionId: subscription.providerSubscriptionId || null,
    metadata: subscription.metadata || null,
    pendingPlan: subscription.metadata?.pendingPlanId
      ? {
          planId: subscription.metadata.pendingPlanId,
          planCode: subscription.metadata.pendingPlanCode || null,
          effectiveAt: subscription.metadata.pendingPlanEffectiveAt || null,
        }
      : null,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}

function serializeInvoice(invoice) {
  if (!invoice) return null;
  return {
    id: invoice.id,
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    currency: invoice.currency,
    subtotal: toNumber(invoice.subtotal),
    taxTotal: toNumber(invoice.taxTotal),
    total: toNumber(invoice.total),
    amountPaid: toNumber(invoice.amountPaid),
    periodStart: invoice.periodStart,
    periodEnd: invoice.periodEnd,
    dueDate: invoice.dueDate,
    issuedAt: invoice.issuedAt,
    paidAt: invoice.paidAt,
    provider: invoice.provider,
    lineItems: invoice.lineItems || [],
    payments: (invoice.payments || []).map(serializePayment),
    createdAt: invoice.createdAt,
  };
}

function serializePayment(payment) {
  if (!payment) return null;
  return {
    id: payment.id,
    provider: payment.provider,
    providerPaymentId: payment.providerPaymentId || null,
    amount: toNumber(payment.amount),
    currency: payment.currency,
    status: payment.status,
    method: payment.method || null,
    reference: payment.reference || null,
    paymentDate: payment.paymentDate,
    failureReason: payment.failureReason || null,
    invoiceId: payment.subscriptionInvoiceId || payment.invoice?.id || null,
    invoiceNumber: payment.invoice?.invoiceNumber || null,
    createdAt: payment.createdAt,
  };
}

function serializeEvent(event) {
  return {
    id: event.id,
    type: event.type,
    description: event.description,
    metadata: event.metadata || null,
    actor: event.actor
      ? { id: event.actor.id, name: `${event.actor.firstName || ""} ${event.actor.lastName || ""}`.trim(), email: event.actor.email }
      : null,
    createdAt: event.createdAt,
  };
}

async function ensureDefaultPlans() {
  const count = await repo.countPlans();
  if (count > 0) return;
  for (const def of DEFAULT_PLANS) {
    const { featureRows, ...planData } = def;
    const plan = await repo.createPlan({
      ...planData,
      features: {
        create: (featureRows || []).map((f) => ({
          key: f.key,
          label: f.label,
          description: f.description || null,
          included: f.included !== false,
          limitValue: f.limitValue ?? null,
          sortOrder: f.sortOrder || 0,
        })),
      },
    });
    void plan;
  }
}

async function listPlans({ includePrivate = false } = {}) {
  await ensureDefaultPlans();
  const plans = await repo.listPlans({ publicOnly: !includePrivate });
  return plans.map(serializePlan);
}

async function getPlanOrThrow({ planId, planCode, includeInactive = false }) {
  const plan = planCode ? await repo.findPlanByCode(planCode) : planId ? await repo.findPlanById(planId) : null;
  if (!plan) throw billingError("Plan not found", 404, "PLAN_NOT_FOUND");
  if (!plan.isActive && !includeInactive) throw billingError("Plan is not available", 400, "PLAN_INACTIVE");
  return plan;
}

async function findOrganizationOrThrow(organizationId) {
  const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { id: true, name: true, slug: true, timezone: true } });
  if (!org) throw billingError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  return org;
}

/**
 * Every organization always has a subscription row so entitlement checks are
 * deterministic. New organizations start on the FREE plan in TRIAL.
 */
async function getOrCreateSubscription(organizationId, { actorUserId = null } = {}) {
  await ensureDefaultPlans();
  let subscription = await repo.findSubscription(organizationId);
  if (subscription) {
    subscription = await refreshLifecycle(subscription);
    return subscription;
  }
  const freePlan = (await repo.findPlanByCode("FREE")) || (await repo.listPlans({ publicOnly: false }))[0];
  if (!freePlan) throw billingError("No subscription plans configured", 500, "NO_PLANS");
  const start = now();
  const trialDays = Number(freePlan.trialDays || 0);
  const trialEnd = trialDays > 0 ? addDays(start, trialDays) : addInterval(start, BILLING_INTERVAL.MONTHLY);
  try {
    subscription = await repo.createSubscription({
      organizationId,
      planId: freePlan.id,
      status: SUBSCRIPTION_STATUS.TRIAL,
      billingInterval: BILLING_INTERVAL.MONTHLY,
      currency: freePlan.currency || "USD",
      currentPeriodStart: start,
      currentPeriodEnd: trialEnd,
      trialEndsAt: trialDays > 0 ? trialEnd : null,
      provider: "manual",
      createdById: actorUserId,
      metadata: { autoProvisioned: true },
    });
  } catch (e) {
    // Unique constraint: another request created it first.
    subscription = await repo.findSubscription(organizationId);
    if (!subscription) throw e;
  }
  await repo.createEvent({
    organizationId,
    subscriptionId: subscription.id,
    type: "SUBSCRIPTION_CREATED",
    description: `Started on ${freePlan.name}`,
    actorUserId,
    metadata: { planCode: freePlan.code, trialEndsAt: subscription.trialEndsAt },
  }).catch(() => {});
  return subscription;
}

/**
 * Derive lifecycle transitions that are a function of time: trial expiry,
 * cancellation at period end, past-due suspension. This keeps status accurate
 * even if no cron job has run.
 */
async function refreshLifecycle(subscription) {
  if (!subscription) return subscription;
  const at = now();
  const updates = {};
  let eventType = null;
  if (subscription.status === SUBSCRIPTION_STATUS.TRIAL && subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd) <= at) {
    updates.status = SUBSCRIPTION_STATUS.EXPIRED;
    updates.endedAt = subscription.currentPeriodEnd;
    eventType = "TRIAL_EXPIRED";
  } else if (subscription.status === SUBSCRIPTION_STATUS.ACTIVE && subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd) <= at) {
    updates.status = SUBSCRIPTION_STATUS.CANCELLED;
    updates.endedAt = subscription.currentPeriodEnd;
    eventType = "SUBSCRIPTION_CANCELLED";
  } else if (subscription.status === SUBSCRIPTION_STATUS.PAST_DUE && subscription.pastDueAt && addDays(subscription.pastDueAt, PAST_DUE_GRACE_DAYS) <= at) {
    updates.status = SUBSCRIPTION_STATUS.SUSPENDED;
    updates.suspendedAt = at;
    eventType = "SUBSCRIPTION_SUSPENDED";
  }
  if (!Object.keys(updates).length) return subscription;
  const updated = await repo.updateSubscription(subscription.id, updates);
  if (eventType) {
    await repo.createEvent({
      organizationId: subscription.organizationId,
      subscriptionId: subscription.id,
      type: eventType,
      description: `Subscription moved to ${updates.status}`,
      idempotencyKey: `${eventType}:${subscription.currentPeriodEnd?.toISOString?.() || subscription.id}`,
      metadata: { from: subscription.status, to: updates.status },
    }).catch(() => {});
  }
  return updated;
}

async function getSubscription({ organizationId }) {
  const subscription = await getOrCreateSubscription(organizationId);
  const plan = subscription.plan;
  const usage = await getUsageSnapshot({ organizationId, subscription, plan });
  const entitlements = createEntitlements({ subscription, plan, usage: Object.fromEntries(usage.map((u) => [u.metric, u.used])) });
  return { subscription: serializeSubscription(subscription), entitlements: entitlementsDto(entitlements) };
}

function entitlementsDto(entitlements) {
  return {
    usable: entitlements.state.usable,
    reason: entitlements.state.reason,
    features: entitlements.features,
    checks: {
      canCreateLead: entitlements.canCreateLead(),
      canGenerateAI: entitlements.canGenerateAI(),
      canCreateCampaign: entitlements.canCreateCampaign(),
      canUseWorkflowAutomation: entitlements.canUseWorkflowAutomation(),
      canInviteTeamMember: entitlements.canInviteTeamMember(),
      canUseAdvancedAnalytics: entitlements.canUseAdvancedAnalytics(),
      canUseApi: entitlements.canUseApi(),
    },
  };
}

function assertConfirmation(confirm) {
  if (confirm !== true) {
    throw billingError(
      "Explicit confirmation is required to authorize recurring billing",
      400,
      "CONFIRMATION_REQUIRED",
    );
  }
}

async function recordEvent(tx, { organizationId, subscriptionId, type, description, actorUserId, idempotencyKey, metadata }) {
  if (idempotencyKey) {
    const existing = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey } });
    if (existing) return existing;
  }
  return tx.subscriptionEvent.create({
    data: { organizationId, subscriptionId: subscriptionId || null, type, description: description || null, actorUserId: actorUserId || null, idempotencyKey: idempotencyKey || null, metadata: metadata || undefined },
  });
}

async function createPeriodInvoice(tx, { organizationId, subscription, plan, interval, currency, periodStart, periodEnd, provider, kind = "SUBSCRIPTION", discount = 0 }) {
  const unit = planPrice(plan, interval);
  const subtotal = money(unit);
  const total = money(subtotal.minus(discount));
  const invoiceNumber = await repo.nextInvoiceNumber(organizationId, tx);
  return tx.subscriptionInvoice.create({
    data: {
      organizationId,
      subscriptionId: subscription.id,
      invoiceNumber,
      status: total.lte(0) ? "PAID" : "OPEN",
      currency: currency || plan.currency || "USD",
      subtotal,
      taxTotal: 0,
      total,
      amountPaid: total.lte(0) ? total : 0,
      periodStart,
      periodEnd,
      dueDate: addDays(now(), 7),
      issuedAt: now(),
      paidAt: total.lte(0) ? now() : null,
      provider,
      lineItems: [
        {
          description: `${plan.name} plan (${String(interval).toLowerCase()})`,
          kind,
          quantity: 1,
          unitPrice: toNumber(unit),
          amount: toNumber(total),
        },
      ],
      metadata: { planCode: plan.code, interval, kind },
    },
  });
}

async function settleInvoice(tx, { organizationId, invoice, subscription, provider, simulatePayment, method, actorUserId, idempotencyKey }) {
  if (invoice.status === "PAID") return { invoice, payment: null };
  const key = idempotencyKey || `inv:${invoice.id}`;
  const existing = await tx.subscriptionPayment.findFirst({ where: { organizationId, provider, idempotencyKey: key } });
  if (existing) return { invoice, payment: existing, duplicate: true };
  const succeeds = simulatePayment !== false;
  const payment = await tx.subscriptionPayment.create({
    data: {
      organizationId,
      subscriptionId: subscription.id,
      subscriptionInvoiceId: invoice.id,
      provider,
      providerPaymentId: `manual_${crypto.randomUUID()}`,
      idempotencyKey: key,
      amount: invoice.total,
      currency: invoice.currency,
      status: succeeds ? "SUCCEEDED" : "PENDING",
      method: method || "test",
      reference: invoice.invoiceNumber,
      paymentDate: succeeds ? now() : null,
      metadata: { simulated: succeeds },
    },
  });
  const updatedInvoice = succeeds
    ? await tx.subscriptionInvoice.update({ where: { id: invoice.id }, data: { status: "PAID", amountPaid: invoice.total, paidAt: now() } })
    : invoice;
  return { invoice: updatedInvoice, payment };
}

async function subscribe({
  organizationId,
  planCode,
  planId,
  billingInterval,
  trial = false,
  provider: providerName = "manual",
  confirm = false,
  simulatePayment = true,
  method = null,
  actorUserId = null,
  idempotencyKey = null,
}) {
  await findOrganizationOrThrow(organizationId);
  const plan = await getPlanOrThrow({ planCode, planId });
  const interval = billingInterval === BILLING_INTERVAL.ANNUAL ? BILLING_INTERVAL.ANNUAL : BILLING_INTERVAL.MONTHLY;
  const key = idempotencyKey || `subscribe:${organizationId}:${plan.code}:${interval}:${trial ? "trial" : "paid"}`;
  if (!trial && planPrice(plan, interval).gt(0)) assertConfirmation(confirm);
  const existing = await repo.findSubscription(organizationId);

  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: key } });
    if (duplicate) {
      const current = await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude });
      return { subscription: serializeSubscription(current), duplicate: true };
    }

    const start = now();
    const trialDays = trial ? Number(plan.trialDays || 0) || 14 : 0;
    const periodEnd = trial ? addDays(start, trialDays) : addInterval(start, interval);
    const data = {
      organizationId,
      planId: plan.id,
      status: trial ? SUBSCRIPTION_STATUS.TRIAL : SUBSCRIPTION_STATUS.ACTIVE,
      billingInterval: interval,
      currency: plan.currency || "USD",
      currentPeriodStart: start,
      currentPeriodEnd: periodEnd,
      trialEndsAt: trial ? periodEnd : null,
      cancelAtPeriodEnd: false,
      cancelledAt: null,
      endedAt: null,
      suspendedAt: null,
      pastDueAt: null,
      provider: providerName,
      createdById: actorUserId,
      metadata: { ...(existing?.metadata || {}), pendingPlanId: null, pendingPlanCode: null, pendingPlanEffectiveAt: null },
    };
    const subscription = existing
      ? await tx.organizationSubscription.update({ where: { id: existing.id }, data, include: repo.subscriptionInclude })
      : await tx.organizationSubscription.create({ data, include: repo.subscriptionInclude });

    let invoice = null;
    let payment = null;
    if (!trial) {
      const price = planPrice(plan, interval);
      invoice = await createPeriodInvoice(tx, { organizationId, subscription, plan, interval, currency: plan.currency, periodStart: start, periodEnd, provider: providerName, kind: "SUBSCRIPTION" });
      if (price.gt(0)) {
        const settled = await settleInvoice(tx, { organizationId, invoice, subscription, provider: providerName, simulatePayment, method, actorUserId, idempotencyKey: `pay:${invoice.id}` });
        invoice = settled.invoice;
        payment = settled.payment;
      }
    }

    await recordEvent(tx, {
      organizationId,
      subscriptionId: subscription.id,
      type: trial ? "TRIAL_STARTED" : "SUBSCRIPTION_ACTIVATED",
      description: trial ? `Started ${plan.name} trial` : `Subscribed to ${plan.name} (${interval.toLowerCase()})`,
      actorUserId,
      idempotencyKey: key,
      metadata: { planCode: plan.code, interval, trial, invoiceId: invoice?.id || null },
    });

    return {
      subscription: serializeSubscription(subscription),
      invoice: invoice ? serializeInvoice(invoice) : null,
      payment: payment ? serializePayment(payment) : null,
      duplicate: false,
    };
  });
}

async function changePlan({ organizationId, direction, planCode, planId, billingInterval, confirm = false, immediate = false, actorUserId = null, idempotencyKey = null }) {
  const current = await getOrCreateSubscription(organizationId, { actorUserId });
  const plan = await getPlanOrThrow({ planCode, planId });
  if (current.planId === plan.id) {
    return { subscription: serializeSubscription(current), changed: false, message: "Already on this plan" };
  }
  const currentRank = Number(current.plan?.sortOrder ?? 0);
  const targetRank = Number(plan.sortOrder ?? 0);
  const isUpgrade = direction ? direction === "upgrade" : targetRank > currentRank;
  if (isUpgrade !== (direction ? direction === "upgrade" : isUpgrade)) {
    throw billingError(`Plan is not a valid ${direction}`, 400, "INVALID_PLAN_DIRECTION");
  }
  const interval = billingInterval === BILLING_INTERVAL.ANNUAL ? BILLING_INTERVAL.ANNUAL : current.billingInterval;
  const key = idempotencyKey || `${isUpgrade ? "upgrade" : "downgrade"}:${organizationId}:${plan.code}:${interval}`;

  if (!isUpgrade && !immediate) {
    // Downgrades take effect at the end of the paid period.
    return prisma.$transaction(async (tx) => {
      const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: key } });
      if (duplicate) {
        const sub = await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude });
        return { subscription: serializeSubscription(sub), duplicate: true };
      }
      const subscription = await tx.organizationSubscription.update({
        where: { id: current.id },
        data: {
          metadata: {
            ...(current.metadata || {}),
            pendingPlanId: plan.id,
            pendingPlanCode: plan.code,
            pendingPlanEffectiveAt: current.currentPeriodEnd.toISOString(),
          },
        },
        include: repo.subscriptionInclude,
      });
      await recordEvent(tx, {
        organizationId,
        subscriptionId: subscription.id,
        type: "PLAN_DOWNGRADE_SCHEDULED",
        description: `Downgrade to ${plan.name} scheduled for ${subscription.currentPeriodEnd.toISOString()}`,
        actorUserId,
        idempotencyKey: key,
        metadata: { fromPlanId: current.planId, toPlanId: plan.id, effectiveAt: subscription.currentPeriodEnd },
      });
      return { subscription: serializeSubscription(subscription), changed: true, scheduled: true, effectiveAt: subscription.currentPeriodEnd };
    });
  }

  const price = planPrice(plan, interval);
  if (price.gt(0)) assertConfirmation(confirm);
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: key } });
    if (duplicate) {
      const sub = await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude });
      return { subscription: serializeSubscription(sub), duplicate: true };
    }
    const effectiveAt = now();
    const subscription = await tx.organizationSubscription.update({
      where: { id: current.id },
      data: {
        planId: plan.id,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        billingInterval: interval,
        currency: plan.currency || current.currency,
        provider: current.provider || "manual",
        metadata: { ...(current.metadata || {}), pendingPlanId: null, pendingPlanCode: null, pendingPlanEffectiveAt: null },
      },
      include: repo.subscriptionInclude,
    });

    let invoice = null;
    // Prorate the unused portion of the current period for upgrades.
    const remaining = prorate(price, current.currentPeriodStart, current.currentPeriodEnd, effectiveAt);
    if (isUpgrade && remaining.gt(0)) {
      const invoiceNumber = await repo.nextInvoiceNumber(organizationId, tx);
      invoice = await tx.subscriptionInvoice.create({
        data: {
          organizationId,
          subscriptionId: subscription.id,
          invoiceNumber,
          status: "OPEN",
          currency: plan.currency || current.currency || "USD",
          subtotal: remaining,
          taxTotal: 0,
          total: remaining,
          amountPaid: 0,
          periodStart: effectiveAt,
          periodEnd: current.currentPeriodEnd,
          dueDate: addDays(effectiveAt, 7),
          provider: current.provider || "manual",
          lineItems: [{ description: `Prorated upgrade to ${plan.name}`, kind: "PRORATION", quantity: 1, unitPrice: toNumber(remaining), amount: toNumber(remaining) }],
          metadata: { planCode: plan.code, kind: "PRORATION" },
        },
      });
    }

    await recordEvent(tx, {
      organizationId,
      subscriptionId: subscription.id,
      type: isUpgrade ? "PLAN_UPGRADED" : "PLAN_DOWNGRADED",
      description: `Changed plan to ${plan.name}`,
      actorUserId,
      idempotencyKey: key,
      metadata: { fromPlanId: current.planId, toPlanId: plan.id, invoiceId: invoice?.id || null },
    });

    return {
      subscription: serializeSubscription(subscription),
      invoice: invoice ? serializeInvoice(invoice) : null,
      changed: true,
      scheduled: false,
      effectiveAt,
    };
  });
}

async function cancelSubscription({ organizationId, immediate = false, reason = null, actorUserId = null, idempotencyKey = null }) {
  const current = await getOrCreateSubscription(organizationId, { actorUserId });
  if (current.status === SUBSCRIPTION_STATUS.CANCELLED) {
    return { subscription: serializeSubscription(current), changed: false, message: "Already cancelled" };
  }
  const key = idempotencyKey || `cancel:${organizationId}:${immediate ? "immediate" : "period_end"}`;
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: key } });
    if (duplicate) {
      const sub = await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude });
      return { subscription: serializeSubscription(sub), duplicate: true };
    }
    const data = immediate
      ? { status: SUBSCRIPTION_STATUS.CANCELLED, cancelledAt: now(), endedAt: now(), cancelAtPeriodEnd: false, metadata: { ...(current.metadata || {}), cancellationReason: reason || null } }
      : { cancelAtPeriodEnd: true, cancelledAt: now(), metadata: { ...(current.metadata || {}), cancellationReason: reason || null } };
    const subscription = await tx.organizationSubscription.update({ where: { id: current.id }, data, include: repo.subscriptionInclude });
    await recordEvent(tx, {
      organizationId,
      subscriptionId: subscription.id,
      type: immediate ? "SUBSCRIPTION_CANCELLED" : "CANCELLATION_SCHEDULED",
      description: immediate ? "Subscription cancelled immediately" : `Cancellation scheduled for ${subscription.currentPeriodEnd.toISOString()}`,
      actorUserId,
      idempotencyKey: key,
      metadata: { reason: reason || null, immediate, effectiveAt: immediate ? now() : subscription.currentPeriodEnd },
    });
    return { subscription: serializeSubscription(subscription), changed: true, immediate, effectiveAt: immediate ? now() : subscription.currentPeriodEnd };
  });
}

async function reactivateSubscription({ organizationId, actorUserId = null, idempotencyKey = null }) {
  const current = await getOrCreateSubscription(organizationId, { actorUserId });
  const key = idempotencyKey || `reactivate:${organizationId}:${(current.currentPeriodEnd || new Date()).toISOString()}`;
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: key } });
    if (duplicate) {
      const sub = await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude });
      return { subscription: serializeSubscription(sub), duplicate: true };
    }
    const at = now();
    const periodEnd = current.currentPeriodEnd && new Date(current.currentPeriodEnd) > at
      ? current.currentPeriodEnd
      : addInterval(at, current.billingInterval || BILLING_INTERVAL.MONTHLY);
    const subscription = await tx.organizationSubscription.update({
      where: { id: current.id },
      data: {
        status: SUBSCRIPTION_STATUS.ACTIVE,
        cancelAtPeriodEnd: false,
        cancelledAt: null,
        endedAt: null,
        suspendedAt: null,
        pastDueAt: null,
        currentPeriodStart: current.currentPeriodEnd && new Date(current.currentPeriodEnd) > at ? current.currentPeriodStart : at,
        currentPeriodEnd: periodEnd,
      },
      include: repo.subscriptionInclude,
    });
    await recordEvent(tx, {
      organizationId,
      subscriptionId: subscription.id,
      type: "SUBSCRIPTION_REACTIVATED",
      description: "Subscription reactivated",
      actorUserId,
      idempotencyKey: key,
      metadata: { previousStatus: current.status },
    });
    return { subscription: serializeSubscription(subscription), changed: true };
  });
}

async function renewSubscription({ organizationId, actorUserId = null, simulatePayment = true, idempotencyKey = null }) {
  const current = await getOrCreateSubscription(organizationId, { actorUserId });
  const baseKey = idempotencyKey || `renew:${organizationId}:${current.currentPeriodEnd ? new Date(current.currentPeriodEnd).toISOString() : current.id}`;
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: baseKey } });
    if (duplicate) {
      const sub = await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude });
      return { subscription: serializeSubscription(sub), duplicate: true };
    }
    const pending = current.metadata?.pendingPlanId ? await tx.subscriptionPlan.findUnique({ where: { id: current.metadata.pendingPlanId }, include: { features: true } }) : null;
    const plan = pending || current.plan;
    const start = current.currentPeriodEnd && new Date(current.currentPeriodEnd) > now() ? current.currentPeriodEnd : now();
    const periodEnd = addInterval(start, current.billingInterval || BILLING_INTERVAL.MONTHLY);
    const subscription = await tx.organizationSubscription.update({
      where: { id: current.id },
      data: {
        planId: plan.id,
        status: SUBSCRIPTION_STATUS.ACTIVE,
        currentPeriodStart: start,
        currentPeriodEnd: periodEnd,
        trialEndsAt: null,
        cancelAtPeriodEnd: false,
        pastDueAt: null,
        suspendedAt: null,
        metadata: { ...(current.metadata || {}), pendingPlanId: null, pendingPlanCode: null, pendingPlanEffectiveAt: null },
      },
      include: repo.subscriptionInclude,
    });
    const invoice = await createPeriodInvoice(tx, { organizationId, subscription, plan, interval: subscription.billingInterval, currency: subscription.currency, periodStart: start, periodEnd, provider: subscription.provider, kind: "RENEWAL" });
    const settled = await settleInvoice(tx, { organizationId, invoice, subscription, provider: subscription.provider, simulatePayment, actorUserId, idempotencyKey: `pay:${invoice.id}` });
    await recordEvent(tx, {
      organizationId,
      subscriptionId: subscription.id,
      type: "SUBSCRIPTION_RENEWED",
      description: `Renewed ${plan.name} until ${periodEnd.toISOString()}`,
      actorUserId,
      idempotencyKey: baseKey,
      metadata: { planCode: plan.code, invoiceId: invoice.id, periodStart: start, periodEnd },
    });
    return { subscription: serializeSubscription(subscription), invoice: serializeInvoice(settled.invoice), payment: serializePayment(settled.payment), duplicate: false };
  });
}

async function markPastDue({ organizationId, reason = null, actorUserId = null, idempotencyKey = null }) {
  const current = await getOrCreateSubscription(organizationId, { actorUserId });
  const key = idempotencyKey || `past_due:${organizationId}:${now().toISOString().slice(0, 10)}`;
  return prisma.$transaction(async (tx) => {
    const duplicate = await tx.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey: key } });
    if (duplicate) return { duplicate: true, subscription: serializeSubscription(await tx.organizationSubscription.findUnique({ where: { organizationId }, include: repo.subscriptionInclude })) };
    const subscription = await tx.organizationSubscription.update({
      where: { id: current.id },
      data: { status: SUBSCRIPTION_STATUS.PAST_DUE, pastDueAt: now(), metadata: { ...(current.metadata || {}), lastFailureReason: reason || null } },
      include: repo.subscriptionInclude,
    });
    await recordEvent(tx, { organizationId, subscriptionId: subscription.id, type: "PAYMENT_FAILED", description: reason || "Payment failed", actorUserId, idempotencyKey: key, metadata: { reason: reason || null } });
    return { subscription: serializeSubscription(subscription), changed: true };
  });
}

async function getBillingDashboard({ organizationId }) {
  const subscription = await getOrCreateSubscription(organizationId);
  const plan = subscription.plan;
  const [usage, invoices, payments, events, plans] = await Promise.all([
    getUsageSnapshot({ organizationId, subscription, plan }),
    repo.listInvoices(organizationId),
    repo.listPayments(organizationId),
    repo.listEvents(organizationId, 25),
    repo.listPlans({ publicOnly: true }),
  ]);
  const entitlements = createEntitlements({ subscription, plan, usage: Object.fromEntries(usage.map((u) => [u.metric, u.used])) });
  const currentRank = Number(plan?.sortOrder ?? 0);
  return {
    organizationId,
    subscription: serializeSubscription(subscription),
    entitlements: entitlementsDto(entitlements),
    usage,
    invoices: invoices.map(serializeInvoice),
    payments: payments.map(serializePayment),
    events: events.map(serializeEvent),
    availableUpgrades: plans.filter((p) => Number(p.sortOrder) > currentRank).map(serializePlan),
    availableDowngrades: plans.filter((p) => Number(p.sortOrder) < currentRank).map(serializePlan),
    renewalDate: subscription.currentPeriodEnd,
    trialExpiresAt: subscription.trialEndsAt,
    gracePeriodDays: PAST_DUE_GRACE_DAYS,
  };
}

async function listInvoices({ organizationId }) {
  await getOrCreateSubscription(organizationId);
  const invoices = await repo.listInvoices(organizationId);
  return invoices.map(serializeInvoice);
}

async function listPayments({ organizationId }) {
  await getOrCreateSubscription(organizationId);
  const payments = await repo.listPayments(organizationId);
  return payments.map(serializePayment);
}

async function getUsage({ organizationId, metric, since }) {
  const subscription = await getOrCreateSubscription(organizationId);
  const snapshot = await getUsageSnapshot({ organizationId, subscription, plan: subscription.plan });
  const history = await getUsageHistory({ organizationId, metric: metric || null, since: since ? new Date(since) : null });
  return {
    subscriptionId: subscription.id,
    periodStart: subscription.currentPeriodStart,
    periodEnd: subscription.currentPeriodEnd,
    metrics: snapshot,
    history: history.map((r) => ({ id: r.id, metric: r.metric, quantity: r.quantity, recordedAt: r.recordedAt, source: r.source, metadata: r.metadata })),
  };
}

async function recordUsage({ organizationId, metric, quantity = 1, source = "api", referenceId = null, enforceLimit = true }) {
  const subscription = await getOrCreateSubscription(organizationId);
  return incrementUsage({
    organizationId,
    subscription,
    metric,
    quantity,
    plan: subscription.plan,
    enforceLimit,
    source,
    referenceId,
  });
}

/**
 * Reserve quota for a creating action. Other backend modules call this
 * before inserting a resource and release the reservation if the insert
 * fails, so limits cannot be bypassed by calling the API directly.
 */
async function enforceUsage({ organizationId, metric, quantity = 1, source = "module", referenceId = null }) {
  return recordUsage({ organizationId, metric, quantity, source, referenceId, enforceLimit: true });
}

async function releaseUsage({ organizationId, metric, quantity = 1, source = "module", referenceId = null }) {
  return recordUsage({ organizationId, metric, quantity: -Math.abs(quantity), source, referenceId, enforceLimit: false });
}

/**
 * Provider webhook handling. Signature is verified with the configured
 * webhook secret, and the event id is stored as an idempotency key so a
 * replayed webhook cannot double-apply a payment or renewal.
 */
async function handleWebhook({ provider: providerName, rawBody, signature, body }) {
  const config = await prisma.paymentProviderConfig.findFirst({
    where: { provider: String(providerName).toLowerCase(), isActive: true },
    orderBy: { updatedAt: "desc" },
  });
  const provider = createSubscriptionProvider(providerName, {
    testMode: config ? config.testMode : true,
    webhookSecret: config?.webhookSecretEncrypted || process.env.BILLING_WEBHOOK_SECRET || null,
  });
  // The encrypted secret is decrypted by the invoices module when configured;
  // here we accept either an env secret or the stored value.
  let secret = process.env.BILLING_WEBHOOK_SECRET || null;
  if (config?.webhookSecretEncrypted) {
    try {
      secret = require("../../lib/encryption").decrypt(config.webhookSecretEncrypted);
    } catch {
      secret = config.webhookSecretEncrypted;
    }
  }
  const verification = await provider.verifyWebhook({ rawBody, signature, secret });
  if (!verification.verified) {
    throw billingError(verification.reason || "Invalid webhook signature", 401, "WEBHOOK_SIGNATURE_INVALID");
  }
  const event = provider.normalizeWebhook(body || JSON.parse(rawBody ? rawBody.toString("utf8") : "{}"));
  if (!event.eventId) throw billingError("Webhook event id is required", 400, "WEBHOOK_EVENT_ID_REQUIRED");
  const organizationId = event.organizationId || body?.organizationId;
  if (!organizationId) throw billingError("Webhook organizationId is required", 400, "WEBHOOK_ORG_REQUIRED");
  const subscription = await getOrCreateSubscription(organizationId);

  const existing = await repo.findEventByIdempotency(organizationId, `webhook:${providerName}:${event.eventId}`);
  if (existing) return { duplicate: true, eventId: event.eventId, type: existing.type };

  const key = `webhook:${providerName}:${event.eventId}`;
  await prisma.$transaction(async (tx) => {
    await tx.subscriptionEvent.create({
      data: {
        organizationId,
        subscriptionId: subscription.id,
        type: `WEBHOOK_${String(event.type || "UNKNOWN").toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
        description: `Webhook ${event.type} received from ${providerName}`,
        idempotencyKey: key,
        metadata: { eventId: event.eventId, type: event.type, raw: event.raw },
      },
    });
  });

  const type = String(event.type || "").toLowerCase();
  if (type.includes("payment") && (type.includes("fail") || type.includes("failed"))) {
    await markPastDue({ organizationId, reason: event.raw?.failureReason || event.raw?.reason || "Provider payment failed" });
  } else if (type.includes("payment") && (type.includes("succeed") || type.includes("paid") || type.includes("success"))) {
    const invoice = event.raw?.invoiceId ? await prisma.subscriptionInvoice.findFirst({ where: { organizationId, id: event.raw.invoiceId } }) : null;
    if (invoice && invoice.status === "PAID" && toNumber(invoice.amountPaid) >= toNumber(invoice.total)) {
      // Already settled by another path: do not double-book a payment.
      await prisma.organizationSubscription.update({ where: { id: subscription.id }, data: { status: SUBSCRIPTION_STATUS.ACTIVE, pastDueAt: null } }).catch(() => {});
    } else if (invoice) {
      await prisma.$transaction(async (tx) => {
        await tx.subscriptionInvoice.update({ where: { id: invoice.id }, data: { status: "PAID", amountPaid: invoice.total, paidAt: now() } });
        await tx.subscriptionPayment.create({
          data: {
            organizationId,
            subscriptionId: subscription.id,
            subscriptionInvoiceId: invoice.id,
            provider: providerName,
            providerPaymentId: event.raw?.paymentId || event.eventId,
            idempotencyKey: `webhook:${event.eventId}`,
            amount: event.amount ?? invoice.total,
            currency: event.currency || invoice.currency,
            status: "SUCCEEDED",
            method: "provider",
            paymentDate: now(),
          },
        }).catch(() => {});
        await tx.organizationSubscription.update({ where: { id: subscription.id }, data: { status: SUBSCRIPTION_STATUS.ACTIVE, pastDueAt: null } });
      });
    }
  } else if (type.includes("cancel")) {
    await prisma.organizationSubscription.update({ where: { id: subscription.id }, data: { status: SUBSCRIPTION_STATUS.CANCELLED, cancelledAt: now(), endedAt: now() } });
  } else if (type.includes("renew")) {
    await renewSubscription({ organizationId, simulatePayment: true, idempotencyKey: `webhook-renew:${event.eventId}` }).catch(() => {});
  }
  return { received: true, eventId: event.eventId, type: event.type };
}

const PLAN_LIMIT_FIELDS = {
  maxUsers: "maxUsers",
  maxLeads: "maxLeads",
  maxCampaigns: "maxCampaigns",
  maxAiGenerations: "maxAiGenerations",
  maxApiRequests: "maxApiRequests",
  maxWorkflowExecutions: "maxWorkflowExecutions",
  maxEmailDeliveries: "maxEmailDeliveries",
  maxStorageMb: "maxStorageMb",
};

function planDataFromBody(body = {}) {
  const data = {};
  for (const field of ["name", "description", "currency", "isActive", "isPublic", "sortOrder", "trialDays"]) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  for (const field of ["monthlyPrice", "annualPrice"]) {
    if (body[field] !== undefined) data[field] = money(body[field]);
  }
  for (const [key, field] of Object.entries(PLAN_LIMIT_FIELDS)) {
    if (body[key] !== undefined) data[field] = body[key] === null ? null : Math.max(0, Number(body[key]));
  }
  return data;
}

async function replacePlanFeatures(planId, features) {
  await repo.prisma.$transaction(async (tx) => {
    await tx.subscriptionFeature.deleteMany({ where: { planId } });
    let order = 0;
    for (const feature of features) {
      if (!feature || !feature.key) continue;
      await tx.subscriptionFeature.create({
        data: {
          planId,
          key: String(feature.key).trim(),
          label: feature.label ? String(feature.label) : String(feature.key),
          description: feature.description || null,
          included: feature.included !== false,
          limitValue: feature.limitValue === null || feature.limitValue === undefined ? null : Math.max(0, Number(feature.limitValue)),
          sortOrder: feature.sortOrder !== undefined ? Number(feature.sortOrder) : order,
        },
      });
      order += 1;
    }
  });
}

async function listAllPlans() {
  await ensureDefaultPlans();
  const plans = await repo.prisma.subscriptionPlan.findMany({
    include: { features: { orderBy: { sortOrder: "asc" } } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return plans.map(serializePlan);
}

async function createPlan({ actorUserId, organizationId = null, body = {} }) {
  const code = String(body.code || "").trim().toUpperCase();
  if (!code) throw billingError("Plan code is required", 400, "PLAN_CODE_REQUIRED");
  const existing = await repo.findPlanByCode(code);
  if (existing) throw billingError("A plan with that code already exists", 409, "PLAN_EXISTS");
  const data = planDataFromBody(body);
  data.code = code;
  data.name = data.name || code;
  const plan = await repo.createPlan(data);
  if (Array.isArray(body.features)) await replacePlanFeatures(plan.id, body.features);
  if (organizationId) {
    await repo.createEvent({
      organizationId,
      subscriptionId: null,
      type: "PLAN_CREATED",
      description: `Plan ${plan.name} created`,
      actorUserId,
      metadata: { planId: plan.id, code },
    }).catch(() => {});
  }
  return serializePlan(await repo.findPlanById(plan.id));
}

async function updatePlan({ planId, actorUserId, organizationId = null, body = {} }) {
  const plan = await repo.findPlanById(planId);
  if (!plan) throw billingError("Plan not found", 404, "PLAN_NOT_FOUND");
  const data = planDataFromBody(body);
  if (Array.isArray(body.features)) await replacePlanFeatures(plan.id, body.features);
  const updated = data && Object.keys(data).length > 0 ? await repo.updatePlan(plan.id, data) : await repo.findPlanById(plan.id);
  if (organizationId) {
    await repo.createEvent({
      organizationId,
      subscriptionId: null,
      type: "PLAN_UPDATED",
      description: `Plan ${updated.name} updated`,
      actorUserId,
      metadata: { planId: updated.id, changes: Object.keys(data) },
    }).catch(() => {});
  }
  return serializePlan(await repo.findPlanById(plan.id));
}

module.exports = {
  METRICS,
  METRIC_LABELS,
  FEATURES,
  FEATURE_LABELS,
  ensureDefaultPlans,
  listPlans,
  getSubscription,
  getOrCreateSubscription,
  subscribe,
  changePlan,
  cancelSubscription,
  reactivateSubscription,
  renewSubscription,
  markPastDue,
  getBillingDashboard,
  listInvoices,
  listPayments,
  getUsage,
  recordUsage,
  enforceUsage,
  releaseUsage,
  handleWebhook,
  listAllPlans,
  createPlan,
  updatePlan,
  createEntitlements,
  loadEntitlements,
  serializePlan,
  serializeSubscription,
  serializeInvoice,
  serializePayment,
};
