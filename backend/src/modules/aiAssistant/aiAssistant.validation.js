const { z } = require("zod");

const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });

const chatSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    conversationId: z.string().uuid().optional(),
    message: z.string().trim().min(1).max(4000),
    leadId: z.string().uuid().optional().nullable(),
    dealId: z.string().uuid().optional().nullable(),
    emailConversationId: z.string().uuid().optional().nullable(),
    stream: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const conversationParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const actionParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional(), note: z.string().max(500).optional() }).optional(),
});

const recommendationParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const recommendationsQuery = z.object({
  query: organizationQuery.extend({
    status: z.enum(["ACTIVE", "DISMISSED", "APPLIED", "ALL"]).optional(),
  }).optional(),
});

const conversationListQuery = z.object({
  query: organizationQuery.optional(),
});

const actionsQuery = z.object({
  query: organizationQuery.extend({
    conversationId: z.string().uuid().optional(),
  }).optional(),
});

module.exports = {
  chatSchema,
  conversationParams,
  actionParams,
  recommendationParams,
  recommendationsQuery,
  conversationListQuery,
  actionsQuery,
};
