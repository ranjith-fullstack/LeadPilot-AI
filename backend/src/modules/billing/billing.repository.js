const prisma = require("../../lib/prisma");

const planInclude = { features: { orderBy: { sortOrder: "asc" } } };
const subscriptionInclude = {
  plan: { include: planInclude },
  organization: { select: { id: true, name: true, slug: true, timezone: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
};

function listPlans({ publicOnly = true } = {}) {
  return prisma.subscriptionPlan.findMany({
    where: { isActive: true, ...(publicOnly ? { isPublic: true } : {}) },
    include: planInclude,
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
}
function findPlanByCode(code) {
  return prisma.subscriptionPlan.findUnique({ where: { code: String(code).toUpperCase() }, include: planInclude });
}
function findPlanById(id) {
  return prisma.subscriptionPlan.findUnique({ where: { id }, include: planInclude });
}
function countPlans() { return prisma.subscriptionPlan.count(); }
function createPlan(data) { return prisma.subscriptionPlan.create({ data, include: planInclude }); }
function updatePlan(id, data) { return prisma.subscriptionPlan.update({ where: { id }, data, include: planInclude }); }
function createFeature(data) { return prisma.subscriptionFeature.create({ data }); }
function deleteFeatures(planId, tx = prisma) { return tx.subscriptionFeature.deleteMany({ where: { planId } }); }

function findSubscription(organizationId) {
  return prisma.organizationSubscription.findUnique({ where: { organizationId }, include: subscriptionInclude });
}
function updateSubscription(id, data) {
  return prisma.organizationSubscription.update({ where: { id }, data, include: subscriptionInclude });
}
function createSubscription(data) {
  return prisma.organizationSubscription.create({ data, include: subscriptionInclude });
}
function countSubscriptions(where = {}) { return prisma.organizationSubscription.count({ where }); }

function nextInvoiceNumber(organizationId, tx = prisma) {
  const year = new Date().getUTCFullYear();
  const prefix = `SUB-${year}-`;
  return tx.subscriptionInvoice
    .findFirst({ where: { organizationId, invoiceNumber: { startsWith: prefix } }, orderBy: { invoiceNumber: "desc" }, select: { invoiceNumber: true } })
    .then((last) => {
      const seq = last ? Number(String(last.invoiceNumber).slice(prefix.length)) + 1 : 1;
      return `${prefix}${String(Number.isFinite(seq) ? seq : 1).padStart(4, "0")}`;
    });
}

function listInvoices(organizationId, where = {}) {
  return prisma.subscriptionInvoice.findMany({ where: { organizationId, ...where }, orderBy: { createdAt: "desc" }, take: 200 });
}
function findInvoice(organizationId, id) {
  return prisma.subscriptionInvoice.findFirst({ where: { id, organizationId }, include: { payments: { orderBy: { createdAt: "desc" } } } });
}
function createInvoice(data) { return prisma.subscriptionInvoice.create({ data }); }
function updateInvoice(id, data) { return prisma.subscriptionInvoice.update({ where: { id }, data }); }

function listPayments(organizationId, where = {}) {
  return prisma.subscriptionPayment.findMany({ where: { organizationId, ...where }, include: { invoice: { select: { id: true, invoiceNumber: true, status: true } } }, orderBy: { createdAt: "desc" }, take: 200 });
}
function findPaymentByIdempotency(organizationId, provider, idempotencyKey) {
  if (!idempotencyKey) return Promise.resolve(null);
  return prisma.subscriptionPayment.findFirst({ where: { organizationId, provider, idempotencyKey } });
}
function findPaymentByProviderId(organizationId, provider, providerPaymentId) {
  if (!providerPaymentId) return Promise.resolve(null);
  return prisma.subscriptionPayment.findFirst({ where: { organizationId, provider, providerPaymentId } });
}
function createPayment(data) { return prisma.subscriptionPayment.create({ data }); }
function updatePayment(id, data) { return prisma.subscriptionPayment.update({ where: { id }, data }); }

function getCounter(organizationId, metric, periodKey, tx = prisma) {
  return tx.usageCounter.findUnique({ where: { organizationId_metric_periodKey: { organizationId, metric, periodKey } } });
}
function listCounters(organizationId, periodKey) {
  return prisma.usageCounter.findMany({ where: { organizationId, periodKey } });
}
function listUsageRecords(organizationId, { metric, since } = {}) {
  return prisma.usageRecord.findMany({
    where: { organizationId, ...(metric ? { metric } : {}), ...(since ? { recordedAt: { gte: since } } : {}) },
    orderBy: { recordedAt: "desc" },
    take: 1000,
  });
}

function createEvent(data, tx = prisma) {
  return tx.subscriptionEvent.create({ data });
}
function findEventByIdempotency(organizationId, idempotencyKey) {
  if (!idempotencyKey) return Promise.resolve(null);
  return prisma.subscriptionEvent.findFirst({ where: { organizationId, idempotencyKey } });
}
function listEvents(organizationId, take = 100) {
  return prisma.subscriptionEvent.findMany({ where: { organizationId }, include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } }, orderBy: { createdAt: "desc" }, take });
}

function findProviderConfig(organizationId, provider) {
  return prisma.paymentProviderConfig.findFirst({ where: { organizationId, provider, isActive: true }, orderBy: { updatedAt: "desc" } });
}

module.exports = {
  prisma,
  planInclude, subscriptionInclude,
  listPlans, findPlanByCode, findPlanById, countPlans, createPlan, updatePlan, createFeature, deleteFeatures,
  findSubscription, updateSubscription, createSubscription, countSubscriptions,
  nextInvoiceNumber, listInvoices, findInvoice, createInvoice, updateInvoice,
  listPayments, findPaymentByIdempotency, findPaymentByProviderId, createPayment, updatePayment,
  getCounter, listCounters, listUsageRecords,
  createEvent, findEventByIdempotency, listEvents, findProviderConfig,
};
