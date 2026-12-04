const crypto = require("crypto");
const Decimal = require("decimal.js");
const prisma = require("../../lib/prisma");
const repo = require("./invoices.repository");
const { calculateItem, calculateTotals, toNumber, D, money } = require("./invoices.money");
const { encrypt, decrypt } = require("../../lib/encryption");
const { createProvider } = require("./providers/registry");

function invoiceError(message, status = 400, code = null) { const e = new Error(message); e.status = status; if (code) e.code = code; return e; }

const TRANSITIONS = {
  DRAFT: ["PENDING_APPROVAL", "CANCELLED"],
  PENDING_APPROVAL: ["ISSUED", "DRAFT", "CANCELLED"],
  ISSUED: ["PARTIALLY_PAID", "PAID", "OVERDUE", "CANCELLED"],
  PARTIALLY_PAID: ["PAID", "OVERDUE", "CANCELLED"],
  OVERDUE: ["PARTIALLY_PAID", "PAID", "CANCELLED"],
  PAID: ["REFUNDED", "PARTIALLY_PAID"],
  CANCELLED: [],
  REFUNDED: [],
};

function canTransition(from, to) { return from === to || (TRANSITIONS[from] || []).includes(to); }
function assertTransition(from, to) { if (!canTransition(from, to)) throw invoiceError(`Invalid status transition ${from} -> ${to}`, 409, "INVALID_STATUS_TRANSITION"); }

function normalizeItems(items = []) {
  return (items || []).map((item, index) => {
    const calc = calculateItem(item);
    return { id: item.id || undefined, name: String(item.name || "Item").trim(), description: item.description || null, quantity: calc.quantity, unit: item.unit || "item", unitPrice: calc.unitPrice, discountPercent: calc.discountPercent, taxPercent: calc.taxPercent, lineSubtotal: calc.lineSubtotal, lineDiscount: calc.lineDiscount, lineTax: calc.lineTax, lineTotal: calc.lineTotal, position: Number.isInteger(item.position) ? item.position : index };
  });
}
function totalsFromItems(items) { const t = calculateTotals(items); return { subtotal: t.subtotal, discountTotal: t.discountTotal, taxTotal: t.taxTotal, grandTotal: t.grandTotal }; }

function serializeInvoice(invoice) {
  if (!invoice) return invoice;
  const out = { ...invoice };
  ["subtotal","discountTotal","taxTotal","grandTotal","amountPaid","outstandingAmount"].forEach((k) => { if (out[k] !== undefined) out[k] = toNumber(out[k]); });
  out.items = (out.items || []).map((it) => ({ ...it, quantity: toNumber(it.quantity), unitPrice: toNumber(it.unitPrice), discountPercent: toNumber(it.discountPercent), taxPercent: toNumber(it.taxPercent), lineSubtotal: toNumber(it.lineSubtotal), lineDiscount: toNumber(it.lineDiscount), lineTax: toNumber(it.lineTax), lineTotal: toNumber(it.lineTotal) }));
  out.payments = (out.payments || []).map((p) => ({ ...p, amount: toNumber(p.amount) }));
  out.creditNotes = (out.creditNotes || []).map((c) => ({ ...c, amount: toNumber(c.amount) }));
  return out;
}

async function logActivity({ organizationId, invoiceId, actorUserId, type, title, detail, metadata }) {
  return repo.createActivity({ organizationId, invoiceId, actorUserId: actorUserId || null, type, title, detail: detail || null, metadata: metadata || null });
}

async function getInvoiceOrThrow(organizationId, id) {
  const invoice = await repo.findById(organizationId, id);
  if (!invoice) throw invoiceError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  return invoice;
}

function assertDraftEditable(invoice) {
  if (["ISSUED","PARTIALLY_PAID","PAID","OVERDUE","CANCELLED","REFUNDED"].includes(invoice.status)) {
    throw invoiceError("Issued or closed invoices cannot be edited directly; use credit notes or controlled adjustments", 409, "INVOICE_NOT_EDITABLE");
  }
}

