const { z } = require("zod");

const providerEnum = z.enum(["MANUAL", "CSV", "WEBSITE", "OPEN_DATA"]);

const searchSchema = z.object({
  body: z
    .object({
      organizationId: z.string().uuid().optional(),
      country: z.string().trim().max(120).optional(),
      state: z.string().trim().max(120).optional(),
      city: z.string().trim().max(120).optional(),
      industry: z.string().trim().max(120).optional(),
      businessCategory: z.string().trim().max(120).optional(),
      keywords: z.array(z.string().trim().min(1).max(60)).max(10).optional(),
      websiteAvailability: z.enum(["ANY", "WITH_WEBSITE", "WITHOUT_WEBSITE"]).optional(),
      provider: providerEnum.optional(),
      businesses: z.array(z.record(z.any())).max(500).optional(),
      rows: z.array(z.record(z.any())).max(5000).optional(),
      urls: z.array(z.string().url()).max(25).optional(),
      url: z.string().url().optional(),
    })
    .superRefine((value, ctx) => {
      const provider = value.provider || "MANUAL";
      if (provider === "MANUAL" && (!value.businesses || value.businesses.length === 0)) {
        ctx.addIssue({ code: "custom", path: ["businesses"], message: "At least one business is required for manual discovery" });
      }
      if (provider === "CSV" && (!value.rows || value.rows.length === 0)) {
        ctx.addIssue({ code: "custom", path: ["rows"], message: "CSV rows are required for CSV discovery" });
      }
      if (provider === "WEBSITE" && !value.url && (!value.urls || value.urls.length === 0)) {
        ctx.addIssue({ code: "custom", path: ["urls"], message: "At least one URL is required for website discovery" });
      }
    }),
});

const resultsQuerySchema = z.object({
  query: z.object({
    organizationId: z.string().uuid(),
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    search: z.string().max(120).optional(),
    industry: z.string().max(120).optional(),
    city: z.string().max(120).optional(),
    duplicateStatus: z.enum(["NEW", "DUPLICATE", "SAVED", "UNKNOWN"]).optional(),
    savedStatus: z.enum(["saved", "unsaved"]).optional(),
  }),
});

const jobQuerySchema = z.object({
  query: z.object({ organizationId: z.string().uuid() }),
});

const bulkSaveSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    resultIds: z.array(z.string().uuid()).min(1).max(100),
  }),
});

module.exports = { searchSchema, resultsQuerySchema, jobQuerySchema, bulkSaveSchema };
