const { z } = require("zod");
const uuid = z.string().uuid();
const orgBody = z.object({ organizationId: uuid });
const orgQuery = z.object({ organizationId: uuid });
const idParams = z.object({ params: z.object({ id: uuid }), query: orgQuery, body: z.any().optional() });
const money = z.coerce.number().finite();
const percent = z.coerce.number().min(0).max(100);
const qty = z.coerce.number().positive().max(1000000);

const itemSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().nullable(),
  quantity: qty.default(1),
  unit: z.string().trim().max(50).optional().nullable(),
  unitPrice: money.default(0),
  discountPercent: percent.default(0),
  taxPercent: percent.default(0),
  position: z.coerce.number().int().min(0).optional(),
});

const invoicePayload = {
  title: z.string().trim().max(200).optional(),
  leadId: uuid.optional().nullable(),
  dealId: uuid.optional().nullable(),
  proposalId: uuid.optional().nullable(),
  customerName: z.string().trim().max(200).optional().nullable(),
  customerEmail: z.string().trim().email().max(320).optional().nullable().or(z.literal("")),
  customerCompany: z.string().trim().max(200).optional().nullable(),
  billingAddress: z.string().trim().max(2000).optional().nullable(),
  taxInformation: z.string().trim().max(2000).optional().nullable(),
  invoiceDate: z.string().datetime().optional().nullable(),
  dueDate: z.string().datetime().optional().nullable(),
  currency: z.string().trim().min(3).max(3).optional(),
  notes: z.string().max(10000).optional().nullable(),
  paymentTerms: z.string().max(5000).optional().nullable(),
  items: z.array(itemSchema).max(200).optional(),
};

const createInvoiceSchema = z.object({ body: orgBody.extend(invoicePayload), query: z.any().optional(), params: z.any().optional() });
const updateInvoiceSchema = z.object({ params: z.object({ id: uuid }), body: orgBody.extend(invoicePayload), query: z.any().optional() });
const listInvoicesSchema = z.object({ query: orgQuery.extend({ status: z.string().optional(), q: z.string().optional(), overdue: z.string().optional() }), body: z.any().optional(), params: z.any().optional() });
const simpleSchema = z.object({ params: z.object({ id: uuid }), body: orgBody.extend({ comment: z.string().max(2000).optional() }), query: z.any().optional() });
const paymentSchema = z.object({ params: z.object({ id: uuid }), body: orgBody.extend({ amount: money, currency: z.string().trim().min(3).max(3).optional(), paymentDate: z.string().datetime().optional(), method: z.string().trim().min(1).max(80), reference: z.string().trim().max(200).optional().nullable(), transactionId: z.string().trim().max(200).optional().nullable(), notes: z.string().max(2000).optional().nullable(), provider: z.string().trim().max(80).optional().nullable() }), query: z.any().optional() });
const refundSchema = z.object({ params: z.object({ id: uuid }), body: orgBody.extend({ amount: money, reason: z.string().max(2000).optional().nullable(), refundDate: z.string().datetime().optional() }), query: z.any().optional() });
const listPaymentsSchema = z.object({ query: orgQuery.extend({ status: z.string().optional(), invoiceId: uuid.optional() }), body: z.any().optional(), params: z.any().optional() });
const providerConfigSchema = z.object({ body: orgBody.extend({ provider: z.string().trim().min(1).max(80), name: z.string().trim().min(1).max(120), isActive: z.boolean().optional(), testMode: z.boolean().optional(), config: z.record(z.any()).optional(), secret: z.string().max(4000).optional().nullable(), webhookSecret: z.string().max(4000).optional().nullable() }), query: z.any().optional(), params: z.any().optional() });

module.exports = { createInvoiceSchema, updateInvoiceSchema, listInvoicesSchema, simpleSchema, idParams, paymentSchema, refundSchema, listPaymentsSchema, providerConfigSchema };
