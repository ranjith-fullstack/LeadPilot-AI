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

const sectionSchema = z.object({
  id: uuid.optional(),
  key: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  content: z.string().max(20000).optional().nullable(),
  position: z.coerce.number().int().min(0).optional(),
  visible: z.boolean().optional(),
  isCustom: z.boolean().optional(),
  metadata: z.record(z.any()).optional().nullable(),
});

const proposalPayload = {
  title: z.string().trim().min(1).max(200).optional(),
  type: z.string().trim().max(80).optional(),
  leadId: uuid.optional().nullable(),
  dealId: uuid.optional().nullable(),
  templateId: uuid.optional().nullable(),
  customerName: z.string().trim().max(200).optional().nullable(),
  customerEmail: z.string().trim().email().max(320).optional().nullable().or(z.literal("")),
  customerCompany: z.string().trim().max(200).optional().nullable(),
  customerAddress: z.string().trim().max(2000).optional().nullable(),
  customerPhone: z.string().trim().max(80).optional().nullable(),
  projectDescription: z.string().max(10000).optional().nullable(),
  requirements: z.string().max(10000).optional().nullable(),
  scopeOfWork: z.string().max(10000).optional().nullable(),
  deliverables: z.any().optional().nullable(),
  technologies: z.any().optional().nullable(),
  timeline: z.any().optional().nullable(),
  paymentTerms: z.string().max(5000).optional().nullable(),
  termsAndConditions: z.string().max(10000).optional().nullable(),
  notes: z.string().max(10000).optional().nullable(),
  assumptions: z.string().max(10000).optional().nullable(),
  exclusions: z.string().max(10000).optional().nullable(),
  currency: z.string().trim().min(3).max(3).optional(),
  issueDate: z.string().datetime().optional().nullable(),
  validUntil: z.string().datetime().optional().nullable(),
  items: z.array(itemSchema).max(200).optional(),
  sections: z.array(sectionSchema).max(100).optional(),
};

const createProposalSchema = z.object({
  body: orgBody.extend({
    ...proposalPayload,
    title: z.string().trim().min(1).max(200),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

const updateProposalSchema = z.object({
  params: z.object({ id: uuid }),
  body: orgBody.extend(proposalPayload).extend({
    status: z.enum(["DRAFT", "INTERNAL_REVIEW", "APPROVED", "SENT", "VIEWED", "ACCEPTED", "REJECTED", "EXPIRED"]).optional(),
  }),
  query: z.any().optional(),
});

const listProposalsSchema = z.object({
  query: orgQuery.extend({
    status: z.string().optional(),
    type: z.string().optional(),
    q: z.string().optional(),
    leadId: uuid.optional(),
    dealId: uuid.optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    cursor: z.string().optional(),
  }),
  body: z.any().optional(),
  params: z.any().optional(),
});

const generateSchema = z.object({
  params: z.object({ id: uuid }),
  body: orgBody.extend({
    prompt: z.string().max(4000).optional(),
    regenerate: z.boolean().optional(),
  }),
  query: z.any().optional(),
});

const shareSchema = z.object({
  params: z.object({ id: uuid }),
  body: orgBody.extend({
    expiresInDays: z.coerce.number().int().min(1).max(90).optional(),
  }),
  query: z.any().optional(),
});

const simpleActionSchema = z.object({
  params: z.object({ id: uuid }),
  body: orgBody.extend({ comment: z.string().max(2000).optional() }),
  query: z.any().optional(),
});

const templateSchema = z.object({
  body: orgBody.extend({
    name: z.string().trim().min(1).max(200),
    type: z.string().trim().max(80).optional(),
    description: z.string().max(2000).optional().nullable(),
    sections: z.any().optional(),
    defaultTerms: z.string().max(10000).optional().nullable(),
    defaultPaymentTerms: z.string().max(5000).optional().nullable(),
    defaultCurrency: z.string().trim().min(3).max(3).optional(),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

module.exports = {
  createProposalSchema,
  updateProposalSchema,
  listProposalsSchema,
  generateSchema,
  shareSchema,
  simpleActionSchema,
  idParams,
  templateSchema,
};
