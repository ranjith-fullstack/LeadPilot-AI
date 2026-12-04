const crypto = require("crypto");
const prisma = require("../../lib/prisma");
const { periodKey } = require("./billing.money");
const { METRICS, METRIC_PLAN_FIELD } = require("./billing.constants");

function usageError(message, status = 400, code = null) {
  const e = new Error(message);
  e.status = status;
  if (code) e.code = code;
  return e;
}

function resolvePeriodKey(subscription) {
  return periodKey(subscription);
}

function planLimit(plan, metric) {
  const field = METRIC_PLAN_FIELD[metric];
  if (!field || !plan) return null;
  const value = plan[field];
  return value === null || value === undefined ? null : Number(value);
}

/**
 * Atomically increment a usage counter.
 *
 * The row is locked with SELECT ... FOR UPDATE so concurrent calls cannot
 * race past the plan limit. A delta that would push usage above the limit is
 * rejected without changing the stored value. Counters are always >= 0.
 */
async function incrementUsage({
  organizationId,
  subscription,
  metric,
  quantity = 1,
  plan = null,
  enforceLimit = true,
  source = null,
  referenceId = null,
  metadata = null,
  tx = null,
}) {
  const delta = Math.trunc(Number(quantity));
  if (!Number.isFinite(delta) || delta === 0) {
    throw usageError("Usage quantity must be a non-zero integer", 400, "INVALID_USAGE_QUANTITY");
  }
  if (!Object.values(METRICS).includes(metric)) {
    throw usageError("Unknown usage metric", 400, "UNKNOWN_USAGE_METRIC");
  }
  const key = resolvePeriodKey(subscription);
  const limit = planLimit(plan, metric);
  const run = async (client) => {
    const id = crypto.randomUUID();
    await client.$queryRaw`
      INSERT INTO usage_counters (id, organization_id, metric, period_key, quantity, updated_at)
      VALUES (${id}::uuid, ${organizationId}::uuid, ${metric}, ${key}, 0, NOW())
      ON CONFLICT (organization_id, metric, period_key) DO NOTHING
    `;
    const locked = await client.$queryRaw`
      SELECT quantity FROM usage_counters
      WHERE organization_id = ${organizationId}::uuid AND metric = ${metric} AND period_key = ${key}
      FOR UPDATE
    `;
    const current = Number(locked?.[0]?.quantity || 0);
    const next = Math.max(0, current + delta);
    if (enforceLimit && limit !== null && delta > 0 && next > limit) {
      throw usageError(
        `Plan limit reached for ${metric} (${current}/${limit})`,
        429,
        "USAGE_LIMIT_REACHED",
      );
    }
    await client.$queryRaw`
      UPDATE usage_counters
      SET quantity = ${next}, updated_at = NOW()
      WHERE organization_id = ${organizationId}::uuid AND metric = ${metric} AND period_key = ${key}
    `;
    return { metric, periodKey: key, quantity: next, limit, previous: current, delta };
  };

  const result = tx ? await run(tx) : await prisma.$transaction(run);

  if (delta > 0 && subscription?.id) {
    const writer = tx || prisma;
    await writer.usageRecord.create({
      data: {
        organizationId,
        subscriptionId: subscription.id,
        metric,
        quantity: delta,
        source,
        referenceId,
        metadata: metadata || undefined,
      },
    }).catch(() => {});
  }
  return result;
}

async function getUsageSnapshot({ organizationId, subscription, plan }) {
  const key = resolvePeriodKey(subscription);
  const counters = await prisma.usageCounter.findMany({ where: { organizationId, periodKey: key } });
  const byMetric = Object.fromEntries(counters.map((c) => [c.metric, Number(c.quantity)]));
  return Object.values(METRICS).map((metric) => {
    const limit = planLimit(plan, metric);
    const used = byMetric[metric] || 0;
    const remaining = limit === null ? null : Math.max(0, limit - used);
    const percentage = limit === null ? null : limit === 0 ? (used > 0 ? 100 : 0) : Math.min(100, Math.round((used / limit) * 1000) / 10);
    return { metric, used, limit, remaining, percentage, periodKey: key };
  });
}

async function getUsageHistory({ organizationId, metric, since }) {
  return prisma.usageRecord.findMany({
    where: {
      organizationId,
      ...(metric ? { metric } : {}),
      ...(since ? { recordedAt: { gte: since } } : {}),
    },
    orderBy: { recordedAt: "desc" },
    take: 500,
  });
}

module.exports = { incrementUsage, getUsageSnapshot, getUsageHistory, resolvePeriodKey, planLimit, usageError };
