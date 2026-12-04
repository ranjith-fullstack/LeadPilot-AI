const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./billing.service");

async function resolveOrg(req, res, { write = false } = {}) {
  let organizationId = req.query?.organizationId || req.body?.organizationId || req.params?.organizationId;
  if (!organizationId && req.userId) {
    const membership = await prisma.membership.findFirst({
      where: { userId: req.userId, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { organizationId: true },
    });
    organizationId = membership?.organizationId || null;
  }
  if (!organizationId) {
    fail(res, 400, "organizationId required (no active organization found)");
    return null;
  }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) {
    fail(res, 403, "Access denied");
    return null;
  }
  if (write && !isAtLeast(membership.role, "ADMIN")) {
    fail(res, 403, "Only organization admins can manage billing");
    return null;
  }
  req.organizationId = organizationId;
  req.membership = membership;
  return organizationId;
}

function failFromError(res, fallback, error) {
  return fail(res, error.status || fallback, error.message || "Billing request failed", error.code ? { code: error.code } : null);
}

const listPlans = asyncHandler(async (req, res) => {
  try {
    const includePrivate = req.query?.includePrivate === "true";
    if (includePrivate) {
      const organizationId = await resolveOrg(req, res);
      if (!organizationId) return;
      if (!isAtLeast(req.membership.role, "ADMIN")) return fail(res, 403, "Insufficient permissions");
    }
    return ok(res, { plans: await service.listPlans({ includePrivate }) });
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const getSubscription = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    return ok(res, await service.getSubscription({ organizationId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const getEntitlements = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    const { entitlements } = await service.getSubscription({ organizationId });
    return ok(res, entitlements);
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const subscribe = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.subscribe({ organizationId, ...req.body, actorUserId: req.userId });
    return created(res, result);
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const startTrial = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    const result = await service.subscribe({ organizationId, ...req.body, trial: true, actorUserId: req.userId });
    return created(res, result);
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const upgrade = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    return ok(res, await service.changePlan({ organizationId, ...req.body, direction: "upgrade", actorUserId: req.userId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const downgrade = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    return ok(res, await service.changePlan({ organizationId, ...req.body, direction: "downgrade", actorUserId: req.userId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const cancel = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    return ok(res, await service.cancelSubscription({ organizationId, ...req.body, actorUserId: req.userId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const reactivate = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    return ok(res, await service.reactivateSubscription({ organizationId, ...req.body, actorUserId: req.userId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const renew = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  try {
    return ok(res, await service.renewSubscription({ organizationId, ...req.body, actorUserId: req.userId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const dashboard = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    return ok(res, await service.getBillingDashboard({ organizationId }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const invoices = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    return ok(res, { items: await service.listInvoices({ organizationId }) });
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const payments = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    return ok(res, { items: await service.listPayments({ organizationId }) });
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const usage = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    return ok(res, await service.getUsage({ organizationId, metric: req.query?.metric, since: req.query?.since }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const recordUsage = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res);
  if (!organizationId) return;
  try {
    // Authenticated members may record usage for their own organization; the
    // engine enforces the plan limit regardless of the request payload.
    return created(res, await service.recordUsage({ organizationId, ...req.body }));
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const updatePlan = asyncHandler(async (req, res) => {
  const organizationId = await resolveOrg(req, res, { write: true });
  if (!organizationId) return;
  if (!isAtLeast(req.membership.role, "ADMIN")) return fail(res, 403, "Insufficient permissions");
  try {
    return ok(res, { plan: await service.updatePlan({ planId: req.params.id, actorUserId: req.userId, organizationId, body: req.body }) });
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

const webhook = asyncHandler(async (req, res) => {
  try {
    const signature = req.headers["x-billing-signature"] || req.headers["x-webhook-signature"] || req.headers["stripe-signature"] || req.headers["x-razorpay-signature"];
    const result = await service.handleWebhook({
      provider: req.params.provider,
      rawBody: req.rawBody,
      signature,
      body: req.body,
    });
    return ok(res, result);
  } catch (e) {
    return failFromError(res, 400, e);
  }
});

module.exports = {
  listPlans,
  getSubscription,
  getEntitlements,
  subscribe,
  startTrial,
  upgrade,
  downgrade,
  cancel,
  reactivate,
  renew,
  dashboard,
  invoices,
  payments,
  usage,
  recordUsage,
  updatePlan,
  webhook,
};
