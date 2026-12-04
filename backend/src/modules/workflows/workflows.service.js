const prisma = require("../../lib/prisma");
const repo = require("./workflows.repository");
const { isPrivateUrl } = require("./services/workflowSafety.service");

function workflowError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

const NODE_TYPES = [
  "trigger",
  "condition",
  "filter",
  "delay",
  "ai_classification",
  "ai_generation",
  "create_lead",
  "update_lead",
  "update_lead_score",
  "create_task",
  "assign_user",
  "add_tag",
  "send_email",
  "create_deal",
  "move_deal_stage",
  "notification",
  "webhook",
  "end",
];

const TRIGGER_TYPES = [
  "lead_created",
  "lead_score_changed",
  "email_received",
  "email_classified",
  "positive_reply_detected",
  "campaign_completed",
  "deal_stage_changed",
  "task_completed",
  "scheduled",
  "incoming_webhook",
  "manual",
];

const OPERATORS = ["equals", "not_equals", "greater_than", "less_than", "contains", "not_contains", "is_empty", "is_not_empty"];

function globalKillSwitchEnabled() {
  return ["1", "true", "yes", "on"].includes(String(process.env.AUTOMATION_KILL_SWITCH || "").toLowerCase());
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function evaluateCondition(config, context) {
  const field = config.field;
  const operator = config.operator || "equals";
  const value = config.value;
  const left = field ? context[field] : context.value;
  switch (operator) {
    case "greater_than":
      return Number(left) > Number(value);
    case "less_than":
      return Number(left) < Number(value);
    case "equals":
      return String(left) === String(value);
    case "not_equals":
      return String(left) !== String(value);
    case "contains":
      return String(left || "").toLowerCase().includes(String(value || "").toLowerCase());
    case "not_contains":
      return !String(left || "").toLowerCase().includes(String(value || "").toLowerCase());
    case "is_empty":
      return left === undefined || left === null || left === "";
    case "is_not_empty":
      return !(left === undefined || left === null || left === "");
    default:
      return false;
  }
}

function evaluateAndOr(config, context) {
  const conditions = Array.isArray(config.conditions) ? config.conditions : [];
  const mode = config.mode === "OR" ? "OR" : "AND";
  const results = conditions.map((condition) => evaluateCondition(condition, context));
  return mode === "OR" ? results.some(Boolean) : results.every(Boolean);
}

async function isSuppressed(organizationId, email) {
  if (!email) return false;
  const normalized = String(email).trim().toLowerCase();
  const [suppression, unsubscribe] = await Promise.all([
    prisma.emailSuppression.findFirst({ where: { organizationId, email: normalized } }),
    prisma.emailUnsubscribe.findFirst({ where: { organizationId, email: normalized } }),
  ]);
  return Boolean(suppression || unsubscribe);
}

async function executeNode(node, context) {
  const config = node.config || {};
  switch (node.type) {
    case "trigger":
      return { triggered: true };
    case "condition":
    case "filter":
      return { result: evaluateAndOr(config, context) };
    case "delay": {
      const seconds = Math.min(Math.max(Number(config.seconds || 0), 0), 5);
      await sleep(seconds * 1000);
      return { delayed: seconds };
    }
    case "ai_classification":
      return { classification: "unknown", note: "Classification requires a message id; skipped in generic workflow." };
    case "ai_generation":
      return { generated: false, note: "Generation requires lead context; skipped in generic workflow." };
    case "create_lead": {
      const leadsService = require("../leads/leads.service");
      const result = await leadsService.createLead({ organizationId: context.organizationId, actorId: context.actorId, data: config.data || {} });
      return { leadId: result.lead.id };
    }
    case "update_lead": {
      const leadsService = require("../leads/leads.service");
      const leadId = config.leadId || context.leadId;
      if (!leadId) throw new Error("update_lead requires a leadId");
      const lead = await leadsService.updateLead({ leadId, organizationId: context.organizationId, actorId: context.actorId, data: config.data || {} });
      return { leadId: lead.id };
    }
    case "update_lead_score": {
      const scoringService = require("../scoring/scoring.service");
      const leadId = config.leadId || context.leadId;
      if (!leadId) throw new Error("update_lead_score requires a leadId");
      const result = await scoringService.scoreLead({ organizationId: context.organizationId, leadId, actorId: context.actorId, useAi: false, force: true, reason: "WORKFLOW" });
      return { score: result.score.totalScore };
    }
    case "create_task": {
      const salesService = require("../sales/sales.service");
      const task = await salesService.createTask({ organizationId: context.organizationId, actorId: context.actorId, data: config.data || {} });
      return { taskId: task.id };
    }
    case "assign_user": {
      const leadsService = require("../leads/leads.service");
      const leadId = config.leadId || context.leadId;
      if (!leadId) throw new Error("assign_user requires a leadId");
      const lead = await leadsService.updateLead({ leadId, organizationId: context.organizationId, actorId: context.actorId, data: { ownerId: config.userId } });
      return { leadId: lead.id, ownerId: config.userId };
    }
    case "add_tag": {
      return { tag: config.tag, note: "Tag assignment requires lead and tag ids; recorded as recommendation." };
    }
    case "send_email": {
      const recipient = config.to || context.email;
      if (!recipient) throw new Error("send_email requires a recipient");
      if (await isSuppressed(context.organizationId, recipient)) {
        return { suppressed: true, recipient, note: "Recipient is unsubscribed or suppressed; email not sent." };
      }
      if (config.requiresApproval !== false) {
        await repo.createApproval({
          organizationId: context.organizationId,
          workflowId: context.workflowId,
          status: "PENDING",
          requestedById: context.actorId || null,
          notes: JSON.stringify({ type: "SEND_EMAIL", executionId: context.executionId, nodeId: node.id, recipient, subject: config.subject || null }),
        });
        return { awaitingApproval: true, recipient, note: "Email queued for human approval." };
      }
      const { enqueueEmails } = require("../emailDelivery/emailDelivery.service");
      await enqueueEmails({ organizationId: context.organizationId, actorId: context.actorId, input: { recipients: [{ email: recipient, subject: config.subject, htmlBody: config.htmlBody || config.body, textBody: config.textBody }] } });
      return { queued: true, recipient };
    }
    case "create_deal": {
      const salesService = require("../sales/sales.service");
      const deal = await salesService.createDeal({ organizationId: context.organizationId, actorId: context.actorId, data: config.data || {} });
      return { dealId: deal.id };
    }
    case "move_deal_stage": {
      const salesService = require("../sales/sales.service");
      const dealId = config.dealId || context.dealId;
      if (!dealId) throw new Error("move_deal_stage requires a dealId");
      const deal = await salesService.moveDeal({ organizationId: context.organizationId, id: dealId, actorId: context.actorId, stageId: config.stageId });
      return { dealId: deal.id, stageId: deal.stageId };
    }
    case "notification": {
      return { notified: true, message: config.message || "Workflow notification" };
    }
    case "webhook": {
      const url = config.url;
      if (!isPrivateUrl(url)) throw new Error("Unsafe webhook URL");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), Math.min(Math.max(Number(config.timeoutMs || 10000), 1000), 30000));
      try {
        const response = await fetch(url, {
          method: config.method || "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(config.body || context),
          signal: controller.signal,
        });
        return { status: response.status, ok: response.ok, url };
      } finally {
        clearTimeout(timeout);
      }
    }
    case "end":
      return { ended: true };
    default:
      throw new Error(`Unsupported node type: ${node.type}`);
  }
}

