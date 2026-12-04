const { z } = require("zod");
const uuid = z.string().uuid();
const orgQuery = z.object({ organizationId: uuid.optional() }).passthrough();
const orgBody = z.object({ organizationId: uuid.optional() }).passthrough();

const interval = z.enum(["MONTHLY", "ANNUAL"]).optional();
const planRef = {
  planCode: z.string().trim().min(1).max(60).optional(),
  planId: uuid.optional(),
};

const subscribeSchema = z.object({
  body: orgBody.extend({
    ...planRef,
    billingInterval: interval,
    trial: z.boolean().optional(),
    provider: z.string().trim().min(1).max(60).optional(),
    confirm: z.boolean().optional(),
    simulatePayment: z.boolean().optional(),
    method: z.string().trim().max(80).optional().nullable(),
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

const changePlanSchema = z.object({
  body: orgBody.extend({
    ...planRef,
    direction: z.enum(["upgrade", "downgrade"]).optional(),
    billingInterval: interval,
    confirm: z.boolean().optional(),
    immediate: z.boolean().optional(),
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

const cancelSchema = z.object({
  body: orgBody.extend({
    immediate: z.boolean().optional(),
    reason: z.string().trim().max(1000).optional().nullable(),
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

const simpleSchema = z.object({
  body: orgBody.extend({
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
    simulatePayment: z.boolean().optional(),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

const listSchema = z.object({
  query: orgQuery,
  body: z.any().optional(),
  params: z.any().optional(),
});

const usageSchema = z.object({
  query: orgQuery.extend({
    metric: z.string().trim().max(60).optional(),
    since: z.string().datetime().optional(),
  }),
  body: z.any().optional(),
  params: z.any().optional(),
});

const usageRecordSchema = z.object({
  body: orgBody.extend({
    metric: z.string().trim().min(1).max(60),
    quantity: z.coerce.number().int().min(-1000000).max(1000000),
    source: z.string().trim().max(120).optional(),
    referenceId: z.string().trim().max(200).optional().nullable(),
    enforceLimit: z.boolean().optional(),
  }),
  query: z.any().optional(),
  params: z.any().optional(),
});

const planUpdateSchema = z.object({
  params: z.object({ id: uuid }),
  body: orgBody.extend({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    currency: z.string().trim().min(3).max(3).optional(),
    monthlyPrice: z.coerce.number().min(0).max(100000000).optional(),
    annualPrice: z.coerce.number().min(0).max(100000000).optional(),
    trialDays: z.coerce.number().int().min(0).max(365).optional(),
    maxUsers: z.coerce.number().int().min(0).max(1000000).nullable().optional(),
    maxLeads: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
    maxCampaigns: z.coerce.number().int().min(0).max(1000000).nullable().optional(),
    maxAiGenerations: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
    maxApiRequests: z.coerce.number().int().min(0).max(1000000000).nullable().optional(),
    maxWorkflowExecutions: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
    maxEmailDeliveries: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
    maxStorageMb: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
    isActive: z.boolean().optional(),
    isPublic: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(10000).optional(),
  }),
  query: z.any().optional(),
});

const webhookSchema = z.object({
  params: z.object({ provider: z.string().trim().min(1).max(60) }),
  body: z.any().optional(),
  query: z.any().optional(),
});

module.exports = { subscribeSchema, changePlanSchema, cancelSchema, simpleSchema, listSchema, usageSchema, usageRecordSchema, planUpdateSchema, webhookSchema };
