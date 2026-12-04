const { z } = require("zod");

const dateRangeSchema = z.object({
  query: z.object({
    from: z.string().optional(),
    to: z.string().optional(),
    timezone: z.string().optional(),
    ownerId: z.string().uuid().optional(),
    source: z.string().optional(),
    status: z.string().optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    offset: z.string().regex(/^\d+$/).optional(),
  }),
});

module.exports = { dateRangeSchema };
