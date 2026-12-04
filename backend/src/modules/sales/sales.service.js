const repo = require("./sales.repository");

const DEFAULT_STAGES = [
  { name: "New Lead", position: 0, isWon: false, isLost: false },
  { name: "Contacted", position: 1 },
  { name: "Responded", position: 2 },
  { name: "Qualified", position: 3 },
  { name: "Discovery Meeting", position: 4 },
  { name: "Proposal Sent", position: 5 },
  { name: "Negotiation", position: 6 },
  { name: "Won", position: 7, isWon: true },
  { name: "Lost", position: 8, isLost: true },
];

function salesError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

async function ensureDefaultPipeline(organizationId, actorId) {
  const pipelines = await repo.listPipelines(organizationId);
  if (pipelines.length) return pipelines[0];
  const pipeline = await repo.createPipeline({ organizationId, createdById: actorId, name: "Default Sales Pipeline", isDefault: true });
  for (const stage of DEFAULT_STAGES) {
    await repo.createStage({ organizationId, pipelineId: pipeline.id, name: stage.name, position: stage.position, isWon: Boolean(stage.isWon), isLost: Boolean(stage.isLost) });
  }
  return repo.findPipeline(organizationId, pipeline.id);
}

async function listPipelines(organizationId, actorId) {
  let pipelines = await repo.listPipelines(organizationId);
  if (!pipelines.length) {
    await ensureDefaultPipeline(organizationId, actorId);
    pipelines = await repo.listPipelines(organizationId);
  }
  return pipelines;
}

async function getPipeline(organizationId, id) {
  const pipeline = await repo.findPipeline(organizationId, id);
  if (!pipeline) throw salesError("Pipeline not found", 404, "PIPELINE_NOT_FOUND");
  return pipeline;
}

async function createPipeline({ organizationId, actorId, data }) {
  const name = String(data.name || "").trim();
  if (!name) throw salesError("Pipeline name is required", 400, "MISSING_NAME");
  const pipeline = await repo.createPipeline({ organizationId, createdById: actorId, name, description: data.description || null, isDefault: Boolean(data.isDefault) });
  return repo.findPipeline(organizationId, pipeline.id);
}

async function updatePipeline({ organizationId, id, data }) {
  const pipeline = await getPipeline(organizationId, id);
  const updated = await repo.updatePipeline(pipeline.id, {
    name: data.name !== undefined ? String(data.name).trim() : pipeline.name,
    description: data.description !== undefined ? data.description : pipeline.description,
    isDefault: data.isDefault !== undefined ? Boolean(data.isDefault) : pipeline.isDefault,
  });
  return repo.findPipeline(organizationId, updated.id);
}

async function createStage({ organizationId, pipelineId, data }) {
  const pipeline = await getPipeline(organizationId, pipelineId);
  const name = String(data.name || "").trim();
  if (!name) throw salesError("Stage name is required", 400, "MISSING_NAME");
  const stage = await repo.createStage({
    organizationId,
    pipelineId: pipeline.id,
    name,
    position: Number.isInteger(data.position) ? data.position : pipeline.stages.length,
    color: data.color || null,
    isActive: data.isActive !== false,
    isWon: Boolean(data.isWon),
    isLost: Boolean(data.isLost),
  });
  return stage;
}

async function updateStage({ organizationId, id, data }) {
  const stage = await repo.findStage(organizationId, id);
  if (!stage) throw salesError("Stage not found", 404, "STAGE_NOT_FOUND");
  return repo.updateStage(id, {
    name: data.name !== undefined ? String(data.name).trim() : stage.name,
    position: data.position !== undefined ? data.position : stage.position,
    color: data.color !== undefined ? data.color : stage.color,
    isActive: data.isActive !== undefined ? Boolean(data.isActive) : stage.isActive,
    isWon: data.isWon !== undefined ? Boolean(data.isWon) : stage.isWon,
    isLost: data.isLost !== undefined ? Boolean(data.isLost) : stage.isLost,
  });
}

async function createDeal({ organizationId, actorId, data }) {
  const name = String(data.name || "").trim();
  if (!name) throw salesError("Deal name is required", 400, "MISSING_NAME");
  const pipeline = await getPipeline(organizationId, data.pipelineId);
  const stage = pipeline.stages.find((item) => item.id === data.stageId) || pipeline.stages[0];
  if (!stage) throw salesError("Pipeline has no stages", 400, "NO_STAGES");

  const deal = await repo.createDeal({
    organizationId,
    pipelineId: pipeline.id,
    stageId: stage.id,
    leadId: data.leadId || null,
    assignedUserId: data.assignedUserId || actorId,
    name,
    value: data.value !== undefined ? data.value : 0,
    currency: data.currency || "USD",
    probability: Number.isInteger(data.probability) ? data.probability : 0,
    expectedCloseDate: data.expectedCloseDate ? new Date(data.expectedCloseDate) : null,
    description: data.description || null,
    source: data.source || null,
    services: Array.isArray(data.services) ? data.services : [],
    nextAction: data.nextAction || null,
    lastContactedAt: data.lastContactedAt ? new Date(data.lastContactedAt) : null,
    priority: data.priority || "MEDIUM",
  });

  await repo.createActivity({ organizationId, dealId: deal.id, actorId, type: "NOTE", description: "Deal created.", metadata: { stage: stage.name } });
  return repo.findDeal(organizationId, deal.id);
}

