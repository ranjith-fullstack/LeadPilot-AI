const prisma = require("../../lib/prisma");

const MAX_FACTS = 80;
const MAX_FACT_CHARS = 260;
const MAX_CONTEXT_CHARS = 18000;

function truncate(value, max = MAX_FACT_CHARS) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function fullName(lead) {
  return lead.fullName || [lead.firstName, lead.lastName].filter(Boolean).join(" ") || lead.email || "Unnamed lead";
}

function dateLabel(value) {
  if (!value) return "unknown";
  try {
    return new Date(value).toISOString().slice(0, 10);
  } catch {
    return "unknown";
  }
}

const leadInclude = {
  owner: { select: { id: true, firstName: true, lastName: true, email: true } },
  scores: { orderBy: { createdAt: "desc" }, take: 1, include: { factors: true } },
  websiteSnapshots: { orderBy: { checkedAt: "desc" }, take: 1 },
  enrichmentRecords: { orderBy: { collectedAt: "desc" }, take: 12 },
  notes: { orderBy: { createdAt: "desc" }, take: 3, include: { author: { select: { firstName: true, lastName: true } } } },
};

async function findSearchLeads(organizationId, message) {
  const terms = String(message || "")
    .toLowerCase()
    .replace(/[^a-z0-9@.\s-]/g, " ")
    .split(/\s+/)
    .filter((term) => term.length >= 4)
    .slice(0, 6);
  if (!terms.length) return [];
  return prisma.lead.findMany({
    where: {
      organizationId,
      deletedAt: null,
      OR: terms.flatMap((term) => [
        { companyName: { contains: term, mode: "insensitive" } },
        { fullName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { domain: { contains: term, mode: "insensitive" } },
      ]),
    },
    include: leadInclude,
    take: 4,
    orderBy: { updatedAt: "desc" },
  });
}

async function buildContext({ organizationId, userId, message, leadId, dealId, emailConversationId }) {
  const [focusLead, searchLeads, topLeads, deals, tasks, conversations, drafts, campaigns, workflowExecutions] = await Promise.all([
    leadId
      ? prisma.lead.findFirst({ where: { id: leadId, organizationId, deletedAt: null }, include: leadInclude })
      : null,
    findSearchLeads(organizationId, message),
    prisma.lead.findMany({
      where: { organizationId, deletedAt: null },
      include: leadInclude,
      orderBy: [{ score: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      take: 8,
    }),
    prisma.deal.findMany({
      where: { organizationId, closedAt: null },
      include: {
        stage: { select: { id: true, name: true } },
        pipeline: { select: { id: true, name: true } },
        lead: { select: { id: true, fullName: true, firstName: true, lastName: true, companyName: true, email: true, score: true } },
        assignedUser: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: [{ expectedCloseDate: "asc" }, { updatedAt: "desc" }],
      take: 10,
    }),
    prisma.salesTask.findMany({
      where: { organizationId, status: { in: ["OPEN", "IN_PROGRESS"] } },
      include: {
        lead: { select: { id: true, fullName: true, firstName: true, lastName: true, companyName: true } },
        deal: { select: { id: true, name: true } },
      },
      orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
      take: 12,
    }),
    prisma.emailConversation.findMany({
      where: {
        organizationId,
        ...(emailConversationId ? { id: emailConversationId } : {}),
      },
      include: {
        lead: { select: { id: true, fullName: true, firstName: true, lastName: true, companyName: true, email: true, score: true } },
        messages: { orderBy: { createdAt: "asc" }, take: 6 },
        classifications: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { lastMessageAt: "desc" },
      take: emailConversationId ? 1 : 4,
    }),
    prisma.emailDraft.findMany({
      where: {
        organizationId,
        ...(leadId ? { leadId } : {}),
      },
      include: {
        lead: { select: { id: true, fullName: true, firstName: true, lastName: true, companyName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: leadId ? 5 : 3,
    }),
    prisma.campaign.findMany({
      where: { organizationId },
      include: { analytics: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    prisma.workflowExecution.findMany({
      where: { organizationId },
      include: { workflow: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
  ]);

  const focusDeal = dealId
    ? await prisma.deal.findFirst({
        where: { id: dealId, organizationId },
        include: {
          stage: true,
          pipeline: true,
          lead: { select: { id: true, fullName: true, firstName: true, lastName: true, companyName: true, email: true, score: true } },
        },
      })
    : null;

  const leadMap = new Map();
  for (const lead of [focusLead, ...searchLeads, ...topLeads].filter(Boolean)) leadMap.set(lead.id, lead);
  const leads = Array.from(leadMap.values());

  const facts = [];
  const sources = [];
  const now = Date.now();

  for (const lead of leads) {
    if (sources.length < 20) sources.push({ type: "lead", id: lead.id, label: `Lead: ${fullName(lead)} (${lead.companyName})` });
    const score = lead.scores?.[0];
    facts.push(
      `LEAD ${lead.id}: ${fullName(lead)} — ${lead.jobTitle || "role unknown"} at ${lead.companyName}. ` +
        `Status ${lead.status}; score ${lead.score ?? "not scored"}; industry ${lead.industry || "unknown"}; ` +
        `size ${lead.companySize || "unknown"}; country ${lead.country || "unknown"}; email ${lead.email || "missing"}; ` +
        `website ${lead.website || "missing"}; last contacted ${dateLabel(lead.lastContactedAt)}.`,
    );
    if (score) {
      facts.push(
        `SCORE ${lead.id}: ${score.totalScore}/100 (${score.category}, confidence ${score.confidence}, method ${score.scoringMethod}). ${truncate(score.summary || score.explanation)}`,
      );
      for (const factor of (score.factors || []).slice(0, 4)) {
        facts.push(`SCORE FACTOR ${lead.id}: ${factor.label} ${factor.points}/${factor.weightMax} — ${truncate(factor.rationale, 160)}`);
      }
    }
    const snapshot = lead.websiteSnapshots?.[0];
    if (snapshot) {
      facts.push(
        `WEBSITE ${lead.id}: available ${snapshot.websiteAvailable}; title ${snapshot.pageTitle || "unknown"}; description ${truncate(snapshot.metaDescription || "none")}; contact page ${snapshot.contactPageUrl || "none"}.`,
      );
    }
    for (const record of (lead.enrichmentRecords || []).slice(0, 5)) {
      facts.push(`ENRICHMENT ${lead.id}: ${record.fieldName} = ${truncate(record.newValue, 180)} (confidence ${record.confidence}, ${record.verificationStatus})`);
    }
    if (lead.companyDescription) facts.push(`COMPANY ${lead.id}: ${truncate(lead.companyDescription, 320)}`);
    for (const note of (lead.notes || []).slice(0, 2)) {
      facts.push(`NOTE ${lead.id}: ${truncate(note.content, 220)}`);
    }
    const leadDeals = deals.filter((deal) => deal.leadId === lead.id);
    for (const deal of leadDeals) {
      facts.push(
        `DEAL ${deal.id}: ${deal.name} — ${deal.value} ${deal.currency}, stage ${deal.stage?.name || "unknown"}, probability ${deal.probability}%, expected close ${dateLabel(deal.expectedCloseDate)}, next action ${truncate(deal.nextAction || "none", 120)}.`,
      );
    }
  }

  if (focusDeal && !deals.some((deal) => deal.id === focusDeal.id)) {
    facts.push(`DEAL ${focusDeal.id}: ${focusDeal.name} — ${focusDeal.value} ${focusDeal.currency}, stage ${focusDeal.stage?.name || "unknown"}, probability ${focusDeal.probability}%, expected close ${dateLabel(focusDeal.expectedCloseDate)}.`);
  }

  for (const deal of deals) {
    if (sources.length < 30) sources.push({ type: "deal", id: deal.id, label: `Deal: ${deal.name}` });
    const staleDays = deal.lastContactedAt ? Math.floor((now - new Date(deal.lastContactedAt).getTime()) / 86400000) : null;
    facts.push(
      `PIPELINE DEAL ${deal.id}: ${deal.name} (${deal.pipeline?.name || "pipeline"}) value ${deal.value} ${deal.currency}, probability ${deal.probability}%, stage ${deal.stage?.name || "unknown"}, expected close ${dateLabel(deal.expectedCloseDate)}, last contacted ${dateLabel(deal.lastContactedAt)}${staleDays === null ? "" : ` (${staleDays} days ago)`}, lead ${deal.lead ? `${fullName(deal.lead)} at ${deal.lead.companyName}` : "none"}.`,
    );
  }

  for (const task of tasks) {
    if (sources.length < 36) sources.push({ type: "task", id: task.id, label: `Task: ${task.title}` });
    const overdue = task.dueAt && new Date(task.dueAt).getTime() < now;
    facts.push(
      `TASK ${task.id}: ${task.title} — ${task.status}, priority ${task.priority}, due ${dateLabel(task.dueAt)}${overdue ? " (OVERDUE)" : ""}, lead ${task.lead ? fullName(task.lead) : "none"}, deal ${task.deal?.name || "none"}.`,
    );
  }

  for (const conversation of conversations) {
    if (sources.length < 44) sources.push({ type: "conversation", id: conversation.id, label: `Email: ${conversation.subject}` });
    facts.push(
      `EMAIL CONVERSATION ${conversation.id}: "${truncate(conversation.subject, 140)}" status ${conversation.status}, priority ${conversation.priority}, last message ${dateLabel(conversation.lastMessageAt)}, lead ${conversation.lead ? `${fullName(conversation.lead)} at ${conversation.lead.companyName}` : "unlinked"}.`,
    );
    for (const msg of (conversation.messages || []).slice(-4)) {
      facts.push(`EMAIL MESSAGE ${conversation.id}: [${msg.direction}] ${msg.sender}: ${truncate(msg.textBody || msg.subject, 240)}`);
    }
    const classification = conversation.classifications?.[0];
    if (classification) {
      facts.push(`EMAIL CLASSIFICATION ${conversation.id}: ${classification.category} / ${classification.sentiment || "unknown"} (confidence ${classification.confidence ?? "n/a"}).`);
    }
  }

  for (const campaign of campaigns) {
    if (sources.length < 50) sources.push({ type: "campaign", id: campaign.id, label: `Campaign: ${campaign.name}` });
    const analytics = campaign.analytics;
    facts.push(
      `CAMPAIGN ${campaign.id}: ${campaign.name} — status ${campaign.status}; ` +
        (analytics
          ? `sent ${analytics.sentCount}, delivered ${analytics.deliveredCount}, replies ${analytics.replyCount}, bounces ${analytics.bouncedCount}, unsubscribes ${analytics.unsubscribeCount}.`
          : "no analytics yet."),
    );
  }

  for (const execution of workflowExecutions) {
    if (sources.length < 55) sources.push({ type: "workflow_execution", id: execution.id, label: `Workflow run: ${execution.workflow?.name || "workflow"}` });
    facts.push(
      `WORKFLOW EXECUTION ${execution.id}: ${execution.workflow?.name || "workflow"} — ${execution.status}, trigger ${execution.triggerType}, started ${dateLabel(execution.startedAt)}, error ${truncate(execution.error || "none", 120)}.`,
    );
  }

  const limitedFacts = facts.slice(0, MAX_FACTS);
  let contextText = limitedFacts.join("\n");
  if (contextText.length > MAX_CONTEXT_CHARS) contextText = `${contextText.slice(0, MAX_CONTEXT_CHARS)}…`;

  return {
    facts: limitedFacts,
    contextText,
    sources: sources.slice(0, 30),
    records: {
      leads: leads.map((lead) => ({
        id: lead.id,
        name: fullName(lead),
        company: lead.companyName,
        email: lead.email,
        status: lead.status,
        score: lead.score,
        industry: lead.industry,
        jobTitle: lead.jobTitle,
        lastContactedAt: lead.lastContactedAt,
        missing: ["email", "industry", "website", "phone"].filter((field) => !lead[field]),
      })),
      deals: (focusDeal ? [focusDeal, ...deals.filter((deal) => deal.id !== focusDeal.id)] : deals).map((deal) => ({
        id: deal.id,
        name: deal.name,
        value: Number(deal.value || 0),
        currency: deal.currency,
        probability: deal.probability,
        stage: deal.stage?.name || null,
        expectedCloseDate: deal.expectedCloseDate,
        lastContactedAt: deal.lastContactedAt,
        nextAction: deal.nextAction,
        leadId: deal.leadId || null,
      })),
      tasks: tasks.map((task) => ({
        id: task.id,
        title: task.title,
        status: task.status,
        priority: task.priority,
        dueAt: task.dueAt,
        leadId: task.leadId || null,
        dealId: task.dealId || null,
      })),
      conversations: conversations.map((conversation) => ({
        id: conversation.id,
        subject: conversation.subject,
        status: conversation.status,
        leadId: conversation.leadId || null,
        lastMessageAt: conversation.lastMessageAt,
        messages: (conversation.messages || []).map((msg) => ({
          direction: msg.direction,
          sender: msg.sender,
          subject: msg.subject,
          text: truncate(msg.textBody || msg.subject, 600),
        })),
      })),
    },
  };
}

module.exports = { buildContext, truncate, fullName };
