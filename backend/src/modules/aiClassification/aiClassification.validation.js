const { z } = require("zod");
const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });
const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional(), category: z.string().optional(), sentiment: z.string().optional(), confidence: z.number().optional(), explanation: z.string().optional() }).optional(),
});
const messageParams = z.object({
  params: z.object({ messageId: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional(), useAi: z.boolean().optional() }).optional(),
});
const bulkSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    messageIds: z.array(z.string().uuid()).min(1).max(50),
    useAi: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});
const historySchema = z.object({
  query: organizationQuery.extend({
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});
const statisticsSchema = z.object({ query: organizationQuery.optional() });
module.exports = { idParams, messageParams, bulkSchema, historySchema, statisticsSchema };
