const prisma = require("../../lib/prisma");
const { aiEmailService } = require("../aiEmail/aiEmail.service");

function followupError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function addBusinessDays(date, days, timezone) {
  const current = new Date(date);
  let added = 0;
  while (added < days) {
    current.setUTCDate(current.getUTCDate() + 1);
    const day = current.getUTCDay();
    if (day !== 0 && day !== 6) added += 1;
  }
  // Quiet hours handling is approximate: normalize to 09:00 UTC.
  current.setUTCHours(9, 0, 0, 0);
  return current;
}

async function createRule({ organizationId, actorId, data }) {
  const name = String(data.name || "").trim();
  if (!name) throw followupError("Rule name is required", 400, "MISSING_NAME");
  const rule = await prisma.followUpRule.create({
    data: {
      organizationId,
      createdById: actorId || null,
      name,
      enabled: data.enabled !== false,
      trigger: data.trigger || "EMAIL_SENT",
      delayDays: Number.isInteger(data.delayDays) ? data.delayDays : 3,
      maxFollowUps: Number.isInteger(data.maxFollowUps) ? data.maxFollowUps : 1,
      businessDaysOnly: data.businessDaysOnly !== false,
      timezone: data.timezone || "UTC",
      quietHoursStart: data.quietHoursStart || null,
      quietHoursEnd: data.quietHoursEnd || null,
      stopOnReply: data.stopOnReply !== false,
      stopOnUnsubscribe: data.stopOnUnsubscribe !== false,
      stopOnBounce: data.stopOnBounce !== false,
      stopOnComplaint: data.stopOnComplaint !== false,
      stopOnConverted: data.stopOnConverted !== false,
      requireApproval: data.requireApproval !== false,
      autoSend: data.autoSend === true,
      emailType: data.emailType || null,
      tone: data.tone || null,
      language: data.language || null,
      senderIdentity: data.senderIdentity || null,
      customInstructions: data.customInstructions || null,
      templateId: data.templateId || null,
    },
  });
  return rule;
}

async function listRules({ organizationId }) {
  return prisma.followUpRule.findMany({ where: { organizationId }, orderBy: { createdAt: "desc" } });
}

async function getRule({ organizationId, id }) {
  const rule = await prisma.followUpRule.findFirst({ where: { id, organizationId } });
  if (!rule) throw followupError("Follow-up rule not found", 404, "RULE_NOT_FOUND");
  return rule;
}

async function updateRule({ organizationId, id, data }) {
  const existing = await getRule({ organizationId, id });
  const updated = await prisma.followUpRule.update({
    where: { id: existing.id },
    data: {
      name: data.name !== undefined ? String(data.name).trim() : existing.name,
      enabled: data.enabled !== undefined ? Boolean(data.enabled) : existing.enabled,
      delayDays: data.delayDays !== undefined ? data.delayDays : existing.delayDays,
      maxFollowUps: data.maxFollowUps !== undefined ? data.maxFollowUps : existing.maxFollowUps,
      businessDaysOnly: data.businessDaysOnly !== undefined ? Boolean(data.businessDaysOnly) : existing.businessDaysOnly,
      timezone: data.timezone || existing.timezone,
      quietHoursStart: data.quietHoursStart !== undefined ? data.quietHoursStart : existing.quietHoursStart,
      quietHoursEnd: data.quietHoursEnd !== undefined ? data.quietHoursEnd : existing.quietHoursEnd,
      stopOnReply: data.stopOnReply !== undefined ? Boolean(data.stopOnReply) : existing.stopOnReply,
      stopOnUnsubscribe: data.stopOnUnsubscribe !== undefined ? Boolean(data.stopOnUnsubscribe) : existing.stopOnUnsubscribe,
      stopOnBounce: data.stopOnBounce !== undefined ? Boolean(data.stopOnBounce) : existing.stopOnBounce,
      stopOnComplaint: data.stopOnComplaint !== undefined ? Boolean(data.stopOnComplaint) : existing.stopOnComplaint,
      stopOnConverted: data.stopOnConverted !== undefined ? Boolean(data.stopOnConverted) : existing.stopOnConverted,
      requireApproval: data.requireApproval !== undefined ? Boolean(data.requireApproval) : existing.requireApproval,
      autoSend: data.autoSend !== undefined ? Boolean(data.autoSend) : existing.autoSend,
      emailType: data.emailType !== undefined ? data.emailType : existing.emailType,
      tone: data.tone !== undefined ? data.tone : existing.tone,
      language: data.language !== undefined ? data.language : existing.language,
      senderIdentity: data.senderIdentity !== undefined ? data.senderIdentity : existing.senderIdentity,
      customInstructions: data.customInstructions !== undefined ? data.customInstructions : existing.customInstructions,
      templateId: data.templateId !== undefined ? data.templateId : existing.templateId,
    },
  });
  return updated;
}