async function retryOperation(operation, { maxAttempts = 1, retryDelayMs = 0 } = {}) {
  const attempts = Math.min(Math.max(Number(maxAttempts) || 1, 1), 5);
  const delayMs = Math.min(Math.max(Number(retryDelayMs) || 0, 0), 5000);
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(delayMs);
    }
  }
  throw lastError;
}

async function executeNodeWithPolicy(node, context, executionId) {
  const config = node.config || {};
  const maxAttempts = Math.min(Math.max(Number(config.retryAttempts || 1), 1), 5);
  const retryDelayMs = Math.min(Math.max(Number(config.retryDelayMs || 250), 0), 5000);
  const timeoutMs = Math.min(Math.max(Number(config.timeoutMs || 30000), 1000), 120000);
  return retryOperation(async () => {
    return Promise.race([
      executeNode(node, { ...context, executionId }),
      sleep(timeoutMs).then(() => {
        throw new Error(`Node ${node.type} timed out after ${timeoutMs}ms`);
      }),
    ]);
  }, { maxAttempts, retryDelayMs });
}

async function executeWorkflow({ organizationId, workflowId, actorId = null, triggerType = "MANUAL", triggerPayload = {}, idempotencyKey = null, test = false }) {
  const workflow = await repo.findWorkflow(organizationId, workflowId);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  if (globalKillSwitchEnabled()) throw workflowError("Automation is disabled by the global kill switch", 400, "GLOBAL_KILL_SWITCH");
  if (workflow.killSwitch) throw workflowError("Workflow kill switch is enabled", 400, "KILL_SWITCH");
  if (workflow.status !== "PUBLISHED" && !test) throw workflowError("Workflow must be published before execution", 400, "NOT_PUBLISHED");

  if (idempotencyKey) {
    const existing = await prisma.workflowExecution.findUnique({ where: { idempotencyKey } });
    if (existing) {
      if (existing.organizationId !== organizationId) throw workflowError("Idempotency key already used", 409, "IDEMPOTENCY_CONFLICT");
      return repo.findExecution(organizationId, existing.id);
    }
  }

  const executionCount = await prisma.workflowExecution.count({ where: { workflowId } });
  if (executionCount >= workflow.executionLimit) throw workflowError("Execution limit reached", 400, "EXECUTION_LIMIT");

  let execution;
  try {
    execution = await repo.createExecution({
      organizationId,
      workflowId,
      version: workflow.currentVersion,
      status: "RUNNING",
      triggerType,
      triggerPayload,
      startedAt: new Date(),
      idempotencyKey: idempotencyKey || null,
    });
  } catch (error) {
    if (idempotencyKey && error.code === "P2002") {
      const existing = await prisma.workflowExecution.findUnique({ where: { idempotencyKey } });
      if (existing && existing.organizationId === organizationId) return repo.findExecution(organizationId, existing.id);
    }
    throw error;
  }

  const nodes = workflow.nodes;
  const connections = workflow.connections;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const adjacency = new Map();
  for (const node of nodes) adjacency.set(node.id, []);
  for (const connection of connections) {
    if (adjacency.has(connection.fromNodeId)) adjacency.get(connection.fromNodeId).push(connection);
  }

  const startNodes = nodes.filter((node) => node.type === "trigger");
  if (startNodes.length === 0) {
    await repo.updateExecution(execution.id, { status: "FAILED", completedAt: new Date(), error: "Workflow has no trigger node." });
    throw workflowError("Workflow has no trigger node", 400, "NO_TRIGGER");
  }

  const context = { organizationId, actorId, workflowId, executionId: execution.id, ...triggerPayload };
  let depth = 0;

  async function assertNotCancelled() {
    const current = await prisma.workflowExecution.findUnique({ where: { id: execution.id }, select: { status: true } });
    if (current && current.status === "CANCELLED") {
      throw workflowError("Execution cancelled", 400, "EXECUTION_CANCELLED");
    }
  }

  async function runNode(nodeId, currentContext, path) {
    if (depth > workflow.maxDepth) throw new Error("Maximum workflow depth exceeded");
    if (path.has(nodeId)) return; // prevent infinite loops on the current branch
    if (depth >= workflow.maxDepth) throw new Error("Maximum workflow depth exceeded");
    await assertNotCancelled();
    depth += 1;

    const node = nodeById.get(nodeId);
    if (!node) return;

    const nextPath = new Set(path);
    nextPath.add(nodeId);

    const step = await repo.createStep({ organizationId, executionId: execution.id, nodeId: node.id, status: "RUNNING", input: currentContext, startedAt: new Date() });
    let output = {};
    try {
      output = await executeNodeWithPolicy(node, currentContext, execution.id);
      await repo.updateStep(step.id, { status: "COMPLETED", output, completedAt: new Date() });
    } catch (error) {
      await repo.updateStep(step.id, { status: "FAILED", error: error.message, completedAt: new Date() });
      throw error;
    }

    if (node.type === "end") return;

    const nextConnections = adjacency.get(node.id) || [];
    let selected = nextConnections;
    if (node.type === "condition" || node.type === "filter") {
      const branch = output.result ? "true" : "false";
      const labelled = nextConnections.filter((connection) => connection.condition && connection.condition.branch !== undefined);
      if (labelled.length > 0) {
        selected = nextConnections.filter((connection) => String(connection.condition?.branch) === branch);
      } else if (node.type === "filter" && !output.result) {
        selected = [];
      } else {
        selected = nextConnections;
      }
    }

    const nextContext = { ...currentContext, ...output, lastNodeId: node.id };
    for (const connection of selected) {
      await runNode(connection.toNodeId, nextContext, nextPath);
    }
  }

  try {
    for (const startNode of startNodes) {
      await runNode(startNode.id, context, new Set());
    }
    await repo.updateExecution(execution.id, { status: "COMPLETED", completedAt: new Date(), depth });
  } catch (error) {
    const status = error.code === "EXECUTION_CANCELLED" ? "CANCELLED" : "FAILED";
    await repo.updateExecution(execution.id, { status, completedAt: new Date(), error: error.message, depth });
    throw error;
  }

  return repo.findExecution(organizationId, execution.id);
}