async function resolveRefs(organizationId, { leadId, dealId, proposalId }) {
  let lead = null, deal = null, proposal = null;
  if (proposalId) { proposal = await prisma.proposal.findFirst({ where: { id: proposalId, organizationId, deletedAt: null }, include: { items: true } }); if (!proposal) throw invoiceError("Proposal not found", 404, "PROPOSAL_NOT_FOUND"); }
  if (dealId) { deal = await prisma.deal.findFirst({ where: { id: dealId, organizationId } }); if (!deal) throw invoiceError("Deal not found", 404, "DEAL_NOT_FOUND"); }
  if (leadId) { lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId, deletedAt: null } }); if (!lead) throw invoiceError("Lead not found", 404, "LEAD_NOT_FOUND"); }
  if (!lead && proposal?.leadId) lead = await prisma.lead.findFirst({ where: { id: proposal.leadId, organizationId, deletedAt: null } });
  if (!deal && proposal?.dealId) deal = await prisma.deal.findFirst({ where: { id: proposal.dealId, organizationId } });
  return { lead, deal, proposal };
}

function paymentSum(payments = []) {
  return payments.filter((p) => p.status === "SUCCESSFUL" || p.status === "PARTIALLY_REFUNDED").reduce((acc, p) => acc.add(D(p.amount)), D(0));
}
function refundedSum(payments = []) {
  return payments.filter((p) => p.status === "REFUNDED" || p.status === "PARTIALLY_REFUNDED").reduce((acc, p) => acc.add(D(p.metadata?.refundedAmount || 0)), D(0));
}
function effectivePaid(invoice) {
  const totalPaid = paymentSum(invoice.payments || []);
  const refunded = refundedSum(invoice.payments || []);
  return money(Decimal.max(totalPaid.sub(refunded), 0));
}

async function recalculateInvoice(organizationId, id, tx = prisma) {
  const invoice = await tx.invoice.findFirst({ where: { id, organizationId }, include: { items: true, payments: true } });
  if (!invoice) throw invoiceError("Invoice not found", 404, "INVOICE_NOT_FOUND");
  const totals = totalsFromItems(invoice.items || []);
  const paid = effectivePaid(invoice);
  const outstanding = money(Decimal.max(D(totals.grandTotal).sub(paid), 0));
  let status = invoice.status;
  if (["ISSUED","PARTIALLY_PAID","OVERDUE","PAID"].includes(status)) {
    if (paid.gte(totals.grandTotal) && D(totals.grandTotal).gt(0)) status = "PAID";
    else if (paid.gt(0)) status = invoice.dueDate && new Date(invoice.dueDate).getTime() < Date.now() ? "OVERDUE" : "PARTIALLY_PAID";
    else status = invoice.dueDate && new Date(invoice.dueDate).getTime() < Date.now() ? "OVERDUE" : "ISSUED";
  }
  return tx.invoice.update({ where: { id }, data: { ...totals, amountPaid: paid, outstandingAmount: outstanding, status, paidAt: status === "PAID" ? (invoice.paidAt || new Date()) : null }, include: repo.invoiceInclude });
}

