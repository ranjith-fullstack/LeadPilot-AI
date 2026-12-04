const { FEATURES, METRICS, USABLE_STATUSES, SUBSCRIPTION_STATUS } = require("./billing.constants");
const { planLimit } = require("./billing.usage");

function entitlementError(message, status = 403, code = "FEATURE_NOT_INCLUDED") {
  const e = new Error(message);
  e.status = status;
  e.code = code;
  return e;
}

function featureSet(plan) {
  const set = new Set();
  for (const feature of plan?.features || []) {
    if (feature.included) set.add(feature.key);
  }
  for (const key of plan?.featuresJson?.features || []) set.add(key);
  return set;
}

function isUsable(subscription) {
  if (!subscription) return false;
  return USABLE_STATUSES.includes(subscription.status);
}

function evaluateSubscription(subscription) {
  if (!subscription) {
    return { usable: false, reason: "NO_SUBSCRIPTION", status: null };
  }
  const now = Date.now();
  if (subscription.status === SUBSCRIPTION_STATUS.TRIAL && subscription.trialEndsAt && new Date(subscription.trialEndsAt).getTime() < now) {
    return { usable: false, reason: "TRIAL_EXPIRED", status: subscription.status };
  }
  if (subscription.status === SUBSCRIPTION_STATUS.CANCELLED && subscription.currentPeriodEnd && new Date(subscription.currentPeriodEnd).getTime() < now) {
    return { usable: false, reason: "SUBSCRIPTION_ENDED", status: subscription.status };
  }
  if (!isUsable(subscription)) {
    return { usable: false, reason: `SUBSCRIPTION_${subscription.status}`, status: subscription.status };
  }
  return { usable: true, reason: null, status: subscription.status };
}

/**
 * Build the entitlement evaluator for an organization. All backend feature
 * checks must go through this object; nothing reads plan limits inline.
 */
function createEntitlements({ subscription, plan, usage = {} }) {
  const features = featureSet(plan);
  const state = evaluateSubscription(subscription);

  function canUseFeature(key) {
    if (!state.usable) return false;
    if (plan?.featuresJson?.allFeatures === true) return true;
    return features.has(key);
  }

  function assertFeature(key, label) {
    if (!canUseFeature(key)) {
      throw entitlementError(
        `${label || key} is not included in your current plan`,
        403,
        "FEATURE_NOT_INCLUDED",
      );
    }
    return true;
  }

  function usageFor(metric) {
    const entry = usage[metric];
    if (entry && typeof entry === "object") return Number(entry.used || 0);
    return Number(entry || 0);
  }

  function limitFor(metric) {
    return planLimit(plan, metric);
  }

  function withinLimit(metric, amount = 1) {
    const limit = limitFor(metric);
    if (limit === null) return true;
    return usageFor(metric) + Number(amount || 0) <= limit;
  }

  function assertWithinLimit(metric, amount = 1) {
    if (!state.usable) {
      throw entitlementError("Your subscription is not active", 402, "SUBSCRIPTION_INACTIVE");
    }
    if (!withinLimit(metric, amount)) {
      const limit = limitFor(metric);
      throw entitlementError(
        `Plan limit reached for ${metric} (${usageFor(metric)}/${limit})`,
        429,
        "USAGE_LIMIT_REACHED",
      );
    }
    return true;
  }

  const api = {
    state,
    plan,
    features: Array.from(features),
    hasFeature: canUseFeature,
    assertFeature,
    limitFor,
    usageFor,
    withinLimit,
    assertWithinLimit,
    canCreateLead: (n = 1) => state.usable && withinLimit(METRICS.LEADS, n),
    canGenerateAI: (n = 1) => state.usable && withinLimit(METRICS.AI_GENERATIONS, n),
    canCreateCampaign: (n = 1) => state.usable && withinLimit(METRICS.CAMPAIGNS, n),
    canUseWorkflowAutomation: () => canUseFeature(FEATURES.WORKFLOW_AUTOMATION),
    canInviteTeamMember: (n = 1) => state.usable && withinLimit(METRICS.ACTIVE_USERS, n),
    canUseAdvancedAnalytics: () => canUseFeature(FEATURES.ADVANCED_ANALYTICS),
    canUseApi: (n = 1) => state.usable && withinLimit(METRICS.API_REQUESTS, n),
  };

  return api;
}

/**
 * Assertion helpers reused by other backend modules. They resolve the
 * subscription and usage fresh so limits cannot be bypassed with a stale
 * client payload.
 */
async function loadEntitlements(prisma, organizationId) {
  const subscription = await prisma.organizationSubscription.findUnique({
    where: { organizationId },
    include: { plan: { include: { features: true } } },
  });
  const plan = subscription?.plan || null;
  const now = new Date();
  const counters = subscription
    ? await prisma.usageCounter.findMany({ where: { organizationId, periodKey: require("./billing.money").periodKey(subscription) } })
    : [];
  const usage = Object.fromEntries(counters.map((c) => [c.metric, Number(c.quantity)]));
  return { subscription, plan, entitlements: createEntitlements({ subscription, plan, usage }), usage, now };
}

async function assertFeature(prisma, organizationId, featureKey, label) {
  const { entitlements } = await loadEntitlements(prisma, organizationId);
  return entitlements.assertFeature(featureKey, label);
}

async function assertWithinLimit(prisma, organizationId, metric, amount = 1) {
  const { entitlements } = await loadEntitlements(prisma, organizationId);
  return entitlements.assertWithinLimit(metric, amount);
}

module.exports = {
  FEATURES,
  createEntitlements,
  evaluateSubscription,
  featureSet,
  loadEntitlements,
  assertFeature,
  assertWithinLimit,
};