function validateNodeConfig(node, errors) {
  const config = node.config || {};
  if (!NODE_TYPES.includes(node.type)) {
    errors.push(`Unsupported node type: ${node.type}`);
    return;
  }
  switch (node.type) {
    case "trigger":
      if (config.triggerType && !TRIGGER_TYPES.includes(config.triggerType)) errors.push(`Unsupported trigger type: ${config.triggerType}`);
      break;
    case "condition":
    case "filter":
      if (Array.isArray(config.conditions)) {
        if (config.conditions.length === 0) errors.push(`${node.type} node "${node.label || node.nodeKey}" has no conditions.`);
        for (const condition of config.conditions) {
          if (condition.operator && !OPERATORS.includes(condition.operator)) errors.push(`Unsupported operator: ${condition.operator}`);
        }
      } else if (!config.field) {
        errors.push(`${node.type} node "${node.label || node.nodeKey}" requires a field or conditions.`);
      } else if (config.operator && !OPERATORS.includes(config.operator)) {
        errors.push(`Unsupported operator: ${config.operator}`);
      }
      break;
    case "delay":
      if (config.seconds !== undefined && (Number.isNaN(Number(config.seconds)) || Number(config.seconds) < 0)) errors.push(`Delay node "${node.label || node.nodeKey}" has an invalid duration.`);
      break;
    case "webhook":
      if (!config.url) errors.push(`Webhook node "${node.label || node.nodeKey}" requires a URL.`);
      else if (!isPrivateUrl(config.url)) errors.push(`Webhook node "${node.label || node.nodeKey}" points at an unsafe URL.`);
      break;
    case "send_email":
      if (!config.to && !config.useContextRecipient) errors.push(`Send email node "${node.label || node.nodeKey}" requires a recipient.`);
      break;
    default:
      break;
  }
}

