const { z } = require("zod");

const verificationStatusEnum = z.enum([
  "VALID_SYNTAX",
  "DOMAIN_HAS_MX",
  "INVALID_SYNTAX",
  "INVALID_DOMAIN",
  "NO_MX_RECORDS",
  "DISPOSABLE",
  "ROLE_BASED",
  "DNS_TEMPORARY_FAILURE",
  "UNKNOWN",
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
    })
    .optional(),
});

const listVerificationsSchema = z.object({
  params: z.object({ leadId: z.string().uuid() }),
  query: organizationQuery
    .extend({
      status: verificationStatusEnum.optional(),
      limit: z.coerce.number().int().min(1).max(200).optional(),
      offset: z.coerce.number().int().min(0).optional(),
    })
    .optional(),
});

const bulkSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    leadIds: z.array(z.string().uuid()).min(1).max(200),
  }),
  query: organizationQuery.optional(),
});

const jobParams = z.object({
  params: z.object({ jobId: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z
    .object({
      organizationId: z.string().uuid().optional(),
    })
    .optional(),
});

const summarySchema = z.object({
  query: organizationQuery,
});

const listJobsSchema = z.object({
  query: organizationQuery
    .extend({
      limit: z.coerce.number().int().min(1).max(100).optional(),
    })
    .optional(),
});

module.exports = {
  verificationStatusEnum,
  leadParams,
  listVerificationsSchema,
  bulkSchema,
  jobParams,
  summarySchema,
  listJobsSchema,
};
