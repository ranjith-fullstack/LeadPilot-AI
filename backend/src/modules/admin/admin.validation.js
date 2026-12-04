const { z } = require("zod");

const ORG_ROLES = ["ADMIN", "MANAGER", "MARKETING_MANAGER", "MEMBER", "VIEWER"];
const ORG_STATUSES = ["ACTIVE", "SUSPENDED"];
const SUB_STATUSES = ["TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED", "EXPIRED"];

const paginationQuery = {
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
  search: z.string().max(120).optional(),
};

const idParams = z.object({ id: z.string().uuid() });

const listOrganizationsSchema = z.object({
  query: z.object({
    ...paginationQuery,
    status: z.enum(ORG_STATUSES).optional(),
    planId: z.string().uuid().optional(),
  }).optional(),
});

const createOrganizationSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(80),
    ownerEmail: z.string().email().optional(),
    ownerUserId: z.string().uuid().optional(),
    planCode: z.string().max(40).optional(),
    billingInterval: z.enum(["MONTHLY", "ANNUAL"]).optional(),
    website: z.string().url().optional().or(z.literal("")),
    industry: z.string().max(60).optional(),
    country: z.string().max(60).optional(),
    timezone: z.string().max(60).optional(),
  }).refine((value) => Boolean(value.ownerEmail || value.ownerUserId), {
    message: "ownerEmail or ownerUserId is required",
    path: ["ownerEmail"],
  }),
});

const getOrganizationSchema = z.object({ params: idParams });

const updateOrganizationSchema = z.object({
  params: idParams,
  body: z.object({
    name: z.string().min(2).max(80).optional(),
    website: z.string().url().optional().or(z.literal("")),
    industry: z.string().max(60).optional(),
    country: z.string().max(60).optional(),
    timezone: z.string().max(60).optional(),
    logoUrl: z.string().url().optional().or(z.literal("")),
  }),
});

const suspendOrganizationSchema = z.object({
  params: idParams,
  body: z.object({ reason: z.string().max(500).optional() }).optional(),
});

const reactivateOrganizationSchema = z.object({
  params: idParams,
});

const listUsersSchema = z.object({
  query: z.object({
    ...paginationQuery,
    status: z.enum(["ACTIVE", "PENDING", "SUSPENDED"]).optional(),
    role: z.enum(["OWNER", ...ORG_ROLES]).optional(),
    organizationId: z.string().uuid().optional(),
  }).optional(),
});

const listSubscriptionsSchema = z.object({
  query: z.object({
    ...paginationQuery,
    status: z.enum(SUB_STATUSES).optional(),
    planId: z.string().uuid().optional(),
  }).optional(),
});

const planBody = {
  code: z.string().min(2).max(40).optional(),
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(2000).optional(),
  currency: z.string().min(3).max(3).optional(),
  monthlyPrice: z.coerce.number().min(0).optional(),
  annualPrice: z.coerce.number().min(0).optional(),
  trialDays: z.coerce.number().int().min(0).max(365).optional(),
  maxUsers: z.coerce.number().int().min(0).nullable().optional(),
  maxLeads: z.coerce.number().int().min(0).nullable().optional(),
  maxCampaigns: z.coerce.number().int().min(0).nullable().optional(),
  maxAiGenerations: z.coerce.number().int().min(0).nullable().optional(),
  maxApiRequests: z.coerce.number().int().min(0).nullable().optional(),
  maxWorkflowExecutions: z.coerce.number().int().min(0).nullable().optional(),
  maxEmailDeliveries: z.coerce.number().int().min(0).nullable().optional(),
  maxStorageMb: z.coerce.number().int().min(0).nullable().optional(),
  isActive: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
  features: z.array(z.object({
    key: z.string().min(1).max(80),
    label: z.string().max(120).optional(),
    description: z.string().max(500).optional(),
    included: z.boolean().optional(),
    limitValue: z.coerce.number().int().min(0).nullable().optional(),
    sortOrder: z.coerce.number().int().optional(),
  })).optional(),
};

const createPlanSchema = z.object({
  body: z.object({ ...planBody, code: z.string().min(2).max(40), name: z.string().min(1).max(80) }),
});

const updatePlanSchema = z.object({
  params: idParams,
  body: z.object(planBody),
});

const listAuditLogsSchema = z.object({
  query: z.object({
    ...paginationQuery,
    scope: z.enum(["platform", "organization"]).optional(),
    type: z.enum(["audit", "login"]).optional(),
    organizationId: z.string().uuid().optional(),
    actorUserId: z.string().uuid().optional(),
    action: z.string().max(80).optional(),
    success: z.enum(["true", "false"]).optional(),
  }).optional(),
});

const searchSchema = z.object({
  query: z.object({ q: z.string().min(1).max(120) }),
});

const orgMemberRoleSchema = z.object({
  params: idParams,
  body: z.object({ role: z.enum(["OWNER", ...ORG_ROLES]) }),
});

const orgInviteSchema = z.object({
  body: z.object({
    email: z.string().email().transform((value) => value.trim().toLowerCase()),
    role: z.enum(ORG_ROLES),
  }),
});

const orgDeactivateSchema = z.object({
  params: idParams,
  body: z.object({ reason: z.string().max(500).optional() }).optional(),
});

module.exports = {
  ORG_ROLES,
  ORG_STATUSES,
  SUB_STATUSES,
  listOrganizationsSchema,
  createOrganizationSchema,
  getOrganizationSchema,
  updateOrganizationSchema,
  suspendOrganizationSchema,
  reactivateOrganizationSchema,
  listUsersSchema,
  listSubscriptionsSchema,
  createPlanSchema,
  updatePlanSchema,
  listAuditLogsSchema,
  searchSchema,
  orgMemberRoleSchema,
  orgInviteSchema,
  orgDeactivateSchema,
};
