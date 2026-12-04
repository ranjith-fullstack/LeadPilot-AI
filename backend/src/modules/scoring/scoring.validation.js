const { z } = require("zod");

const categoryEnum = z.enum([
  "HOT",
  "HIGH_POTENTIAL",
  "MEDIUM_POTENTIAL",
  "LOW_POTENTIAL",
  "POOR_FIT",
]);

const organizationQuery = z.object({
  organizationId: z.string().uuid().optional(),
});

const leadParams = z.object({
  params: z.object({ leadId: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z
    .object({
      organizationId: z.string().uuid().optional(),
      useAi: z.boolean().optional(),
      force: z.boolean().optional(),
      reason: z.string().trim().max(200).optional(),
    })
    .optional(),
});

const leadHistorySchema = z.object({
  params: z.object({ leadId: z.string().uuid() }),
  query: organizationQuery
    .extend({
      page: z.coerce.number().int().min(1).max(10000).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

const rankingSchema = z.object({
  query: organizationQuery
    .extend({
      page: z.coerce.number().int().min(1).max(10000).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      category: categoryEnum.optional(),
      search: z.string().trim().max(200).optional(),
      outdated: z
        .union([z.enum(["true", "false"]), z.boolean()])
        .transform((value) => (typeof value === "boolean" ? value : value === "true"))
        .optional(),
      sortBy: z.enum(["totalScore", "category", "createdAt", "companyName"]).optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    })
    .optional(),
});

const bulkSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    leadIds: z.array(z.string().uuid()).min(1).max(50),
    useAi: z.boolean().optional(),
    force: z.boolean().optional(),
    reason: z.string().trim().max(200).optional(),
  }),
  query: organizationQuery.optional(),
});

const statisticsSchema = z.object({
  query: organizationQuery.optional(),
});

const weightsSchema = z
  .object({
    industryRelevance: z.number().int().min(0).max(100),
    websiteQuality: z.number().int().min(0).max(100),
    companySize: z.number().int().min(0).max(100),
    businessGrowth: z.number().int().min(0).max(100),
    emailValidity: z.number().int().min(0).max(100),
    contactCompleteness: z.number().int().min(0).max(100),
    technologyRelevance: z.number().int().min(0).max(100),
    locationRelevance: z.number().int().min(0).max(100),
    businessActivity: z.number().int().min(0).max(100),
    buyingPotential: z.number().int().min(0).max(100),
  })
  .strict();

const configurationSchema = z.object({
  query: organizationQuery.optional(),
});

const updateConfigurationSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    weights: weightsSchema.optional(),
    autoRescore: z.boolean().optional(),
    preferAi: z.boolean().optional(),
    aiModel: z.string().trim().max(120).nullable().optional(),
  }),
  query: organizationQuery.optional(),
});

module.exports = {
  categoryEnum,
  leadParams,
  leadHistorySchema,
  rankingSchema,
  bulkSchema,
  statisticsSchema,
  configurationSchema,
  updateConfigurationSchema,
};
