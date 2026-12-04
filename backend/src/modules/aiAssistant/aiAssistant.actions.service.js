const prisma = require("../../lib/prisma");
const leadsService = require("../leads/leads.service");
const salesService = require("../sales/sales.service");
const aiEmailRepo = require("../aiEmail/aiEmail.repository");
const { truncate } = require("./aiAssistant.context.service");

const ACTION_TYPES = [
  "CREATE_TASK",
  "ASSIGN_LEAD",
  "UPDATE_LEAD_STATUS",
  "ADD_LEAD_NOTE",
  "CREATE_EMAIL_DRAFT",
  "CREATE_DEAL",
  "SUMMARIZE_CONVERSATION",
];

// Actions that could reach the outside world or destroy data are deliberately
// absent. The assistant can propose these only; it can never send, delete or
// change permissions.
const FORBIDDEN_ACTION_PATTERN = /delete|remove|send|permission|role|invite|export|execute|ssh|shell/i;
const LEAD_STATUSES = ["NEW", "CONTACTED", "VERIFIED", "QUALIFIED", "WON", "LOST"];

function actionError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function cleanText(value, max = 2000) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, max);
}

function ensureActionAllowed(actionType) {
  const normalized = String(actionType || "").toUpperCase();
  if (FORBIDDEN_ACTION_PATTERN.test(normalized)) {
    throw actionError("This action is not permitted", 403, "ACTION_FORBIDDEN");
  }
  if (!ACTION_TYPES.includes(normalized)) {
    throw actionError(`Unsupported action: ${actionType}`, 400, "ACTION_UNSUPPORTED");
  }
  return normalized;
}

async function requireLead(organizationId, leadId) {
  if (!leadId) throw actionError("leadId is required for this action", 400, "LEAD_REQUIRED");
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId, deletedAt: null } });
  if (!lead) throw actionError("Lead not found", 404, "LEAD_NOT_FOUND");
  return lead;
}

async function requireDeal(organizationId, dealId) {
  if (!dealId) throw actionError("dealId is required for this action", 400, "DEAL_REQUIRED");
  const deal = await prisma.deal.findFirst({ where: { id: dealId, organizationId } });
  if (!deal) throw actionError("Deal not found", 404, "DEAL_NOT_FOUND");
  return deal;
}

async function requireConversation(organizationId, conversationId) {
  if (!conversationId) throw actionError("conversationId is required", 400, "CONVERSATION_REQUIRED");
  const conversation = await prisma.emailConversation.findFirst({
    where: { id: conversationId, organizationId },
    include: { messages: { orderBy: { createdAt: "asc" }, take: 20 } },
  });
  if (!conversation) throw actionError("Email conversation not found", 404, "CONVERSATION_NOT_FOUND");
  return conversation;
}

function normalizePayload(actionType, payload = {}) {
  switch (actionType) {
    case "CREATE_TASK":
      return {
        title: cleanText(payload.title, 200),
        description: cleanText(payload.description, 2000) || null,
        leadId: payload.leadId || null,
        dealId: payload.dealId || null,
        priority: ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(payload.priority) ? payload.priority : "MEDIUM",
        dueAt: payload.dueAt || null,
      };
    case "ASSIGN_LEAD":
      return { leadId: payload.leadId, assignedUserId: payload.assignedUserId || payload.userId };
    case "UPDATE_LEAD_STATUS":
      return { leadId: payload.leadId, status: String(payload.status || "").toUpperCase() };
    case "ADD_LEAD_NOTE":
      return { leadId: payload.leadId, content: cleanText(payload.content, 2000) };
    case "CREATE_EMAIL_DRAFT":
      return {
        leadId: payload.leadId || null,
        subject: cleanText(payload.subject, 300),
        body: cleanText(payload.body, 12000),
        tone: ["PROFESSIONAL", "FRIENDLY", "DIRECT", "CONSULTATIVE"].includes(payload.tone) ? payload.tone : "PROFESSIONAL",
      };
    case "CREATE_DEAL":
      return {
        name: cleanText(payload.name, 200),
        leadId: payload.leadId || null,
        value: Number.isFinite(Number(payload.value)) ? Number(payload.value) : 0,
        currency: cleanText(payload.currency, 8) || "USD",
        probability: Number.isFinite(Number(payload.probability)) ? Math.max(0, Math.min(100, Number(payload.probability))) : 0,
        expectedCloseDate: payload.expectedCloseDate || null,
        description: cleanText(payload.description, 4000) || null,
        services: Array.isArray(payload.services) ? payload.services.map((s) => cleanText(s, 80)).filter(Boolean).slice(0, 20) : [],
      };
    case "SUMMARIZE_CONVERSATION":
      return { conversationId: payload.conversationId || payload.emailConversationId };
    default:
      return payload;
  }
}

function validatePayload(actionType, payload) {
  const normalized = normalizePayload(actionType, payload);
  if (actionType === "CREATE_TASK" && !normalized.title) throw actionError("Task title is required", 400, "MISSING_TITLE");
  if (actionType === "ASSIGN_LEAD" && (!normalized.leadId || !normalized.assignedUserId)) {
    throw actionError("Lead and assignee are required", 400, "MISSING_ASSIGNEE");
  }
  if (actionType === "UPDATE_LEAD_STATUS") {
    if (!normalized.leadId) throw actionError("Lead is required", 400, "LEAD_REQUIRED");
    if (!LEAD_STATUSES.includes(normalized.status)) throw actionError("Invalid lead status", 400, "INVALID_STATUS");
  }
  if (actionType === "ADD_LEAD_NOTE") {
    if (!normalized.leadId || !normalized.content) throw actionError("Lead and note content are required", 400, "MISSING_NOTE");
  }
  if (actionType === "CREATE_EMAIL_DRAFT") {
    if (!normalized.subject || !normalized.body) throw actionError("Email subject and body are required", 400, "MISSING_EMAIL_CONTENT");
  }
  if (actionType === "CREATE_DEAL" && !normalized.name) throw actionError("Deal name is required", 400, "MISSING_DEAL_NAME");
  return normalized;
}