async function validateWorkflow({ organizationId, workflowId }) {
  const workflow = await repo.findWorkflow(organizationId, workflowId);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  const errors = [];
  if (!workflow.nodes.length) errors.push("Workflow has no nodes.");
  if (!workflow.nodes.some((node) => node.type === "trigger")) errors.push("Workflow needs at least one trigger node.");
  if (!workflow.nodes.some((node) => node.type === "end")) errors.push("Workflow should include an end node.");

  const nodeIds = new Set(workflow.nodes.map((node) => node.id));
  for (const connection of workflow.connections) {
    if (!nodeIds.has(connection.fromNodeId) || !nodeIds.has(connection.toNodeId)) errors.push("Workflow contains a connection to a missing node.");
  }

  const adjacency = new Map();
  for (const node of workflow.nodes) adjacency.set(node.id, []);
  for (const connection of workflow.connections) {
    if (adjacency.has(connection.fromNodeId)) adjacency.get(connection.fromNodeId).push(connection.toNodeId);
  }
  const visited = new Set();
  const stack = new Set();
  function dfs(nodeId) {
    if (stack.has(nodeId)) return true;
    if (visited.has(nodeId)) return false;
    visited.add(nodeId);
    stack.add(nodeId);
    for (const next of adjacency.get(nodeId) || []) {
      if (dfs(next)) return true;
    }
    stack.delete(nodeId);
    return false;
  }
  for (const node of workflow.nodes) {
    if (dfs(node.id)) {
      errors.push("Workflow contains a cycle.");
      break;
    }
  }

  for (const node of workflow.nodes) validateNodeConfig(node, errors);

  return { valid: errors.length === 0, errors };
}

async function publishWorkflow({ organizationId, id, actorId }) {
  const workflow = await repo.findWorkflow(organizationId, id);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  const validation = await validateWorkflow({ organizationId, workflowId: id });
  if (!validation.valid) throw workflowError(`Workflow is invalid: ${validation.errors.join(" ")}`, 400, "INVALID_WORKFLOW");
  const version = workflow.currentVersion + 1;
  await repo.createVersion({ organizationId, workflowId: id, version, definition: { nodes: workflow.nodes, connections: workflow.connections }, publishedById: actorId });
  const updated = await repo.updateWorkflow(id, { status: "PUBLISHED", currentVersion: version });
  await repo.createApproval({ organizationId, workflowId: id, status: "APPROVED", requestedById: actorId, approvedById: actorId, notes: "Publish approval" });
  return repo.findWorkflow(organizationId, updated.id);
}