async function createInvoice({ organizationId, userId, body }) {
  const { lead, deal, proposal } = await resolveRefs(organizationId, body);
  if (proposal && !["APPROVED","SENT","VIEWED","ACCEPTED"].includes(proposal.status)) throw invoiceError("Proposal must be approved or accepted before generating an invoice", 409, "PROPOSAL_NOT_READY");
  const sourceItems = body.items?.length ? body.items : (proposal?.items || []);
  const items = normalizeItems(sourceItems.map((i) => ({ name: i.name, description: i.description, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice, discountPercent: i.discountPercent, taxPercent: i.taxPercent, position: i.position })));
  const totals = totalsFromItems(items);
  const invoiceNumber = await repo.nextInvoiceNumber(organizationId);

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        organizationId, invoiceNumber, status: "DRAFT",
        leadId: lead?.id || body.leadId || null, dealId: deal?.id || body.dealId || null, proposalId: proposal?.id || body.proposalId || null,
        customerName: body.customerName || proposal?.customerName || lead?.fullName || [lead?.firstName, lead?.lastName].filter(Boolean).join(" ") || null,
        customerEmail: body.customerEmail || proposal?.customerEmail || lead?.email || null,
        customerCompany: body.customerCompany || proposal?.customerCompany || lead?.companyName || deal?.name || null,
        billingAddress: body.billingAddress || proposal?.customerAddress || lead?.address || null,
        taxInformation: body.taxInformation || null,
        invoiceDate: body.invoiceDate ? new Date(body.invoiceDate) : new Date(),
        dueDate: body.dueDate ? new Date(body.dueDate) : null,
        currency: (body.currency || proposal?.currency || deal?.currency || "USD").toUpperCase(),
        notes: body.notes || null, paymentTerms: body.paymentTerms || proposal?.paymentTerms || null,
        ...totals, amountPaid: money(0), outstandingAmount: totals.grandTotal,
        createdById: userId, updatedById: userId,
        items: { create: items.map(({ id, ...i }) => ({ ...i, organizationId })) },
      },
      include: repo.invoiceInclude,
    });
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId: created.id, actorUserId: userId, type: "CREATED", title: "Invoice created", detail: created.invoiceNumber } });
    return created;
  });
  return serializeInvoice(invoice);
}

async function listInvoices({ organizationId, query }) {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.q) where.OR = [{ invoiceNumber: { contains: query.q, mode: "insensitive" } }, { customerName: { contains: query.q, mode: "insensitive" } }, { customerCompany: { contains: query.q, mode: "insensitive" } }];
  if (query.overdue === "true") { where.status = { in: ["ISSUED","PARTIALLY_PAID","OVERDUE"] }; where.dueDate = { lt: new Date() }; }
  const items = await repo.list(organizationId, where, 100);
  return items.map(serializeInvoice);
}

async function getInvoice({ organizationId, id }) { return serializeInvoice(await getInvoiceOrThrow(organizationId, id)); }

async function updateInvoice({ organizationId, userId, id, body }) {
  const existing = await getInvoiceOrThrow(organizationId, id);
  assertDraftEditable(existing);
  const { lead, deal, proposal } = await resolveRefs(organizationId, { leadId: body.leadId !== undefined ? body.leadId : existing.leadId, dealId: body.dealId !== undefined ? body.dealId : existing.dealId, proposalId: body.proposalId !== undefined ? body.proposalId : existing.proposalId });
  const data = { updatedById: userId };
  for (const f of ["customerName","customerEmail","customerCompany","billingAddress","taxInformation","notes","paymentTerms","currency"]) if (body[f] !== undefined) data[f] = f === "currency" ? String(body[f]).toUpperCase() : body[f];
  if (body.invoiceDate !== undefined) data.invoiceDate = body.invoiceDate ? new Date(body.invoiceDate) : existing.invoiceDate;
  if (body.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (body.leadId !== undefined) data.leadId = lead?.id || null;
  if (body.dealId !== undefined) data.dealId = deal?.id || null;
  if (body.proposalId !== undefined) data.proposalId = proposal?.id || null;

  const result = await prisma.$transaction(async (tx) => {
    if (Array.isArray(body.items)) {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: id, organizationId } });
      const items = normalizeItems(body.items);
      if (items.length) await tx.invoiceItem.createMany({ data: items.map(({ id: _i, ...i }) => ({ ...i, organizationId, invoiceId: id })) });
      Object.assign(data, totalsFromItems(items));
      data.outstandingAmount = data.grandTotal;
      data.amountPaid = money(0);
    }
    const updated = await tx.invoice.update({ where: { id }, data, include: repo.invoiceInclude });
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId: id, actorUserId: userId, type: "UPDATED", title: "Invoice updated", detail: updated.invoiceNumber } });
    return updated;
  });
  return serializeInvoice(result);
}