async function getDeal(organizationId, id) {
  const deal = await repo.findDeal(organizationId, id);
  if (!deal) throw salesError("Deal not found", 404, "DEAL_NOT_FOUND");
  return deal;
}

async function updateDeal({ organizationId, id, actorId, data }) {
  const deal = await getDeal(organizationId, id);
  const updated = await repo.updateDeal(id, {
    name: data.name !== undefined ? String(data.name).trim() : deal.name,
    value: data.value !== undefined ? data.value : deal.value,
    currency: data.currency || deal.currency,
    probability: data.probability !== undefined ? data.probability : deal.probability,
    expectedCloseDate: data.expectedCloseDate !== undefined ? (data.expectedCloseDate ? new Date(data.expectedCloseDate) : null) : deal.expectedCloseDate,
    description: data.description !== undefined ? data.description : deal.description,
    source: data.source !== undefined ? data.source : deal.source,
    services: data.services !== undefined ? data.services : deal.services,
    nextAction: data.nextAction !== undefined ? data.nextAction : deal.nextAction,
    lastContactedAt: data.lastContactedAt !== undefined ? (data.lastContactedAt ? new Date(data.lastContactedAt) : null) : deal.lastContactedAt,
    priority: data.priority || deal.priority,
    assignedUserId: data.assignedUserId !== undefined ? data.assignedUserId : deal.assignedUserId,
    lostReason: data.lostReason !== undefined ? data.lostReason : deal.lostReason,
  });
  await repo.createActivity({ organizationId, dealId: id, actorId, type: "NOTE", description: "Deal updated.", metadata: { changes: Object.keys(data || {}) } });
  return repo.findDeal(organizationId, updated.id);
}

async function moveDeal({ organizationId, id, actorId, stageId, lostReason }) {
  const deal = await getDeal(organizationId, id);
  const toStage = await repo.findStage(organizationId, stageId);
  if (!toStage || toStage.pipelineId !== deal.pipelineId) throw salesError("Invalid target stage", 400, "INVALID_STAGE");
  if (deal.stageId === stageId) return deal;

  const fromStage = deal.stage;
  await repo.updateDeal(id, {
    stageId,
    closedAt: toStage.isWon || toStage.isLost ? new Date() : null,
    lostReason: toStage.isLost ? (lostReason || deal.lostReason) : deal.lostReason,
  });
  await repo.createStageHistory({ organizationId, dealId: id, fromStageId: deal.stageId, toStageId: stageId, changedById: actorId });
  await repo.createActivity({ organizationId, dealId: id, actorId, type: "STAGE_CHANGED", description: `Stage changed from ${fromStage.name} to ${toStage.name}.`, metadata: { from: fromStage.name, to: toStage.name } });
  if (toStage.isWon) await repo.createActivity({ organizationId, dealId: id, actorId, type: "DEAL_WON", description: "Deal marked as won." });
  if (toStage.isLost) await repo.createActivity({ organizationId, dealId: id, actorId, type: "DEAL_LOST", description: "Deal marked as lost." });
  return repo.findDeal(organizationId, id);
}

async function listDeals({ organizationId, filters }) {
  const skip = ((filters.page || 1) - 1) * (filters.limit || 25);
  const [items, total] = await Promise.all([
    repo.listDeals({ organizationId, pipelineId: filters.pipelineId, stageId: filters.stageId, assignedUserId: filters.assignedUserId, search: filters.search, minValue: filters.minValue, maxValue: filters.maxValue, from: filters.from, to: filters.to, skip, take: filters.limit || 25 }),
    repo.countDeals({ organizationId, pipelineId: filters.pipelineId, stageId: filters.stageId, assignedUserId: filters.assignedUserId, search: filters.search, minValue: filters.minValue, maxValue: filters.maxValue, from: filters.from, to: filters.to }),
  ]);
  return { items, pagination: { page: filters.page || 1, limit: filters.limit || 25, total, totalPages: Math.ceil(total / (filters.limit || 25)) } };
}

async function createActivity({ organizationId, dealId, actorId, data }) {
  const deal = await getDeal(organizationId, dealId);
  const activity = await repo.createActivity({ organizationId, dealId: deal.id, actorId, type: data.type || "NOTE", description: data.description || "", metadata: data.metadata || null });
  return activity;
}