async function pauseWorkflow({ organizationId, id }) {
  const workflow = await repo.findWorkflow(organizationId, id);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  const updated = await repo.updateWorkflow(id, { status: "PAUSED" });
  return repo.findWorkflow(organizationId, updated.id);
}

async function resumeWorkflow({ organizationId, id }) {
  const workflow = await repo.findWorkflow(organizationId, id);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  const updated = await repo.updateWorkflow(id, { status: "PUBLISHED" });
  return repo.findWorkflow(organizationId, updated.id);
}

async function duplicateWorkflow({ organizationId, id, actorId }) {
  const workflow = await repo.findWorkflow(organizationId, id);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  const copy = await repo.createWorkflow({ organizationId, createdById: actorId, name: `${workflow.name} copy`, description: workflow.description, status: "DRAFT", currentVersion: 1, maxDepth: workflow.maxDepth, executionLimit: workflow.executionLimit, killSwitch: false });
  const keyMap = new Map();
  for (const node of workflow.nodes) {
    const newNode = await repo.createNode({ organizationId, workflowId: copy.id, nodeKey: node.nodeKey, type: node.type, label: node.label, positionX: node.positionX, positionY: node.positionY, config: node.config });
    keyMap.set(node.id, newNode.id);
  }
  for (const connection of workflow.connections) {
    await repo.createConnection({ organizationId, workflowId: copy.id, fromNodeId: keyMap.get(connection.fromNodeId), toNodeId: keyMap.get(connection.toNodeId), condition: connection.condition });
  }
  return repo.findWorkflow(organizationId, copy.id);
}

async function testWorkflow({ organizationId, id, actorId, payload }) {
  return executeWorkflow({ organizationId, workflowId: id, actorId, triggerType: "TEST", triggerPayload: payload || {}, test: true });
}

async function dispatchEvent({ organizationId, triggerType, payload = {}, actorId = null, idempotencyKey = null }) {
  if (!TRIGGER_TYPES.includes(triggerType)) throw workflowError(`Unsupported trigger type: ${triggerType}`, 400, "INVALID_TRIGGER");
  if (globalKillSwitchEnabled()) throw workflowError("Automation is disabled by the global kill switch", 400, "GLOBAL_KILL_SWITCH");
  const workflows = await prisma.workflow.findMany({
    where: { organizationId, status: "PUBLISHED", killSwitch: false },
    include: { nodes: true, connections: true },
  });
  const matching = workflows.filter((workflow) =>
    workflow.nodes.some((node) => node.type === "trigger" && (!node.config || !node.config.triggerType || node.config.triggerType === triggerType)),
  );
  const executions = [];
  for (const workflow of matching) {
    try {
      const execution = await executeWorkflow({
        organizationId,
        workflowId: workflow.id,
        actorId,
        triggerType,
        triggerPayload: payload,
        idempotencyKey: idempotencyKey ? `${idempotencyKey}:${workflow.id}` : null,
      });
      executions.push({ workflowId: workflow.id, executionId: execution.id, status: execution.status });
    } catch (error) {
      executions.push({ workflowId: workflow.id, error: error.message, code: error.code || null });
    }
  }
  return { triggered: matching.length, executions };
}

async function createWorkflow({ organizationId, actorId, data }) {
  const name = String(data.name || "").trim();
  if (!name) throw workflowError("Workflow name is required", 400, "MISSING_NAME");
  const workflow = await repo.createWorkflow({ organizationId, createdById: actorId, name, description: data.description || null, status: "DRAFT", currentVersion: 1, maxDepth: data.maxDepth || 25, executionLimit: data.executionLimit || 1000, killSwitch: false });
  return repo.findWorkflow(organizationId, workflow.id);
}

async function getWorkflow({ organizationId, id }) {
  const workflow = await repo.findWorkflow(organizationId, id);
  if (!workflow) throw workflowError("Workflow not found", 404, "WORKFLOW_NOT_FOUND");
  return workflow;
}

async function listWorkflows(organizationId) {
  return repo.listWorkflows(organizationId);
}

