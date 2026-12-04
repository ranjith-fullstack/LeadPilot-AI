const { z } = require("zod");

const providerTypeEnum = z.enum(["SMTP", "EXTERNAL", "LOCAL"]);
const jobStatusEnum = z.enum(["PENDING", "QUEUED", "PROCESSING", "SENT", "DELIVERED", "BOUNCED", "FAILED", "SUPPRESSED", "CANCELLED"]);
const suppressionReasonEnum = z.enum(["UNSUBSCRIBE", "HARD_BOUNCE", "COMPLAINT", "INVALID", "MANUAL", "DUPLICATE"]);

const organizationQuery = z.object({
  organizationId: z.string().uuid().optional(),
});

const enqueueSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    campaignId: z.string().uuid().optional().nullable(),
    providerConfigId: z.string().uuid().optional().nullable(),
    subject: z.string().trim().max(200).optional(),
    htmlBody: z.string().trim().max(100000).optional(),
    textBody: z.string().trim().max(100000).optional(),
    recipients: z.array(z.object({
      email: z.string().trim().email(),
      leadId: z.string().uuid().optional().nullable(),
      recipientId: z.string().uuid().optional().nullable(),
      subject: z.string().trim().max(200).optional(),
      htmlBody: z.string().trim().max(100000).optional(),
      textBody: z.string().trim().max(100000).optional(),
      scheduledAt: z.string().trim().optional(),
      idempotencyKey: z.string().trim().max(120).optional(),
    })).min(1).max(100),
  }),
  query: organizationQuery.optional(),
});

const listJobsSchema = z.object({
  query: organizationQuery.extend({
    status: jobStatusEnum.optional(),
    campaignId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});

const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const providerConfigSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120),
    type: providerTypeEnum,
    host: z.string().trim().max(255).optional().nullable(),
    port: z.number().int().min(1).max(65535).optional().nullable(),
    username: z.string().trim().max(255).optional().nullable(),
    secret: z.string().trim().max(4000).optional().nullable(),
    settings: z.record(z.any()).optional().nullable(),
    rateLimitPerMinute: z.number().int().min(1).max(10000).optional().nullable(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const updateProviderConfigSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    type: providerTypeEnum.optional(),
    host: z.string().trim().max(255).optional().nullable(),
    port: z.number().int().min(1).max(65535).optional().nullable(),
    username: z.string().trim().max(255).optional().nullable(),
    secret: z.string().trim().max(4000).optional().nullable(),
    settings: z.record(z.any()).optional().nullable(),
    rateLimitPerMinute: z.number().int().min(1).max(10000).optional().nullable(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const testProviderSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    id: z.string().uuid().optional(),
    inline: z.record(z.any()).optional(),
  }),
  query: organizationQuery.optional(),
});

const webhookParams = z.object({
  params: z.object({ provider: z.string().trim().min(1).max(40) }),
  body: z.any().optional(),
  query: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const suppressionSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    email: z.string().trim().email(),
    reason: suppressionReasonEnum.optional(),
    source: z.string().trim().max(80).optional(),
  }),
  query: organizationQuery.optional(),
});

const unsubscribeSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    email: z.string().trim().email(),
    campaignId: z.string().uuid().optional().nullable(),
    reason: z.string().trim().max(200).optional(),
  }),
  query: organizationQuery.optional(),
});

const listSuppressionsSchema = z.object({
  query: organizationQuery.extend({
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});

module.exports = {
  enqueueSchema,
  listJobsSchema,
  idParams,
  providerConfigSchema,
  updateProviderConfigSchema,
  testProviderSchema,
  webhookParams,
  suppressionSchema,
  unsubscribeSchema,
  listSuppressionsSchema,
};