async function approveInvoice({ organizationId, userId, id }) {
  const invoice = await getInvoiceOrThrow(organizationId, id);
  if (!["DRAFT", "PENDING_APPROVAL"].includes(invoice.status)) throw invoiceError(`Cannot approve invoice in ${invoice.status}`, 409, "INVALID_STATUS_TRANSITION");
  const updated = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.update({ where: { id }, data: { status: "PENDING_APPROVAL", approvedById: userId, updatedById: userId }, include: repo.invoiceInclude });
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId: id, actorUserId: userId, type: "APPROVED", title: "Invoice approved", detail: "Invoice moved to pending approval / approved state" } });
    return inv;
  });
  return serializeInvoice(updated);
}

async function issueInvoice({ organizationId, userId, id }) {
  const invoice = await getInvoiceOrThrow(organizationId, id);
  if (!["DRAFT","PENDING_APPROVAL"].includes(invoice.status)) throw invoiceError(`Cannot issue invoice in ${invoice.status}`, 409, "INVALID_STATUS_TRANSITION");
  if (invoice.status === "DRAFT") throw invoiceError("Invoice must be approved before issuing", 409, "APPROVAL_REQUIRED");
  const updated = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.update({ where: { id }, data: { status: "ISSUED", issuedAt: new Date(), updatedById: userId }, include: repo.invoiceInclude });
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId: id, actorUserId: userId, type: "ISSUED", title: "Invoice issued", detail: `Issued to ${inv.customerEmail || inv.customerName || "customer"}`, metadata: { snapshot: { grandTotal: String(inv.grandTotal), currency: inv.currency, status: "ISSUED" } } } });
    return inv;
  });
  return serializeInvoice(updated);
}

async function recordPayment({ organizationId, userId, id, body }) {
  const invoice = await getInvoiceOrThrow(organizationId, id);
  if (["DRAFT","PENDING_APPROVAL","CANCELLED"].includes(invoice.status)) throw invoiceError("Invoice must be issued before recording payments", 409, "INVOICE_NOT_ISSUED");
  const amount = money(body.amount);
  if (amount.lte(0)) throw invoiceError("Payment amount must be positive", 400, "INVALID_AMOUNT");
  const currency = String(body.currency || invoice.currency || "USD").toUpperCase();
  if (currency !== String(invoice.currency).toUpperCase()) throw invoiceError("Payment currency must match invoice currency", 400, "CURRENCY_MISMATCH");
  const outstanding = money(invoice.outstandingAmount);
  if (amount.gt(outstanding)) throw invoiceError("Overpayment is not supported", 400, "OVERPAYMENT_NOT_ALLOWED");

  if (body.transactionId) {
    const dup = await prisma.invoicePayment.findFirst({ where: { organizationId, invoiceId: id, transactionId: body.transactionId, status: { in: ["SUCCESSFUL","PENDING","PARTIALLY_REFUNDED"] } } });
    if (dup) throw invoiceError("Duplicate payment transaction", 409, "DUPLICATE_PAYMENT");
  }

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.invoicePayment.create({
      data: { organizationId, invoiceId: id, recordedById: userId, amount, currency, paymentDate: body.paymentDate ? new Date(body.paymentDate) : new Date(), method: body.method, reference: body.reference || null, transactionId: body.transactionId || null, status: "SUCCESSFUL", notes: body.notes || null, provider: body.provider || "manual", metadata: { manual: !body.provider || body.provider === "manual" } },
    });
    await tx.paymentTransaction.create({ data: { organizationId, invoiceId: id, invoicePaymentId: payment.id, provider: body.provider || "manual", providerRef: body.transactionId || null, idempotencyKey: body.transactionId ? `manual:${body.transactionId}` : null, status: "SUCCESSFUL", amount, currency, signatureVerified: false, metadata: { source: "manual_record" } } }).catch(() => null);
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId: id, actorUserId: userId, type: "PAYMENT_RECORDED", title: "Payment recorded", detail: `${currency} ${amount.toFixed(2)} via ${body.method}`, metadata: { paymentId: payment.id } } });
    const updated = await recalculateInvoice(organizationId, id, tx);
    if (updated.status === "PAID") await tx.invoiceActivity.create({ data: { organizationId, invoiceId: id, actorUserId: userId, type: "PAID", title: "Invoice paid in full", detail: updated.invoiceNumber } });
    return { payment, invoice: updated };
  });
  return { payment: { ...result.payment, amount: toNumber(result.payment.amount) }, invoice: serializeInvoice(result.invoice) };
}