async function updateWorkflow({ organizationId, id, data }) {
  const workflow = await getWorkflow({ organizationId, id });
  if (data.nodes || data.connections) {
    await repo.deleteConnections(workflow.id);
    await repo.deleteNodes(workflow.id);
    const nodeByKey = new Map();
    for (const node of data.nodes || []) {
      const clientKey = node.id || node.nodeKey;
      const newNode = await repo.createNode({ organizationId, workflowId: workflow.id, nodeKey: clientKey, type: node.type, label: node.label, positionX: node.position?.x || node.positionX || 0, positionY: node.position?.y || node.positionY || 0, config: node.config || node.data || {} });
      nodeByKey.set(clientKey, newNode);
    }
    for (const connection of data.connections || []) {
      const fromKey = connection.source || connection.fromNodeId;
      const toKey = connection.target || connection.toNodeId;
      const fromNode = nodeByKey.get(fromKey);
      const toNode = nodeByKey.get(toKey);
      if (!fromNode || !toNode) continue;
      await repo.createConnection({ organizationId, workflowId: workflow.id, fromNodeId: fromNode.id, toNodeId: toNode.id, condition: connection.condition || null });
    }
  }
  const updated = await repo.updateWorkflow(id, {
    name: data.name !== undefined ? String(data.name).trim() : workflow.name,
    description: data.description !== undefined ? data.description : workflow.description,
    maxDepth: data.maxDepth !== undefined ? data.maxDepth : workflow.maxDepth,
    executionLimit: data.executionLimit !== undefined ? data.executionLimit : workflow.executionLimit,
    killSwitch: data.killSwitch !== undefined ? Boolean(data.killSwitch) : workflow.killSwitch,
  });
  return repo.findWorkflow(organizationId, updated.id);
}

async function deleteWorkflow({ organizationId, id }) {
  const workflow = await getWorkflow({ organizationId, id });
  await repo.deleteWorkflow(workflow.id);
  return { deleted: true, id: workflow.id };
}

async function listExecutions({ organizationId, workflowId }) {
  return repo.listExecutions(organizationId, workflowId);
}

async function getExecution({ organizationId, id }) {
  const execution = await repo.findExecution(organizationId, id);
  if (!execution) throw workflowError("Execution not found", 404, "EXECUTION_NOT_FOUND");
  return execution;
}

async function cancelExecution({ organizationId, id }) {
  const execution = await repo.findExecution(organizationId, id);
  if (!execution) throw workflowError("Execution not found", 404, "EXECUTION_NOT_FOUND");
  if (!["PENDING", "RUNNING"].includes(execution.status)) throw workflowError("Only pending or running executions can be cancelled", 400, "NOT_CANCELLABLE");
  await repo.updateExecution(id, { status: "CANCELLED", completedAt: new Date(), error: "Cancelled by user" });
  return repo.findExecution(organizationId, id);
}

async function listVersions({ organizationId, workflowId }) {
  const workflow = await getWorkflow({ organizationId, id: workflowId });
  return repo.listVersions(workflow.id);
}

async function restoreVersion({ organizationId, workflowId, version }) {
  const workflow = await getWorkflow({ organizationId, id: workflowId });
  const versions = await repo.listVersions(workflow.id);
  const target = versions.find((item) => item.version === Number(version));
  if (!target) throw workflowError("Workflow version not found", 404, "VERSION_NOT_FOUND");
  const definition = target.definition || {};
  const nodes = Array.isArray(definition.nodes) ? definition.nodes : [];
  const connections = Array.isArray(definition.connections) ? definition.connections : [];
  await repo.deleteConnections(workflow.id);
  await repo.deleteNodes(workflow.id);
  const idMap = new Map();
  for (const node of nodes) {
    const created = await repo.createNode({ organizationId, workflowId: workflow.id, nodeKey: node.nodeKey || node.id, type: node.type, label: node.label, positionX: node.positionX || 0, positionY: node.positionY || 0, config: node.config || {} });
    idMap.set(node.id, created.id);
  }
  for (const connection of connections) {
    await repo.createConnection({ organizationId, workflowId: workflow.id, fromNodeId: idMap.get(connection.fromNodeId), toNodeId: idMap.get(connection.toNodeId), condition: connection.condition || null });
  }
  return repo.findWorkflow(organizationId, workflow.id);
}

module.exports = {
  NODE_TYPES,
  TRIGGER_TYPES,
  createWorkflow,
  listWorkflows,
  getWorkflow,
  updateWorkflow,
  deleteWorkflow,
  validateWorkflow,
  publishWorkflow,
  pauseWorkflow,
  resumeWorkflow,
  duplicateWorkflow,
  testWorkflow,
  executeWorkflow,
  dispatchEvent,
  listExecutions,
  getExecution,
  cancelExecution,
  listVersions,
  restoreVersion,
  retryOperation,
};
