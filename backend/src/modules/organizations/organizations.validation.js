const { z } = require("zod");

const createOrgSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(80),
    website: z.string().url().optional().or(z.literal("")),
    industry: z.string().max(60).optional(),
    country: z.string().max(60).optional(),
    timezone: z.string().max(60).optional(),
  }),
});

const updateOrgSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(80).optional(),
    website: z.string().url().optional().or(z.literal("")),
    industry: z.string().max(60).optional(),
    country: z.string().max(60).optional(),
    timezone: z.string().max(60).optional(),
    logoUrl: z.string().url().optional().or(z.literal("")),
  }),
});

const settingsSchema = z.object({
  body: z.object({
    defaultLeadStatus: z.string().max(40).optional(),
    defaultTimezone: z.string().max(60).optional(),
    dateFormat: z.string().max(20).optional(),
  }),
});

const inviteSchema = z.object({
  body: z.object({
    email: z.string().email().transform((v) => v.trim().toLowerCase()),
    role: z.enum(["ADMIN", "MANAGER", "MARKETING_MANAGER", "MEMBER", "VIEWER"]),
  }),
});

const changeRoleSchema = z.object({
  body: z.object({
    role: z.enum(["ADMIN", "MANAGER", "MARKETING_MANAGER", "MEMBER", "VIEWER"]),
  }),
});

const transferOwnershipSchema = z.object({
  body: z.object({
    membershipId: z.string().uuid(),
  }),
});

module.exports = {
  createOrgSchema,
  updateOrgSchema,
  settingsSchema,
  inviteSchema,
  changeRoleSchema,
  transferOwnershipSchema,
};
