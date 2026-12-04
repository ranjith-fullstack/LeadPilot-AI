const { z } = require("zod");
const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });
const ruleSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160),
    enabled: z.boolean().optional(),
    trigger: z.string().trim().max(40).optional(),
    delayDays: z.number().int().min(0).max(365).optional(),
    maxFollowUps: z.number().int().min(1).max(20).optional(),
    businessDaysOnly: z.boolean().optional(),
    timezone: z.string().trim().max(80).optional(),
    quietHoursStart: z.string().trim().max(10).optional().nullable(),
    quietHoursEnd: z.string().trim().max(10).optional().nullable(),
    stopOnReply: z.boolean().optional(),
    stopOnUnsubscribe: z.boolean().optional(),
    stopOnBounce: z.boolean().optional(),
    stopOnComplaint: z.boolean().optional(),
    stopOnConverted: z.boolean().optional(),
    requireApproval: z.boolean().optional(),
    autoSend: z.boolean().optional(),
    emailType: z.string().trim().max(40).optional().nullable(),
    tone: z.string().trim().max(40).optional().nullable(),
    language: z.string().trim().max(60).optional().nullable(),
    senderIdentity: z.string().trim().max(120).optional().nullable(),
    customInstructions: z.string().trim().max(1000).optional().nullable(),
    templateId: z.string().uuid().optional().nullable(),
  }),
  query: organizationQuery.optional(),
});
const updateRuleSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160).optional(),
    enabled: z.boolean().optional(),
    delayDays: z.number().int().min(0).max(365).optional(),
    maxFollowUps: z.number().int().min(1).max(20).optional(),
    businessDaysOnly: z.boolean().optional(),
    timezone: z.string().trim().max(80).optional(),
    quietHoursStart: z.string().trim().max(10).optional().nullable(),
    quietHoursEnd: z.string().trim().max(10).optional().nullable(),
    stopOnReply: z.boolean().optional(),
    stopOnUnsubscribe: z.boolean().optional(),
    stopOnBounce: z.boolean().optional(),
    stopOnComplaint: z.boolean().optional(),
    stopOnConverted: z.boolean().optional(),
    requireApproval: z.boolean().optional(),
    autoSend: z.boolean().optional(),
    emailType: z.string().trim().max(40).optional().nullable(),
    tone: z.string().trim().max(40).optional().nullable(),
    language: z.string().trim().max(60).optional().nullable(),
    senderIdentity: z.string().trim().max(120).optional().nullable(),
    customInstructions: z.string().trim().max(1000).optional().nullable(),
    templateId: z.string().uuid().optional().nullable(),
  }),
  query: organizationQuery.optional(),
});
const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});
const listExecutionsSchema = z.object({
  query: organizationQuery.extend({
    status: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});
const engagementSchema = z.object({
  params: z.object({ leadId: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    type: z.string().trim().min(1).max(40),
    source: z.string().trim().max(80).optional(),
    metadata: z.record(z.any()).optional(),
  }),
  query: organizationQuery.optional(),
});
module.exports = { ruleSchema, updateRuleSchema, idParams, listExecutionsSchema, engagementSchema };
