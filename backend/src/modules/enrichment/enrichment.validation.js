const { z } = require("zod");

const fieldGroupEnum = z.enum(["WEBSITE_METADATA", "PUBLIC_CONTACT", "COMPANY_DESCRIPTION"]);

const organizationQuery = z.object({
  organizationId: z.string().uuid().optional(),
});

const createEnrichmentSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    fields: z.array(fieldGroupEnum).min(1).max(3),
    website: z.string().trim().min(1).max(2048).optional(),
  }),
  query: organizationQuery.optional(),
});

const leadIdParams = z.object({
  params: z.object({ leadId: z.string().uuid() }),
  query: organizationQuery.optional(),
});

const jobParams = z.object({
  params: z.object({ jobId: z.string().uuid() }),
  query: organizationQuery.optional(),
});

const recordParams = z.object({
  params: z.object({ recordId: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z
    .object({
      organizationId: z.string().uuid().optional(),
      reason: z.string().trim().max(500).optional(),
    })
    .optional(),
});

const bulkAcceptSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    recordIds: z.array(z.string().uuid()).min(1).max(100),
  }),
  query: organizationQuery.optional(),
});

module.exports = {
  fieldGroupEnum,
  createEnrichmentSchema,
  leadIdParams,
  jobParams,
  recordParams,
  bulkAcceptSchema,
};