async function listPayments({ organizationId, query }) {
  const where = {};
  if (query.status) where.status = query.status;
  if (query.invoiceId) where.invoiceId = query.invoiceId;
  const items = await repo.listPayments(organizationId, where);
  return items.map((p) => ({ ...p, amount: toNumber(p.amount) }));
}

async function getInvoicePayments({ organizationId, id }) {
  await getInvoiceOrThrow(organizationId, id);
  const items = await repo.listPayments(organizationId, { invoiceId: id });
  return items.map((p) => ({ ...p, amount: toNumber(p.amount) }));
}

async function refundPayment({ organizationId, userId, id, body }) {
  const payment = await repo.findPayment(organizationId, id);
  if (!payment) throw invoiceError("Payment not found", 404, "PAYMENT_NOT_FOUND");
  if (!["SUCCESSFUL","PARTIALLY_REFUNDED"].includes(payment.status)) throw invoiceError("Only successful payments can be refunded", 409, "INVALID_PAYMENT_STATUS");
  const amount = money(body.amount);
  if (amount.lte(0)) throw invoiceError("Refund amount must be positive", 400, "INVALID_AMOUNT");
  const alreadyRefunded = money(payment.metadata?.refundedAmount || 0);
  const refundable = money(D(payment.amount).sub(alreadyRefunded));
  if (amount.gt(refundable)) throw invoiceError("Refund exceeds refundable amount", 400, "REFUND_TOO_LARGE");

  const result = await prisma.$transaction(async (tx) => {
    const newRefunded = money(alreadyRefunded.add(amount));
    const status = newRefunded.gte(money(payment.amount)) ? "REFUNDED" : "PARTIALLY_REFUNDED";
    const updatedPayment = await tx.invoicePayment.update({ where: { id: payment.id }, data: { status, metadata: { ...(payment.metadata || {}), refundedAmount: toNumber(newRefunded), lastRefundAt: (body.refundDate ? new Date(body.refundDate) : new Date()).toISOString(), reason: body.reason || null } } });
    const creditNoteNumber = await repo.nextCreditNoteNumber(organizationId, tx);
    await tx.invoiceCreditNote.create({ data: { organizationId, invoiceId: payment.invoiceId, creditNoteNumber, status: "ISSUED", amount, currency: payment.currency, reason: body.reason || null, issuedAt: new Date(), createdById: userId, metadata: { paymentId: payment.id } } });
    await tx.paymentTransaction.create({ data: { organizationId, invoiceId: payment.invoiceId, invoicePaymentId: payment.id, provider: payment.provider || "manual", providerRef: payment.transactionId || null, status: "REFUNDED", amount, currency: payment.currency, signatureVerified: false, metadata: { refund: true, reason: body.reason || null } } });
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId: payment.invoiceId, actorUserId: userId, type: "PAYMENT_REFUNDED", title: "Payment refunded", detail: `${payment.currency} ${amount.toFixed(2)} refunded`, metadata: { paymentId: payment.id } } });
    const inv = await recalculateInvoice(organizationId, payment.invoiceId, tx);
    let finalInv = inv;
    if (money(inv.amountPaid).lte(0) && D(inv.grandTotal).gt(0) && status === "REFUNDED") {
      finalInv = await tx.invoice.update({ where: { id: inv.id }, data: { status: "REFUNDED" }, include: repo.invoiceInclude });
    }
    return { payment: updatedPayment, invoice: finalInv };
  });
  return { payment: { ...result.payment, amount: toNumber(result.payment.amount), refundedAmount: toNumber(result.payment.metadata?.refundedAmount || 0) }, invoice: serializeInvoice(result.invoice) };
}

