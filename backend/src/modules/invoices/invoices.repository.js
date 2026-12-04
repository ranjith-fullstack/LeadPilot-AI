const prisma = require("../../lib/prisma");

const invoiceInclude = {
  lead: { select: { id: true, fullName: true, firstName: true, lastName: true, email: true, companyName: true } },
  deal: { select: { id: true, name: true, value: true, currency: true } },
  proposal: { select: { id: true, proposalNumber: true, title: true, status: true } },
  createdBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  updatedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  approvedBy: { select: { id: true, firstName: true, lastName: true, email: true } },
  items: { orderBy: { position: "asc" } },
  payments: { orderBy: { createdAt: "desc" } },
  creditNotes: { orderBy: { createdAt: "desc" } },
  _count: { select: { activities: true, payments: true, reminders: true } },
};

async function nextInvoiceNumber(organizationId, tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const last = await tx.invoice.findFirst({ where: { organizationId, invoiceNumber: { startsWith: prefix } }, orderBy: { invoiceNumber: "desc" }, select: { invoiceNumber: true } });
  const seq = last ? Number(String(last.invoiceNumber).slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(Number.isFinite(seq) ? seq : 1).padStart(4, "0")}`;
}
async function nextCreditNoteNumber(organizationId, tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `CN-${year}-`;
  const last = await tx.invoiceCreditNote.findFirst({ where: { organizationId, creditNoteNumber: { startsWith: prefix } }, orderBy: { creditNoteNumber: "desc" }, select: { creditNoteNumber: true } });
  const seq = last ? Number(String(last.creditNoteNumber).slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(Number.isFinite(seq) ? seq : 1).padStart(4, "0")}`;
}

function findById(organizationId, id) { return prisma.invoice.findFirst({ where: { id, organizationId, deletedAt: null }, include: invoiceInclude }); }
function list(organizationId, where = {}, take = 25) { return prisma.invoice.findMany({ where: { organizationId, deletedAt: null, ...where }, include: { lead: { select: { id: true, fullName: true, companyName: true, email: true } }, deal: { select: { id: true, name: true } }, proposal: { select: { id: true, proposalNumber: true } }, _count: { select: { payments: true, items: true } } }, orderBy: { createdAt: "desc" }, take }); }
function create(data) { return prisma.invoice.create({ data, include: invoiceInclude }); }
function update(id, data) { return prisma.invoice.update({ where: { id }, data, include: invoiceInclude }); }
function createActivity(data) { return prisma.invoiceActivity.create({ data }); }
function listActivities(organizationId, invoiceId) { return prisma.invoiceActivity.findMany({ where: { organizationId, invoiceId }, include: { actor: { select: { id: true, firstName: true, lastName: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 100 }); }
function createPayment(data) { return prisma.invoicePayment.create({ data }); }
function findPayment(organizationId, id) { return prisma.invoicePayment.findFirst({ where: { id, organizationId }, include: { invoice: true } }); }
function listPayments(organizationId, where = {}) { return prisma.invoicePayment.findMany({ where: { organizationId, ...where }, include: { invoice: { select: { id: true, invoiceNumber: true, customerName: true, currency: true } }, recordedBy: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { createdAt: "desc" }, take: 200 }); }
function createTransaction(data) { return prisma.paymentTransaction.create({ data }); }
function findTransactionByIdempotency(organizationId, provider, idempotencyKey) { return prisma.paymentTransaction.findFirst({ where: { organizationId, provider, idempotencyKey } }); }
function findTransactionByWebhook(organizationId, provider, webhookEventId) { return prisma.paymentTransaction.findFirst({ where: { organizationId, provider, webhookEventId } }); }
function updatePayment(id, data) { return prisma.invoicePayment.update({ where: { id }, data }); }
function listProviderConfigs(organizationId) { return prisma.paymentProviderConfig.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } }); }
function upsertProviderConfig(organizationId, provider, name, data) { return prisma.paymentProviderConfig.upsert({ where: { organizationId_provider_name: { organizationId, provider, name } }, create: { organizationId, provider, name, ...data }, update: data }); }
function findProviderConfig(organizationId, provider) { return prisma.paymentProviderConfig.findFirst({ where: { organizationId, provider, isActive: true }, orderBy: { updatedAt: "desc" } }); }

module.exports = { invoiceInclude, nextInvoiceNumber, nextCreditNoteNumber, findById, list, create, update, createActivity, listActivities, createPayment, findPayment, listPayments, createTransaction, findTransactionByIdempotency, findTransactionByWebhook, updatePayment, listProviderConfigs, upsertProviderConfig, findProviderConfig };
