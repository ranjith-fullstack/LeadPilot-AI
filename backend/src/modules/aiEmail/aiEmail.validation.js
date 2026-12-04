const { z } = require("zod");

const emailTypeEnum = z.enum([
  "WEBSITE_DEVELOPMENT",
  "WEBSITE_REDESIGN",
  "SEO",
  "AI_AUTOMATION",
  "CRM_AUTOMATION",
  "GENERAL_INTRODUCTION",
  "FOLLOW_UP",
  "CUSTOM",
]);

const toneEnum = z.enum(["PROFESSIONAL", "FRIENDLY", "CONSULTATIVE"]);
const lengthEnum = z.enum(["SHORT", "MEDIUM", "DETAILED"]);
const statusEnum = z.enum(["DRAFT", "REVIEWED", "ARCHIVED"]);

const organizationQuery = z.object({
  organizationId: z.string().uuid().optional(),
});

const controlsSchema = z.object({
  emailType: emailTypeEnum.optional(),
  serviceType: emailTypeEnum.optional(),
  serviceOffering: z.string().trim().max(120).optional(),
  tone: toneEnum.optional(),
  length: lengthEnum.optional(),
  language: z.string().trim().max(60).optional(),
  ctaStyle: z.string().trim().max(40).optional(),
  senderIdentity: z.string().trim().max(120).optional().nullable(),
  customInstructions: z.string().trim().max(1000).optional().nullable(),
  campaignObjective: z.string().trim().max(500).optional().nullable(),
  useAi: z.boolean().optional(),
});

const generateSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    leadId: z.string().uuid().optional().nullable(),
    saveDrafts: z.boolean().optional(),
  }).merge(controlsSchema).optional(),
  query: organizationQuery.optional(),
});

const bulkSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    leadIds: z.array(z.string().uuid()).min(1).max(10),
  }).merge(controlsSchema),
  query: organizationQuery.optional(),
});

const draftParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z
    .object({
      organizationId: z.string().uuid().optional(),
      title: z.string().trim().max(160).optional().nullable(),
      subject: z.string().trim().max(160).optional(),
      body: z.string().trim().max(6000).optional(),
      tone: toneEnum.optional(),
      length: lengthEnum.optional(),
      language: z.string().trim().max(60).optional(),
      serviceType: emailTypeEnum.optional(),
      ctaStyle: z.string().trim().max(40).optional().nullable(),
      senderIdentity: z.string().trim().max(120).optional().nullable(),
      customInstructions: z.string().trim().max(1000).optional().nullable(),
      campaignObjective: z.string().trim().max(500).optional().nullable(),
      status: statusEnum.optional(),
    })
    .optional(),
});

const listDraftsSchema = z.object({
  query: organizationQuery
    .extend({
      leadId: z.string().uuid().optional(),
      status: statusEnum.optional(),
      search: z.string().trim().max(200).optional(),
      page: z.coerce.number().int().min(1).max(10000).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

const templateSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(500).optional().nullable(),
    subject: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(6000),
    tone: toneEnum.optional(),
    length: lengthEnum.optional(),
    language: z.string().trim().max(60).optional(),
    serviceType: emailTypeEnum.optional(),
    ctaStyle: z.string().trim().max(40).optional().nullable(),
    senderIdentity: z.string().trim().max(120).optional().nullable(),
    isShared: z.boolean().optional(),
    leadId: z.string().uuid().optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const listTemplatesSchema = z.object({
  query: organizationQuery
    .extend({
      page: z.coerce.number().int().min(1).max(10000).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

const settingsSchema = z.object({
  query: organizationQuery.optional(),
});

const updateSettingsSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    defaultTone: toneEnum.optional(),
    defaultLength: lengthEnum.optional(),
    defaultLanguage: z.string().trim().max(60).optional(),
    defaultServiceType: emailTypeEnum.optional(),
    defaultCtaStyle: z.string().trim().max(40).optional(),
    senderIdentity: z.string().trim().max(120).optional().nullable(),
    customInstructions: z.string().trim().max(1000).optional().nullable(),
    preferredModel: z.string().trim().max(120).optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const regenerateSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      organizationId: z.string().uuid().optional(),
      useAi: z.boolean().optional(),
    })
    .merge(controlsSchema)
    .optional(),
  query: organizationQuery.optional(),
});

module.exports = {
  emailTypeEnum,
  toneEnum,
  lengthEnum,
  generateSchema,
  bulkSchema,
  draftParams,
  listDraftsSchema,
  templateSchema,
  listTemplatesSchema,
  settingsSchema,
  updateSettingsSchema,
  regenerateSchema,
};