async function listOverdue({ organizationId }) {
  const items = await repo.list(organizationId, { status: { in: ["ISSUED","PARTIALLY_PAID","OVERDUE"] }, dueDate: { lt: new Date() } }, 200);
  // ensure statuses are marked overdue
  for (const inv of items) { if (inv.status !== "OVERDUE" && inv.dueDate && new Date(inv.dueDate) < new Date()) { await prisma.invoice.update({ where: { id: inv.id }, data: { status: "OVERDUE" } }).catch(() => {}); inv.status = "OVERDUE"; } }
  return items.map(serializeInvoice);
}

async function getActivities({ organizationId, id }) { await getInvoiceOrThrow(organizationId, id); return repo.listActivities(organizationId, id); }

async function exportPdf({ organizationId, userId, id }) {
  const invoice = await getInvoiceOrThrow(organizationId, id);
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  const { renderInvoicePdf } = require("./pdf/invoices.pdf");
  const pdf = await renderInvoicePdf({ invoice: serializeInvoice(invoice), organization: org });
  await logActivity({ organizationId, invoiceId: id, actorUserId: userId, type: "EXPORTED_PDF", title: "Invoice PDF exported" });
  return pdf;
}

async function listProviderConfigs({ organizationId }) {
  const items = await repo.listProviderConfigs(organizationId);
  return items.map((c) => ({ ...c, secretEncrypted: undefined, webhookSecretEncrypted: undefined, hasSecret: Boolean(c.secretEncrypted), hasWebhookSecret: Boolean(c.webhookSecretEncrypted) }));
}

async function saveProviderConfig({ organizationId, userId, body }) {
  const data = {
    isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    testMode: body.testMode !== undefined ? Boolean(body.testMode) : true,
    config: body.config || {},
    createdById: userId,
  };
  if (body.secret !== undefined) data.secretEncrypted = encrypt(body.secret);
  if (body.webhookSecret !== undefined) data.webhookSecretEncrypted = encrypt(body.webhookSecret);
  const saved = await repo.upsertProviderConfig(organizationId, String(body.provider).toLowerCase(), body.name, data);
  return { ...saved, secretEncrypted: undefined, webhookSecretEncrypted: undefined, hasSecret: Boolean(saved.secretEncrypted), hasWebhookSecret: Boolean(saved.webhookSecretEncrypted) };
}