async function deleteRule({ organizationId, id }) {
  const existing = await getRule({ organizationId, id });
  await prisma.followUpRule.delete({ where: { id: existing.id } });
  return { deleted: true, id: existing.id };
}

async function listExecutions({ organizationId, status, page = 1, limit = 50 }) {
  const skip = (page - 1) * limit;
  const where = { organizationId };
  if (status) where.status = status;
  const [items, total] = await Promise.all([
    prisma.followUpExecution.findMany({ where, orderBy: { scheduledFor: "asc" }, skip, take: limit }),
    prisma.followUpExecution.count({ where }),
  ]);
  return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function approveExecution({ organizationId, id, actorId }) {
  const execution = await prisma.followUpExecution.findFirst({ where: { id, organizationId } });
  if (!execution) throw followupError("Follow-up execution not found", 404, "EXECUTION_NOT_FOUND");
  if (execution.status !== "PENDING_APPROVAL" && execution.status !== "SCHEDULED") {
    throw followupError("Execution cannot be approved in its current state", 400, "INVALID_STATUS");
  }
  const rule = await prisma.followUpRule.findUnique({ where: { id: execution.ruleId } });
  await executeFollowUp({ organizationId, execution, rule, actorId, force: true });
  return prisma.followUpExecution.findUnique({ where: { id } });
}

async function cancelExecution({ organizationId, id, actorId }) {
  const execution = await prisma.followUpExecution.findFirst({ where: { id, organizationId } });
  if (!execution) throw followupError("Follow-up execution not found", 404, "EXECUTION_NOT_FOUND");
  if (["EXECUTED", "CANCELLED"].includes(execution.status)) {
    throw followupError("Execution cannot be cancelled", 400, "INVALID_STATUS");
  }
  const updated = await prisma.followUpExecution.update({ where: { id }, data: { status: "CANCELLED" } });
  await prisma.leadEngagementEvent.create({
    data: { organizationId, leadId: execution.leadId, type: "FOLLOW_UP_SKIPPED", source: "followup", metadata: { reason: "cancelled" } },
  }).catch(() => null);
  return updated;
}

async function createEngagementEvent({ organizationId, leadId, type, source, metadata }) {
  const lead = await prisma.lead.findFirst({ where: { id: leadId, organizationId, deletedAt: null } });
  if (!lead) throw followupError("Lead not found", 404, "LEAD_NOT_FOUND");
  const event = await prisma.leadEngagementEvent.create({
    data: { organizationId, leadId, type, source: source || "manual", metadata: metadata || null },
  });
  // Stop pending follow-ups if needed.
  if (["REPLY_RECORDED", "MANUAL_REPLY", "EMAIL_UNSUBSCRIBED", "EMAIL_BOUNCED", "EMAIL_COMPLAINT", "LEAD_CONVERTED"].includes(type)) {
    await prisma.followUpExecution.updateMany({
      where: { organizationId, leadId, status: { in: ["SCHEDULED", "PENDING_APPROVAL"] } },
      data: { status: "SKIPPED", skipReason: type.toLowerCase() },
    });
  }
  if (type === "LEAD_CONVERTED") {
    await prisma.lead.update({ where: { id: leadId }, data: { qualifiedAt: new Date() } }).catch(() => null);
  }
  return event;
}

function shouldStop(rule, events, suppressions) {
  const types = new Set(events.map((event) => event.type));
  if (rule.stopOnReply && (types.has("REPLY_RECORDED") || types.has("MANUAL_REPLY"))) return "replied";
  if (rule.stopOnUnsubscribe && (types.has("EMAIL_UNSUBSCRIBED") || suppressions.length > 0)) return "unsubscribed";
  if (rule.stopOnBounce && types.has("EMAIL_BOUNCED")) return "bounced";
  if (rule.stopOnComplaint && types.has("EMAIL_COMPLAINT")) return "complaint";
  if (rule.stopOnConverted && types.has("LEAD_CONVERTED")) return "converted";
  return null;
}

async function executeFollowUp({ organizationId, execution, rule, actorId, force = false }) {
  const lead = await prisma.lead.findFirst({ where: { id: execution.leadId, organizationId, deletedAt: null } });
  if (!lead) {
    await prisma.followUpExecution.update({ where: { id: execution.id }, data: { status: "SKIPPED", skipReason: "lead_missing" } });
    return;
  }

  const events = await prisma.leadEngagementEvent.findMany({ where: { organizationId, leadId: lead.id } });
  const suppressions = await prisma.emailSuppression.findMany({ where: { organizationId, email: String(lead.email || "").toLowerCase() } });
  const stopReason = shouldStop(rule, events, suppressions);
  if (stopReason) {
    await prisma.followUpExecution.update({ where: { id: execution.id }, data: { status: "SKIPPED", skipReason: stopReason } });
    return;
  }

  const controls = {
    emailType: rule.emailType || "FOLLOW_UP",
    tone: rule.tone || "PROFESSIONAL",
    language: rule.language || "English",
    senderIdentity: rule.senderIdentity,
    customInstructions: rule.customInstructions,
    useAi: false,
  };

  const generated = await aiEmailService.generateEmail({
    organizationId,
    leadId: lead.id,
    actorId: actorId || null,
    controlsInput: controls,
    saveDrafts: true,
  });

  const variation = generated.variations && generated.variations[0];
  const draft = generated.drafts && generated.drafts[0];

  if (rule.autoSend) {
    const { enqueueEmails } = require("../emailDelivery/emailDelivery.service");
    await enqueueEmails({
      organizationId,
      actorId: actorId || null,
      input: {
        subject: variation ? variation.subject : `Follow-up for ${lead.companyName}`,
        textBody: variation ? variation.body : "",
        htmlBody: variation ? variation.body : "",
        recipients: [{ email: lead.email, leadId: lead.id }],
      },
    });
    await prisma.followUpExecution.update({
      where: { id: execution.id },
      data: { status: "EXECUTED", executedAt: new Date(), draftId: draft ? draft.id : null },
    });
  } else {
    await prisma.followUpExecution.update({
      where: { id: execution.id },
      data: { status: "PENDING_APPROVAL", draftId: draft ? draft.id : null },
    });
  }

  await prisma.leadEngagementEvent.create({
    data: { organizationId, leadId: lead.id, type: "FOLLOW_UP_SCHEDULED", source: "followup", metadata: { ruleId: rule.id, executionId: execution.id, autoSend: rule.autoSend } },
  }).catch(() => null);
}

async function scheduleFollowUpsForJob({ organizationId, job }) {
  if (!job || !job.leadId || !job.sentAt) return;
  const rules = await prisma.followUpRule.findMany({ where: { organizationId, enabled: true, trigger: "EMAIL_SENT" } });
  for (const rule of rules) {
    const existingCount = await prisma.followUpExecution.count({ where: { organizationId, ruleId: rule.id, leadId: job.leadId } });
    if (existingCount >= rule.maxFollowUps) continue;
    const followUpNumber = existingCount + 1;
    const scheduledFor = rule.businessDaysOnly
      ? addBusinessDays(job.sentAt, rule.delayDays, rule.timezone)
      : new Date(new Date(job.sentAt).getTime() + rule.delayDays * 24 * 60 * 60 * 1000);
    const idempotencyKey = `${rule.id}:${job.id}:${followUpNumber}`;
    try {
      await prisma.followUpExecution.create({
        data: {
          organizationId,
          ruleId: rule.id,
          campaignId: job.campaignId || null,
          jobId: job.id,
          leadId: job.leadId,
          followUpNumber,
          status: rule.requireApproval ? "SCHEDULED" : "SCHEDULED",
          scheduledFor,
          idempotencyKey,
        },
      });
    } catch (error) {
      // Unique constraint prevents duplicate scheduling.
    }
  }
}

async function processDueFollowUps({ limit = 25 } = {}) {
  const now = new Date();
  const executions = await prisma.followUpExecution.findMany({
    where: { status: "SCHEDULED", scheduledFor: { lte: now } },
    orderBy: { scheduledFor: "asc" },
    take: limit,
  });
  const results = [];
  for (const execution of executions) {
    const rule = await prisma.followUpRule.findUnique({ where: { id: execution.ruleId } });
    if (!rule || !rule.enabled) {
      await prisma.followUpExecution.update({ where: { id: execution.id }, data: { status: "SKIPPED", skipReason: "rule_disabled" } });
      results.push({ id: execution.id, status: "skipped" });
      continue;
    }
    if (rule.requireApproval && execution.status === "SCHEDULED") {
      // Keep scheduled until approved; do not auto-execute.
      results.push({ id: execution.id, status: "awaiting_approval" });
      continue;
    }
    try {
      await executeFollowUp({ organizationId: execution.organizationId, execution, rule, actorId: null, force: true });
      results.push({ id: execution.id, status: "processed" });
    } catch (error) {
      await prisma.followUpExecution.update({ where: { id: execution.id }, data: { status: "SKIPPED", skipReason: error.message } });
      results.push({ id: execution.id, status: "failed" });
    }
  }
  return results;
}

module.exports = {
  createRule,
  listRules,
  getRule,
  updateRule,
  deleteRule,
  listExecutions,
  approveExecution,
  cancelExecution,
  createEngagementEvent,
  scheduleFollowUpsForJob,
  processDueFollowUps,
};
