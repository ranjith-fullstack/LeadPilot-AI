const { z } = require("zod");
const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });
const analyticsQuery = z.object({
  query: organizationQuery.extend({
    campaignId: z.string().uuid().optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});
const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.extend({
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
  }).optional(),
});
module.exports = { analyticsQuery, idParams };