function describeAction(actionType, payload) {
  const p = normalizePayload(actionType, payload);
  switch (actionType) {
    case "CREATE_TASK":
      return `Create task “${p.title}”${p.dueAt ? ` due ${p.dueAt}` : ""}`;
    case "ASSIGN_LEAD":
      return "Assign the lead to another teammate";
    case "UPDATE_LEAD_STATUS":
      return `Change lead status to ${p.status}`;
    case "ADD_LEAD_NOTE":
      return `Add a note: “${truncate(p.content, 120)}”`;
    case "CREATE_EMAIL_DRAFT":
      return `Create an email draft titled “${p.subject}”`;
    case "CREATE_DEAL":
      return `Create deal “${p.name}”`;
    case "SUMMARIZE_CONVERSATION":
      return "Summarize the email conversation";
    default:
      return actionType;
  }
}

async function executeAction({ organizationId, actorId, actionType, payload }) {
  const type = ensureActionAllowed(actionType);
  const p = validatePayload(type, payload);

  switch (type) {
    case "CREATE_TASK": {
      if (p.leadId) await requireLead(organizationId, p.leadId);
      if (p.dealId) await requireDeal(organizationId, p.dealId);
      const task = await salesService.createTask({
        organizationId,
        actorId,
        data: { ...p, type: "CUSTOM" },
      });
      return { resultType: "task", resultId: task.id, result: { id: task.id, title: task.title, dueAt: task.dueAt } };
    }
    case "ASSIGN_LEAD": {
      await requireLead(organizationId, p.leadId);
      const membership = await prisma.membership.findFirst({
        where: { organizationId, userId: p.assignedUserId, status: "ACTIVE" },
      });
      if (!membership) throw actionError("Assignee is not a member of this organization", 404, "ASSIGNEE_NOT_FOUND");
      const lead = await leadsService.updateLead({
        leadId: p.leadId,
        organizationId,
        actorId,
        data: { ownerId: p.assignedUserId },
      });
      return { resultType: "lead", resultId: lead.id, result: { id: lead.id, ownerId: lead.ownerId } };
    }
    case "UPDATE_LEAD_STATUS": {
      await requireLead(organizationId, p.leadId);
      const lead = await leadsService.updateLead({
        leadId: p.leadId,
        organizationId,
        actorId,
        data: { status: p.status },
      });
      return { resultType: "lead", resultId: lead.id, result: { id: lead.id, status: lead.status } };
    }
    case "ADD_LEAD_NOTE": {
      await requireLead(organizationId, p.leadId);
      const note = await leadsService.createNote({
        leadId: p.leadId,
        organizationId,
        authorId: actorId,
        content: p.content,
      });
      return { resultType: "lead_note", resultId: note.id, result: { id: note.id, leadId: note.leadId } };
    }
    case "CREATE_EMAIL_DRAFT": {
      if (p.leadId) await requireLead(organizationId, p.leadId);
      const draft = await aiEmailRepo.createDraft({
        organizationId,
        leadId: p.leadId,
        createdById: actorId,
        title: p.subject.slice(0, 160),
        subject: p.subject,
        body: p.body,
        tone: p.tone,
        generationMethod: "RULE_BASED",
        status: "DRAFT",
        contextSnapshot: { createdBy: "ai_assistant" },
      });
      return { resultType: "email_draft", resultId: draft.id, result: { id: draft.id, subject: draft.subject, status: draft.status } };
    }
    case "CREATE_DEAL": {
      if (p.leadId) await requireLead(organizationId, p.leadId);
      const pipeline = await salesService.ensureDefaultPipeline(organizationId, actorId);
      const stage = pipeline.stages?.[0];
      if (!stage) throw actionError("No pipeline stage available", 400, "NO_STAGES");
      const deal = await salesService.createDeal({
        organizationId,
        actorId,
        data: { ...p, pipelineId: pipeline.id, stageId: stage.id, source: "AI_ASSISTANT" },
      });
      return { resultType: "deal", resultId: deal.id, result: { id: deal.id, name: deal.name, stage: deal.stage?.name || null } };
    }
    case "SUMMARIZE_CONVERSATION": {
      const conversation = await requireConversation(organizationId, p.conversationId);
      const messages = conversation.messages || [];
      const lines = messages.slice(-8).map((message) => {
        const who = message.direction === "OUTBOUND" ? "Us" : message.sender || "Customer";
        return `${who}: ${truncate(message.textBody || message.subject, 300)}`;
      });
      return {
        resultType: "email_conversation",
        resultId: conversation.id,
        result: {
          id: conversation.id,
          subject: conversation.subject,
          messageCount: messages.length,
          summary: lines.length
            ? `Conversation “${conversation.subject}” has ${messages.length} recent messages. ${lines.join(" | ")}`
            : `Conversation “${conversation.subject}” has no messages yet.`,
        },
      };
    }
    default:
      throw actionError("Unsupported action", 400, "ACTION_UNSUPPORTED");
  }
}

module.exports = {
  ACTION_TYPES,
  ensureActionAllowed,
  validatePayload,
  describeAction,
  executeAction,
  LEAD_STATUSES,
  cleanText,
};
