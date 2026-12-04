const { z } = require("zod");
const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });

const mailboxSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120),
    emailAddress: z.string().trim().email(),
    imapHost: z.string().trim().max(255).optional().nullable(),
    imapPort: z.number().int().min(1).max(65535).optional().nullable(),
    imapSecure: z.boolean().optional(),
    smtpHost: z.string().trim().max(255).optional().nullable(),
    smtpPort: z.number().int().min(1).max(65535).optional().nullable(),
    smtpSecure: z.boolean().optional(),
    username: z.string().trim().max(255).optional().nullable(),
    secret: z.string().trim().max(4000).optional().nullable(),
    settings: z.record(z.any()).optional().nullable(),
    isActive: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const conversationParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    subject: z.string().trim().max(255).optional(),
    status: z.enum(["OPEN", "PENDING", "RESOLVED", "ARCHIVED", "SPAM"]).optional(),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
    labels: z.array(z.string().trim().max(40)).max(20).optional(),
    assignedUserId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    campaignId: z.string().uuid().optional().nullable(),
  }).optional(),
});

const listConversationsSchema = z.object({
  query: organizationQuery.extend({
    status: z.enum(["OPEN", "PENDING", "RESOLVED", "ARCHIVED", "SPAM"]).optional(),
    assignedUserId: z.string().uuid().optional(),
    unread: z.union([z.enum(["true", "false"]), z.boolean()]).transform((value) => (typeof value === "boolean" ? value : value === "true")).optional(),
    leadId: z.string().uuid().optional(),
    campaignId: z.string().uuid().optional(),
    search: z.string().trim().max(200).optional(),
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});

const replySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    to: z.union([z.string().trim().email(), z.array(z.string().trim().email())]).optional(),
    cc: z.array(z.string().trim().email()).optional(),
    bcc: z.array(z.string().trim().email()).optional(),
    subject: z.string().trim().max(255).optional(),
    textBody: z.string().trim().max(20000).optional(),
    htmlBody: z.string().trim().max(50000).optional(),
  }),
  query: organizationQuery.optional(),
});

const forwardSchema = replySchema;

const assignSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    assignedUserId: z.string().uuid().nullable(),
  }),
  query: organizationQuery.optional(),
});

const searchSchema = z.object({
  query: organizationQuery.extend({
    q: z.string().trim().min(1).max(200),
  }),
});

const syncParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

module.exports = {
  mailboxSchema,
  idParams,
  conversationParams,
  listConversationsSchema,
  replySchema,
  forwardSchema,
  assignSchema,
  searchSchema,
  syncParams,
};