async function listActivities(organizationId, dealId) {
  await getDeal(organizationId, dealId);
  return repo.listActivities(dealId);
}

async function createTask({ organizationId, actorId, data }) {
  const title = String(data.title || "").trim();
  if (!title) throw salesError("Task title is required", 400, "MISSING_TITLE");
  const task = await repo.createTask({
    organizationId,
    dealId: data.dealId || null,
    leadId: data.leadId || null,
    createdById: actorId,
    assignedUserId: data.assignedUserId || actorId,
    title,
    description: data.description || null,
    type: data.type || "CUSTOM",
    status: "OPEN",
    priority: data.priority || "MEDIUM",
    dueAt: data.dueAt ? new Date(data.dueAt) : null,
    reminderAt: data.reminderAt ? new Date(data.reminderAt) : null,
  });
  if (data.dealId) {
    await repo.createActivity({ organizationId, dealId: data.dealId, actorId, type: "TASK", description: `Task created: ${title}.` });
  }
  return task;
}

async function listTasks({ organizationId, filters }) {
  const skip = ((filters.page || 1) - 1) * (filters.limit || 25);
  const [items, total] = await Promise.all([
    repo.listTasks({ organizationId, dealId: filters.dealId, assignedUserId: filters.assignedUserId, status: filters.status, skip, take: filters.limit || 25 }),
    repo.countTasks({ organizationId, dealId: filters.dealId, assignedUserId: filters.assignedUserId, status: filters.status }),
  ]);
  return { items, pagination: { page: filters.page || 1, limit: filters.limit || 25, total, totalPages: Math.ceil(total / (filters.limit || 25)) } };
}

async function getTask(organizationId, id) {
  const task = await repo.findTask(organizationId, id);
  if (!task) throw salesError("Task not found", 404, "TASK_NOT_FOUND");
  return task;
}

async function updateTask({ organizationId, id, data }) {
  const task = await getTask(organizationId, id);
  const updated = await repo.updateTask(id, {
    title: data.title !== undefined ? String(data.title).trim() : task.title,
    description: data.description !== undefined ? data.description : task.description,
    type: data.type || task.type,
    status: data.status || task.status,
    priority: data.priority || task.priority,
    dueAt: data.dueAt !== undefined ? (data.dueAt ? new Date(data.dueAt) : null) : task.dueAt,
    reminderAt: data.reminderAt !== undefined ? (data.reminderAt ? new Date(data.reminderAt) : null) : task.reminderAt,
    completedAt: data.status === "COMPLETED" ? new Date() : (data.status ? null : task.completedAt),
    assignedUserId: data.assignedUserId !== undefined ? data.assignedUserId : task.assignedUserId,
  });
  return repo.findTask(organizationId, updated.id);
}

async function getAnalytics({ organizationId, pipelineId }) {
  const deals = await repo.listDeals({ organizationId, pipelineId, skip: 0, take: 100000 });
  const totalPipelineValue = deals.filter((deal) => !deal.stage.isWon && !deal.stage.isLost).reduce((sum, deal) => sum + Number(deal.value), 0);
  const weightedPipelineValue = deals.filter((deal) => !deal.stage.isWon && !deal.stage.isLost).reduce((sum, deal) => sum + Number(deal.value) * (deal.probability / 100), 0);
  const wonDeals = deals.filter((deal) => deal.stage.isWon);
  const lostDeals = deals.filter((deal) => deal.stage.isLost);
  const wonValue = wonDeals.reduce((sum, deal) => sum + Number(deal.value), 0);
  const lostValue = lostDeals.reduce((sum, deal) => sum + Number(deal.value), 0);
  const closedCount = wonDeals.length + lostDeals.length;
  const winRate = closedCount ? Math.round((wonDeals.length / closedCount) * 1000) / 10 : 0;
  const averageDealSize = deals.length ? Math.round((deals.reduce((sum, deal) => sum + Number(deal.value), 0) / deals.length) * 100) / 100 : 0;
  const byStage = {};
  for (const deal of deals) {
    byStage[deal.stage.name] = (byStage[deal.stage.name] || 0) + 1;
  }
  return {
    totalDeals: deals.length,
    openDeals: deals.filter((deal) => !deal.stage.isWon && !deal.stage.isLost).length,
    wonDeals: wonDeals.length,
    lostDeals: lostDeals.length,
    totalPipelineValue,
    weightedPipelineValue,
    wonValue,
    lostValue,
    winRate,
    averageDealSize,
    byStage,
  };
}

module.exports = {
  ensureDefaultPipeline,
  listPipelines,
  getPipeline,
  createPipeline,
  updatePipeline,
  createStage,
  updateStage,
  createDeal,
  getDeal,
  updateDeal,
  moveDeal,
  listDeals,
  createActivity,
  listActivities,
  createTask,
  listTasks,
  getTask,
  updateTask,
  getAnalytics,
};
