const { z } = require("zod");

const leadBody = z.object({
  organizationId: z.string().uuid().optional(),
  firstName: z.string().max(80).optional().nullable(),
  lastName: z.string().max(80).optional().nullable(),
  companyName: z.string().min(1).max(120),
  jobTitle: z.string().max(120).optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(40).optional().nullable(),
  website: z.string().url().optional().nullable().or(z.literal("")),
  domain: z.string().max(120).optional().nullable(),
  industry: z.string().max(80).optional().nullable(),
  companySize: z.string().max(40).optional().nullable(),
  country: z.string().max(80).optional().nullable(),
  state: z.string().max(80).optional().nullable(),
  city: z.string().max(80).optional().nullable(),
  postalCode: z.string().max(20).optional().nullable(),
  address: z.string().max(240).optional().nullable(),
  linkedinUrl: z.string().url().optional().nullable().or(z.literal("")),
  source: z.string().max(40).optional(),
  status: z.enum(["NEW", "CONTACTED", "QUALIFIED", "UNQUALIFIED", "CONVERTED", "LOST"]).optional(),
  ownerId: z.string().uuid().optional().nullable(),
  score: z.number().int().min(0).max(100).optional().nullable(),
});

const createLeadSchema = z.object({ body: leadBody });

const updateLeadSchema = z.object({ body: leadBody.partial() });

const listLeadsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    search: z.string().optional(),
    status: z.string().optional(),
    source: z.string().optional(),
    industry: z.string().optional(),
    ownerId: z.string().uuid().optional(),
    country: z.string().optional(),
    city: z.string().optional(),
    createdFrom: z.string().optional(),
    createdTo: z.string().optional(),
    sortBy: z.string().optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    tags: z.union([z.string(), z.array(z.string())]).optional(),
  }),
});

const noteSchema = z.object({ body: z.object({ content: z.string().min(1).max(4000) }) });

const tagSchema = z.object({ body: z.object({ name: z.string().min(1).max(40), color: z.string().max(20).optional() }) });

const mergeSchema = z.object({ body: z.object({ otherId: z.string().uuid(), fieldChoices: z.record(z.string()).optional() }) });

const bulkSchema = z.object({ body: z.object({ organizationId: z.string().uuid().optional(), leadIds: z.array(z.string().uuid()).min(1).max(100), status: z.string().optional(), ownerId: z.string().uuid().optional(), tagId: z.string().uuid().optional(), action: z.string().optional() }) });

const importSchema = z.object({ body: z.object({ organizationId: z.string().uuid().optional(), rows: z.array(z.record(z.any())).min(1).max(5000) }) });

module.exports = {
  createLeadSchema, updateLeadSchema, listLeadsSchema, noteSchema, tagSchema,
  mergeSchema, bulkSchema, importSchema,
};
