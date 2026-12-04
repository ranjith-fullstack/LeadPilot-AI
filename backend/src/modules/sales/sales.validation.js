const { z } = require("zod");
const organizationQuery = z.object({ organizationId: z.string().uuid().optional() });

const createPipelineSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).optional().nullable(),
    isDefault: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const updatePipelineSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(2000).optional().nullable(),
    isDefault: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const createStageSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120),
    position: z.number().int().min(0).optional(),
    color: z.string().trim().max(40).optional().nullable(),
    isActive: z.boolean().optional(),
    isWon: z.boolean().optional(),
    isLost: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const updateStageSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    position: z.number().int().min(0).optional(),
    color: z.string().trim().max(40).optional().nullable(),
    isActive: z.boolean().optional(),
    isWon: z.boolean().optional(),
    isLost: z.boolean().optional(),
  }),
  query: organizationQuery.optional(),
});

const createDealSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    pipelineId: z.string().uuid(),
    stageId: z.string().uuid().optional(),
    leadId: z.string().uuid().optional().nullable(),
    assignedUserId: z.string().uuid().optional().nullable(),
    name: z.string().trim().min(1).max(160),
    value: z.number().min(0).optional(),
    currency: z.string().trim().max(8).optional(),
    probability: z.number().int().min(0).max(100).optional(),
    expectedCloseDate: z.string().trim().optional().nullable(),
    description: z.string().trim().max(4000).optional().nullable(),
    source: z.string().trim().max(120).optional().nullable(),
    services: z.array(z.string().trim().max(80)).max(20).optional(),
    nextAction: z.string().trim().max(500).optional().nullable(),
    lastContactedAt: z.string().trim().optional().nullable(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
  }),
  query: organizationQuery.optional(),
});

const updateDealSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(160).optional(),
    value: z.number().min(0).optional(),
    currency: z.string().trim().max(8).optional(),
    probability: z.number().int().min(0).max(100).optional(),
    expectedCloseDate: z.string().trim().optional().nullable(),
    description: z.string().trim().max(4000).optional().nullable(),
    source: z.string().trim().max(120).optional().nullable(),
    services: z.array(z.string().trim().max(80)).max(20).optional(),
    nextAction: z.string().trim().max(500).optional().nullable(),
    lastContactedAt: z.string().trim().optional().nullable(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
    assignedUserId: z.string().uuid().optional().nullable(),
    lostReason: z.string().trim().max(1000).optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const moveDealSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    stageId: z.string().uuid(),
    lostReason: z.string().trim().max(1000).optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const idParams = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: organizationQuery.optional(),
  body: z.object({ organizationId: z.string().uuid().optional() }).optional(),
});

const createActivitySchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    type: z.string().trim().max(40).optional(),
    description: z.string().trim().max(2000).optional(),
    metadata: z.record(z.any()).optional(),
  }),
  query: organizationQuery.optional(),
});

const taskSchema = z.object({
  body: z.object({
    organizationId: z.string().uuid().optional(),
    dealId: z.string().uuid().optional().nullable(),
    leadId: z.string().uuid().optional().nullable(),
    assignedUserId: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().max(4000).optional().nullable(),
    type: z.enum(["FOLLOW_UP", "CALL", "MEETING", "PROPOSAL", "CUSTOM"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
    dueAt: z.string().trim().optional().nullable(),
    reminderAt: z.string().trim().optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const updateTaskSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({
    organizationId: z.string().uuid().optional(),
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(4000).optional().nullable(),
    type: z.enum(["FOLLOW_UP", "CALL", "MEETING", "PROPOSAL", "CUSTOM"]).optional(),
    status: z.enum(["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
    priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).optional(),
    dueAt: z.string().trim().optional().nullable(),
    reminderAt: z.string().trim().optional().nullable(),
    assignedUserId: z.string().uuid().optional().nullable(),
  }),
  query: organizationQuery.optional(),
});

const listDealsSchema = z.object({
  query: organizationQuery.extend({
    pipelineId: z.string().uuid().optional(),
    stageId: z.string().uuid().optional(),
    assignedUserId: z.string().uuid().optional(),
    search: z.string().trim().max(200).optional(),
    minValue: z.coerce.number().min(0).optional(),
    maxValue: z.coerce.number().min(0).optional(),
    from: z.string().trim().optional(),
    to: z.string().trim().optional(),
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});

const listTasksSchema = z.object({
  query: organizationQuery.extend({
    dealId: z.string().uuid().optional(),
    assignedUserId: z.string().uuid().optional(),
    status: z.enum(["OPEN", "IN_PROGRESS", "COMPLETED", "CANCELLED"]).optional(),
    page: z.coerce.number().int().min(1).max(10000).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).optional(),
});

const analyticsSchema = z.object({
  query: organizationQuery.extend({
    pipelineId: z.string().uuid().optional(),
  }).optional(),
});

module.exports = {
  createPipelineSchema,
  updatePipelineSchema,
  createStageSchema,
  updateStageSchema,
  createDealSchema,
  updateDealSchema,
  moveDealSchema,
  idParams,
  createActivitySchema,
  taskSchema,
  updateTaskSchema,
  listDealsSchema,
  listTasksSchema,
  analyticsSchema,
};