async function handleWebhook({ organizationId, provider, rawBody, signature, payload, idempotencyKey }) {
  const providerKey = String(provider || "").toLowerCase();
  const config = await repo.findProviderConfig(organizationId, providerKey);
  const secret = config?.webhookSecretEncrypted ? decrypt(config.webhookSecretEncrypted) : null;
  const adapter = createProvider(providerKey, { webhookSecret: secret, ...(config?.config || {}) });
  const verification = await adapter.verifyWebhook({ rawBody, signature, secret, payload });
  if (!verification.verified) throw invoiceError(verification.reason || "Invalid webhook signature", 401, "INVALID_WEBHOOK_SIGNATURE");

  const normalized = adapter.normalizeWebhook(payload) || {};
  const webhookEventId = normalized.webhookEventId || payload?.id || null;
  const idem = idempotencyKey || webhookEventId || normalized.providerRef || null;
  if (webhookEventId) {
    const existing = await repo.findTransactionByWebhook(organizationId, providerKey, webhookEventId);
    if (existing) return { duplicate: true, transaction: existing };
  }
  if (idem) {
    const existing = await repo.findTransactionByIdempotency(organizationId, providerKey, idem);
    if (existing) return { duplicate: true, transaction: existing };
  }

  const invoiceId = normalized.invoiceId || payload?.invoiceId || payload?.invoice_id || payload?.notes?.invoiceId || null;
  if (!invoiceId) throw invoiceError("Webhook missing invoice reference", 400, "WEBHOOK_MISSING_INVOICE");
  const invoice = await getInvoiceOrThrow(organizationId, invoiceId);
  const amount = money(normalized.amount != null ? normalized.amount : payload?.amount || 0);
  const currency = String(normalized.currency || payload?.currency || invoice.currency).toUpperCase();
  if (currency !== String(invoice.currency).toUpperCase()) throw invoiceError("Currency mismatch", 400, "CURRENCY_MISMATCH");

  const statusMap = { captured: "SUCCESSFUL", paid: "SUCCESSFUL", success: "SUCCESSFUL", successful: "SUCCESSFUL", failed: "FAILED", refunded: "REFUNDED", partial_refund: "PARTIALLY_REFUNDED" };
  const txStatus = statusMap[String(normalized.status || "").toLowerCase()] || "PENDING";
  if (txStatus !== "SUCCESSFUL") {
    const tx = await repo.createTransaction({ organizationId, invoiceId, provider: providerKey, providerRef: normalized.providerRef || null, idempotencyKey: idem, webhookEventId, status: txStatus, amount, currency, signatureVerified: true, rawPayloadHash: crypto.createHash("sha256").update(rawBody || JSON.stringify(payload || {})).digest("hex"), metadata: normalized.metadata || {} });
    return { duplicate: false, processed: false, transaction: tx };
  }

  if (amount.lte(0)) throw invoiceError("Invalid webhook amount", 400, "INVALID_AMOUNT");
  const outstanding = money(invoice.outstandingAmount);
  if (amount.gt(outstanding)) throw invoiceError("Overpayment not supported", 400, "OVERPAYMENT_NOT_ALLOWED");

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.invoicePayment.create({ data: { organizationId, invoiceId, recordedById: null, amount, currency, paymentDate: new Date(), method: "ONLINE_PROVIDER", reference: normalized.providerRef || null, transactionId: normalized.providerRef || null, status: "SUCCESSFUL", notes: "Recorded from verified webhook", provider: providerKey, metadata: { webhook: true } } });
    const transaction = await tx.paymentTransaction.create({ data: { organizationId, invoiceId, invoicePaymentId: payment.id, provider: providerKey, providerRef: normalized.providerRef || null, idempotencyKey: idem, webhookEventId, status: "SUCCESSFUL", amount, currency, signatureVerified: true, rawPayloadHash: crypto.createHash("sha256").update(rawBody || JSON.stringify(payload || {})).digest("hex"), metadata: normalized.metadata || {} } });
    await tx.invoiceActivity.create({ data: { organizationId, invoiceId, type: "PAYMENT_WEBHOOK_RECORDED", title: "Payment recorded from verified webhook", detail: `${providerKey} ${normalized.providerRef || ""}`, metadata: { paymentId: payment.id, transactionId: transaction.id } } });
    const updated = await recalculateInvoice(organizationId, invoiceId, tx);
    return { payment, transaction, invoice: updated };
  });
  return { duplicate: false, processed: true, ...result, invoice: serializeInvoice(result.invoice) };
}

module.exports = { createInvoice, listInvoices, getInvoice, updateInvoice, approveInvoice, issueInvoice, recordPayment, listPayments, getInvoicePayments, refundPayment, listOverdue, getActivities, exportPdf, listProviderConfigs, saveProviderConfig, handleWebhook, serializeInvoice };
