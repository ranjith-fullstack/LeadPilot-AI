const { z } = require("zod");
const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });
const workflowSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160),
    description: z.string().trim().max(4000).optional().nullable(),
    maxDepth: z.number().int().min(1).max(100).optional(),
    executionLimit: z.number().int().min(1).max(100000).optional(),
    killSwitch: z.boolean().optional(),
    nodes: z.array(z.any()).optional(),
    connections: z.array(z.any()).optional(),
  }),
  query: organizationQuery.optional(),
});
const updateSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(4000).optional().nullable(),
    maxDepth: z.number().int().min(1).max(100).optional(),
    executionLimit: z.number().int().min(1).max(100000).optional(),
    killSwitch: z.boolean().optional(),
    nodes: z.array(z.any()).optional(),
    connections: z.array(z.any()).optional(),
  }),
  query: organizationQuery.optional(),
});
const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional(), payload: z.any().optional() }).optional(),
});
const executionParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
});
const versionParams = z.object({
  params: z.object({ id: z.string().uuid(), version: z.string().regex(/^\d+$/) }),
  query: organizationQuery.optional(),
});
const eventSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    triggerType: z.string().trim().min(1).max(80),
    payload: z.any().optional(),
    idempotencyKey: z.string().trim().min(1).max(200).optional(),
  }),
  query: organizationQuery.optional(),
});
module.exports = { workflowSchema, updateSchema, idParams, executionParams, versionParams, eventSchema };
