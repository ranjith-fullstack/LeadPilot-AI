const { z } = require("zod");

const campaignTypeEnum = z.enum([
  "WEBSITE_DEVELOPMENT",
  "WEBSITE_REDESIGN",
  "SEO",
  "AI_AUTOMATION",
  "GENERAL_B2B",
  "CUSTOM",
]);

const campaignStatusEnum = z.enum([
  "DRAFT",
  "READY_FOR_REVIEW",
  "APPROVED",
  "SCHEDULED",
  "RUNNING",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
]);

const leadScoreCategoryEnum = z.enum([
  "HOT",
  "HIGH_POTENTIAL",
  "MEDIUM_POTENTIAL",
  "LOW_POTENTIAL",
  "POOR_FIT",
]);

const organizationQuery = z.object({
  organizationId: z.string().uuid().optional(),
});

const createCampaignSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160),
    description: z.string().trim().max(2000).optional().nullable(),
    objective: z.string().trim().max(2000).optional().nullable(),
    type: campaignTypeEnum.optional(),
    targetIndustry: z.string().trim().max(120).optional().nullable(),
    targetLocation: z.string().trim().max(120).optional().nullable(),
    minLeadScore: z.number().int().min(0).max(100).optional().nullable(),
    maxLeadScore: z.number().int().min(0).max(100).optional().nullable(),
    targetCategory: leadScoreCategoryEnum.optional().nullable(),
    templateId: z.string().uuid().optional().nullable(),
    senderIdentity: z.string().trim().max(120).optional().nullable(),
    timezone: z.string().trim().max(80).optional(),
  }),
  query: organizationQuery.optional(),
});

const updateCampaignSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    objective: z.string().trim().max(2000).optional().nullable(),
    type: campaignTypeEnum.optional(),
    targetIndustry: z.string().trim().max(120).optional().nullable(),
    targetLocation: z.string().trim().max(120).optional().nullable(),
    minLeadScore: z.number().int().min(0).max(100).optional().nullable(),
    maxLeadScore: z.number().int().min(0).max(100).optional().nullable(),
    targetCategory: leadScoreCategoryEnum.optional().nullable(),
    templateId: z.string().uuid().optional().nullable(),
    senderIdentity: z.string().trim().max(120).optional().nullable(),
    timezone: z.string().trim().max(80).optional(),
    status: campaignStatusEnum.optional(),
  }),
  query: organizationQuery.optional(),
});

const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const recipientParams = z.object({
  params: z.object({ id: z.string().uuid(), recipientId: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const addRecipientsSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    leadIds: z.array(z.string().uuid()).min(1).max(100),
  }),
  query: organizationQuery.optional(),
});

const approveSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    notes: z.string().trim().max(1000).optional().nullable(),
  }).optional(),
  query: organizationQuery.optional(),
});

const scheduleSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    startDate: z.string().trim().optional(),
    startTime: z.string().trim().max(10).optional(),
    timezone: z.string().trim().max(80).optional(),
    sendingDays: z.array(z.string().trim().max(5)).max(7).optional(),
    dailyLimit: z.number().int().min(1).max(1000).optional(),
    intervalMinutes: z.number().int().min(1).max(1440).optional(),
    quietHoursStart: z.string().trim().max(10).optional().nullable(),
    quietHoursEnd: z.string().trim().max(10).optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const listCampaignsSchema = z.object({
  query: organizationQuery
    .extend({
      status: campaignStatusEnum.optional(),
      search: z.string().trim().max(200).optional(),
      page: z.coerce.number().int().min(1).max(10000).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

module.exports = {
  createCampaignSchema,
  updateCampaignSchema,
  idParams,
  recipientParams,
  addRecipientsSchema,
  approveSchema,
  scheduleSchema,
  listCampaignsSchema,
};
