const repo = require("./aiAssistant.repository");
const contextService = require("./aiAssistant.context.service");
const llm = require("./aiAssistant.llm.service");
const actions = require("./aiAssistant.actions.service");
const prisma = require("../../lib/prisma");

const MAX_MESSAGE_CHARS = 4000;
const MAX_HISTORY_MESSAGES = 12;
const MAX_HISTORY_CHARS = 6000;

function assistantError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function titleFromMessage(message) {
  return contextService.truncate(String(message || "New conversation").replace(/\s+/g, " ").trim(), 70) || "New conversation";
}

function normalizeRole(role) {
  return role === "USER" ? "USER" : "ASSISTANT";
}

function buildHistory(messages, contextClearedAt) {
  const since = contextClearedAt ? new Date(contextClearedAt).getTime() : 0;
  const eligible = messages
    .filter((message) => new Date(message.createdAt).getTime() >= since)
    .slice(-MAX_HISTORY_MESSAGES);
  let used = 0;
  const selected = [];
  for (let index = eligible.length - 1; index >= 0; index -= 1) {
    const message = eligible[index];
    const content = String(message.content || "").slice(0, 1200);
    if (used + content.length > MAX_HISTORY_CHARS) break;
    used += content.length;
    selected.unshift({ role: normalizeRole(message.role), content });
  }
  return selected;
}

function detectIntent(message) {
  const text = String(message || "").toLowerCase();
  if (/(at risk|risky deal|deal risk|stalled|stuck deal)/.test(text)) return "DEAL_RISK";
  if (/(overdue|follow[- ]?ups?|behind schedule|past due)/.test(text)) return "OVERDUE";
  if (/(suggest (a )?reply|draft (a )?reply|how should i reply|reply to)/.test(text)) return "SUGGEST_REPLY";
  if (/(objection|concern|pushback|why (are|is) they hesitant|not interested)/.test(text)) return "OBJECTION";
  if (/(proposal|statement of work|sow|quote outline|pitch outline)/.test(text)) return "PROPOSAL";
  if (/(summari[sz]e (this )?company|company summary|account brief|summari[sz]e the company)/.test(text)) return "COMPANY_SUMMARY";
  if (/(what services|service opportunities|what could .* need|offer this company|recommend(ed)? services)/.test(text)) return "SERVICES";
  if (/(summari[sz]e .*email|latest email|email conversation|conversation summary|what is the customer asking|what are they asking)/.test(text)) return "CONVERSATION";
  if (/(highest[- ]scor|top leads|best leads|who should i contact|contact today|prioriti[sz]e)/.test(text)) return "BEST_LEADS";
  if (/(next action|what should i do next|what now|next step)/.test(text)) return "NEXT_ACTION";
  return "GENERAL";
}

function formatMoney(value, currency = "USD") {
  const number = Number(value || 0);
  return `${currency} ${number.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function daysSince(value) {
  if (!value) return null;
  return Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
}

function daysUntil(value) {
  if (!value) return null;
  return Math.ceil((new Date(value).getTime() - Date.now()) / 86400000);
}

function atRiskDeals(context) {
  return context.records.deals
    .map((deal) => {
      const stale = daysSince(deal.lastContactedAt);
      const untilClose = daysUntil(deal.expectedCloseDate);
      const reasons = [];
      if (stale !== null && stale >= 14) reasons.push(`no contact for ${stale} days`);
      if (untilClose !== null && untilClose <= 14 && untilClose >= 0 && deal.probability < 60) {
        reasons.push(`closes in ${untilClose} days at only ${deal.probability}% probability`);
      }
      if (deal.probability < 25) reasons.push(`low probability (${deal.probability}%)`);
      if (!deal.nextAction) reasons.push("no next action recorded");
      return { deal, reasons, stale, untilClose };
    })
    .filter((entry) => entry.reasons.length > 0)
    .sort((a, b) => b.reasons.length - a.reasons.length);
}

function overdueTasks(context) {
  return context.records.tasks
    .filter((task) => task.dueAt && new Date(task.dueAt).getTime() < Date.now())
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
}

function topLead(context) {
  const scored = context.records.leads.filter((lead) => Number.isFinite(lead.score));
  if (!scored.length) return context.records.leads[0] || null;
  return scored.sort((a, b) => b.score - a.score)[0];
}

function pickConversation(context, message) {
  if (!context.records.conversations.length) return null;
  const text = String(message || "").toLowerCase();
  const lead = topLead(context);
  return (
    context.records.conversations.find((conversation) => {
      const subject = String(conversation.subject || "").toLowerCase();
      return subject && text.includes(subject);
    }) ||
    (lead && context.records.conversations.find((conversation) => conversation.leadId === lead.id)) ||
    context.records.conversations[0]
  );
}

function factsForLead(lead) {
  const facts = [];
  if (!lead) return facts;
  facts.push(`${lead.name} at ${lead.company} is a ${lead.status} lead${Number.isFinite(lead.score) ? ` with a score of ${lead.score}/100` : " without a score"}.`);
  if (lead.jobTitle) facts.push(`Role: ${lead.jobTitle}.`);
  if (lead.industry) facts.push(`Industry: ${lead.industry}.`);
  if (lead.email) facts.push(`Email on file: ${lead.email}.`);
  if (lead.lastContactedAt) facts.push(`Last contacted ${daysSince(lead.lastContactedAt)} days ago.`);
  if (lead.missing?.length) facts.push(`Missing fields: ${lead.missing.join(", ")}.`);
  return facts;
}

function fallbackForIntent(intent, context, message) {
  const lead = topLead(context);
  const conversation = pickConversation(context, message);
  const risky = atRiskDeals(context);
  const overdue = overdueTasks(context);

  if (intent === "BEST_LEADS") {
    const leads = context.records.leads
      .slice()
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
      .slice(0, 5);
    if (!leads.length) {
      return {
        answer: "I do not have any leads in this workspace yet, so I cannot recommend who to contact. Import or create a lead first.",
        facts: [],
        suggestions: ["Import leads from the Leads module."],
        needsMoreInfo: true,
      };
    }
    const lines = leads.map((item, index) => {
      const score = Number.isFinite(item.score) ? `${item.score}/100` : "not scored";
      const last = item.lastContactedAt ? `${daysSince(item.lastContactedAt)} days since contact` : "never contacted";
      return `${index + 1}. **${item.name}** — ${item.company} · ${item.status} · score ${score} · ${last}`;
    });
    return {
      answer: `Here are the highest-priority leads on file. Ranking uses the stored lead score and recency; it is not a guarantee of buying intent.\n\n${lines.join("\n")}\n\nSuggested next step: contact the first lead with a short, specific message and log the follow-up.`,
      facts: leads.map((item) => `${item.name} at ${item.company}: status ${item.status}, score ${item.score ?? "not scored"}.`),
      suggestions: ["Start with the highest-scoring lead and reference their industry or website context.", "Create a follow-up task so the touch is tracked."],
      needsMoreInfo: false,
    };
  }

  if (intent === "COMPANY_SUMMARY") {
    if (!context.records.leads.length) {
      return {
        answer: "I could not find a company record in this workspace. Select a lead or name the company and try again.",
        facts: [],
        suggestions: ["Open the lead record first, or include the company name in your question."],
        needsMoreInfo: true,
      };
    }
    const facts = factsForLead(lead);
    return {
      answer: `**Company summary: ${lead.name} at ${lead.company}**\n\n${facts.map((fact) => `- ${fact}`).join("\n")}\n\n${lead.missing?.length ? `To improve this brief, fill in: ${lead.missing.join(", ")}.` : "The core company fields are populated."}`,
      facts,
      suggestions: ["Verify the summary against the lead record before using it in outreach.", lead.missing?.length ? "Enrich the missing fields." : "Use the industry and role to tailor the opening line."],
      needsMoreInfo: Boolean(lead.missing?.length),
    };
  }

  if (intent === "SERVICES") {
    if (!lead) {
      return { answer: "I need a company or lead record before I can suggest services.", facts: [], suggestions: ["Select a lead first."], needsMoreInfo: true };
    }
    const industry = lead.industry || "an unspecified industry";
    return {
      answer: `I do not have a verified service catalog match for ${lead.company}. Based on the stored profile (${industry}, role ${lead.jobTitle || "unknown"}), possible service areas are a hypothesis, not confirmed demand:\n\n- Audit and discovery of the current setup\n- Implementation support for the immediate gap\n- Ongoing optimisation or reporting\n\nConfirm needs in a discovery conversation before proposing scope.`,
      facts: factsForLead(lead),
      suggestions: ["Ask an open discovery question about their current process.", "Treat the service list above as an unverified hypothesis."],
      needsMoreInfo: true,
    };
  }

  if (intent === "CONVERSATION") {
    if (!conversation) {
      return { answer: "I could not find an email conversation in this workspace. Sync a mailbox or select a conversation and try again.", facts: [], suggestions: ["Sync the inbox, then ask again."], needsMoreInfo: true };
    }
    const recent = conversation.messages.slice(-4);
    const lines = recent.map((msg) => `- ${msg.direction === "OUTBOUND" ? "Us" : "Customer"} (${msg.sender || "unknown"}): ${contextService.truncate(msg.text, 240)}`);
    return {
      answer: `**Conversation: ${conversation.subject}**\n\nStatus: ${conversation.status}. ${recent.length ? `Latest messages:\n${lines.join("\n")}` : "No messages are stored yet."}\n\nThe data above is the verified thread content. Any interpretation of what the customer wants should be checked against the full thread.`,
      facts: [`Conversation subject: ${conversation.subject}.`, `Status: ${conversation.status}.`, `Messages stored: ${conversation.messages.length}.`],
      suggestions: ["Confirm the ask in the next reply.", "Create an email draft if a response is needed."],
      needsMoreInfo: recent.length === 0,
    };
  }

  if (intent === "SUGGEST_REPLY") {
    if (!conversation) {
      return { answer: "I need an email conversation before suggesting a reply. Select a thread or sync the inbox.", facts: [], suggestions: ["Sync the inbox and retry."], needsMoreInfo: true };
    }
    const latest = [...conversation.messages].reverse().find((msg) => msg.direction !== "OUTBOUND") || conversation.messages[conversation.messages.length - 1];
    const replySubject = conversation.subject.startsWith("Re:") ? conversation.subject : `Re: ${conversation.subject}`;
    return {
      answer: `Here is a conservative draft based only on the stored thread.\n\n**Subject:** ${replySubject}\n\nHi ${conversation.leadId ? lead?.name?.split(" ")[0] || "there" : "there"},\n\nThanks for the update on “${contextService.truncate(conversation.subject, 100)}”. ${latest ? `You mentioned: “${contextService.truncate(latest.text, 220)}”` : "I wanted to follow up on our thread."}\n\nI can confirm the next step on our side and share a short outline. Would a 20-minute call this week work?\n\nBest,\n\n---\nThis is an AI-generated suggestion. Review it before saving or sending; the assistant cannot send email.`,
      facts: [`Draft references conversation ${conversation.id}.`, latest ? `Latest inbound message: ${contextService.truncate(latest.text, 260)}` : "No inbound message stored."],
      suggestions: ["Review the draft for accuracy and tone.", "Save it as an email draft, then send manually from the inbox."],
      needsMoreInfo: !latest,
      draft: { subject: replySubject, body: `Hi ${conversation.leadId ? lead?.name?.split(" ")[0] || "there" : "there"},\n\nThanks for the update on “${contextService.truncate(conversation.subject, 100)}”. ${latest ? `You mentioned: “${contextService.truncate(latest.text, 220)}”` : "I wanted to follow up on our thread."}\n\nI can confirm the next step on our side and share a short outline. Would a 20-minute call this week work?\n\nBest,` },
      targetConversationId: conversation.id,
      targetLeadId: conversation.leadId,
    };
  }

  if (intent === "OBJECTION") {
    const objectionFacts = context.facts.filter((fact) => /OBJECTION|concern|price|budget|timing|competitor/i.test(fact)).slice(0, 5);
    return {
      answer: `${objectionFacts.length ? `The stored data contains these possible objection signals:\n\n${objectionFacts.map((fact) => `- ${contextService.truncate(fact, 260)}`).join("\n")}` : "I do not have a stored objection I can quote. I will not invent one."}\n\nA safe way to handle an objection:\n\n1. Acknowledge the concern without arguing.\n2. Ask a clarifying question to separate price, timing and trust.\n3. Confirm the impact in the customer's words.\n4. Offer one concrete next step, not a discount.\n\nTreat the signals above as evidence to verify, not as a diagnosis.`,
      facts: objectionFacts,
      suggestions: ["Ask what would make the decision easier.", "Avoid discounting until the real objection is confirmed."],
      needsMoreInfo: objectionFacts.length === 0,
    };
  }

  if (intent === "PROPOSAL") {
    if (!lead && !context.records.deals.length) {
      return { answer: "I need a lead or deal to prepare a proposal outline.", facts: [], suggestions: ["Select a lead or deal first."], needsMoreInfo: true };
    }
    const deal = context.records.deals[0];
    const subject = deal?.name || lead?.company || "the account";
    return {
      answer: `**Proposal outline: ${subject}**\n\n1. Context and objectives (confirm with the customer)\n2. Current pain and success criteria\n3. Proposed scope and deliverables\n4. Timeline and responsibilities\n5. Pricing and assumptions\n6. Risks and open questions\n7. Next step and decision date\n\nOnly the account name and stored CRM fields are verified. Everything else is a standard outline to adapt, not a commitment.`,
      facts: [...factsForLead(lead), deal ? `Related deal: ${deal.name}, ${formatMoney(deal.value, deal.currency)}, stage ${deal.stage || "unknown"}.` : null].filter(Boolean),
      suggestions: ["Confirm scope and pricing with the account owner.", "Capture open questions before sending anything externally."],
      needsMoreInfo: true,
    };
  }

  if (intent === "DEAL_RISK") {
    if (!context.records.deals.length) {
      return { answer: "There are no open deals in this workspace, so I cannot assess deal risk.", facts: [], suggestions: ["Create or import a deal first."], needsMoreInfo: true };
    }
    if (!risky.length) {
      return { answer: `I checked ${context.records.deals.length} open deals and found no obvious risk signals from staleness, close date or probability. That is not a guarantee — recent activity may still be missing.`, facts: context.records.deals.map((deal) => `${deal.name}: ${deal.probability}% probability, last contacted ${deal.lastContactedAt ? `${daysSince(deal.lastContactedAt)} days ago` : "never"}.`), suggestions: ["Confirm next steps directly with the deal owner."], needsMoreInfo: false };
    }
    const lines = risky.slice(0, 5).map(({ deal, reasons }) => `- **${deal.name}** (${formatMoney(deal.value, deal.currency)}, ${deal.probability}%): ${reasons.join("; ")}.`);
    return {
      answer: `I found ${risky.length} open deal${risky.length === 1 ? "" : "s"} with risk signals:\n\n${lines.join("\n")}\n\nThese are data-based flags (age, close date, probability, missing next action), not a prediction.`,
      facts: risky.slice(0, 5).map(({ deal, reasons }) => `${deal.name}: ${reasons.join("; ")}.`),
      suggestions: ["Reconnect with the top risky account this week.", "Record a concrete next action on each flagged deal."],
      needsMoreInfo: false,
    };
  }

  if (intent === "OVERDUE") {
    if (!overdue.length) {
      return { answer: `I found no overdue tasks among ${context.records.tasks.length} open task${context.records.tasks.length === 1 ? "" : "s"}.`, facts: context.records.tasks.slice(0, 5).map((task) => `${task.title}: due ${task.dueAt || "unscheduled"}.`), suggestions: ["Review unscheduled tasks and set due dates."], needsMoreInfo: false };
    }
    const lines = overdue.slice(0, 8).map((task) => `- **${task.title}** — due ${new Date(task.dueAt).toISOString().slice(0, 10)} (${Math.abs(daysUntil(task.dueAt))} days overdue)`);
    return {
      answer: `There are ${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}:\n\n${lines.join("\n")}\n\nOverdue work is derived from task due dates in the CRM.`,
      facts: overdue.slice(0, 8).map((task) => `${task.title} was due ${new Date(task.dueAt).toISOString().slice(0, 10)}.`),
      suggestions: ["Complete or reschedule the oldest task first.", "Create a follow-up task for the linked lead."],
      needsMoreInfo: false,
    };
  }

  if (intent === "NEXT_ACTION" || intent === "GENERAL") {
    const parts = [];
    if (lead) parts.push(`Top lead: ${lead.name} at ${lead.company}${Number.isFinite(lead.score) ? ` (score ${lead.score})` : ""}.`);
    if (risky.length) parts.push(`At-risk deal: ${risky[0].deal.name} — ${risky[0].reasons.join("; ")}.`);
    if (overdue.length) parts.push(`Overdue task: ${overdue[0].title}.`);
    if (conversation) parts.push(`Latest email thread: ${conversation.subject} (${conversation.status}).`);
    if (!parts.length) {
      return {
        answer: "I do not have enough CRM data to recommend a next action. Add a lead, deal or task and ask again. I will not fabricate records.",
        facts: [],
        suggestions: ["Create or import a lead first."],
        needsMoreInfo: true,
      };
    }
    return {
      answer: `**Recommended next action**\n\n${parts.map((part) => `- ${part}`).join("\n")}\n\nStart with the item that has the clearest deadline or the highest score, then log the outcome. This recommendation is derived from stored CRM fields; it is a suggestion, not a verified customer intent.`,
      facts: context.facts.slice(0, 5),
      suggestions: [lead ? `Contact ${lead.name}.` : null, risky.length ? `Re-engage ${risky[0].deal.name}.` : null, overdue.length ? `Clear “${overdue[0].title}”.` : null].filter(Boolean),
      needsMoreInfo: false,
    };
  }

  return {
    answer: "I do not have enough information to answer that safely. Try asking about leads, a company, an email conversation, deals at risk or overdue follow-ups.",
    facts: [],
    suggestions: ["Mention a specific lead, company or conversation."],
    needsMoreInfo: true,
  };
}

function buildHeuristicRecommendations(context) {
  const items = [];
  const lead = topLead(context);
  if (lead) {
    items.push({
      type: "BEST_LEAD",
      title: `Prioritise ${lead.name} at ${lead.company}`,
      summary: `${lead.status} lead${Number.isFinite(lead.score) ? ` with score ${lead.score}/100` : " not yet scored"}; ${lead.lastContactedAt ? `last contacted ${daysSince(lead.lastContactedAt)} days ago` : "no contact logged"}.`,
      confidence: Number.isFinite(lead.score) ? Math.min(0.9, Math.max(0.35, lead.score / 100)) : 0.4,
      payload: { leadId: lead.id },
    });
    if (lead.missing?.length) {
      items.push({
        type: "MISSING_INFO",
        title: `Complete the profile for ${lead.company}`,
        summary: `Missing ${lead.missing.join(", ")}. Outreach and scoring are weaker without these fields.`,
        confidence: 0.8,
        payload: { leadId: lead.id, missing: lead.missing },
      });
    }
  }
  const risky = atRiskDeals(context)[0];
  if (risky) {
    items.push({
      type: "DEAL_RISK",
      title: `${risky.deal.name} needs attention`,
      summary: risky.reasons.join("; "),
      confidence: 0.7,
      payload: { dealId: risky.deal.id },
    });
  }
  const overdue = overdueTasks(context)[0];
  if (overdue) {
    items.push({
      type: "FOLLOW_UP",
      title: `Catch up on “${overdue.title}”`,
      summary: `Overdue since ${new Date(overdue.dueAt).toISOString().slice(0, 10)}.`,
      confidence: 0.9,
      payload: { taskId: overdue.id, leadId: overdue.leadId, dealId: overdue.dealId },
    });
  }
  if (lead) {
    items.push({
      type: "NEXT_ACTION",
      title: "Send a specific follow-up",
      summary: `Reference ${lead.company}'s industry or website context and ask one clear question.`,
      confidence: 0.55,
      payload: { leadId: lead.id },
    });
  }
  return items.slice(0, 5);
}

function buildHeuristicActions(intent, context, fallback) {
  const lead = topLead(context);
  const items = [];
  if (intent === "SUGGEST_REPLY" && fallback?.draft) {
    items.push({
      actionType: "CREATE_EMAIL_DRAFT",
      summary: `Create a reply draft for “${contextService.truncate(fallback.draft.subject, 120)}”`,
      payload: { leadId: fallback.targetLeadId || null, subject: fallback.draft.subject, body: fallback.draft.body },
      targetType: fallback.targetLeadId ? "lead" : "email_conversation",
      targetId: fallback.targetLeadId || fallback.targetConversationId || null,
    });
  }
  if ((intent === "NEXT_ACTION" || intent === "BEST_LEADS" || intent === "GENERAL") && lead) {
    items.push({
      actionType: "CREATE_TASK",
      summary: `Create a follow-up task for ${lead.name}`,
      payload: { leadId: lead.id, title: `Follow up with ${lead.name} (${lead.company})`, priority: "HIGH" },
      targetType: "lead",
      targetId: lead.id,
    });
  }
  if (intent === "OBJECTION" && lead) {
    items.push({
      actionType: "CREATE_TASK",
      summary: `Create an objection-handling task for ${lead.name}`,
      payload: { leadId: lead.id, title: `Handle objection raised by ${lead.name}`, description: "Confirm the real concern, then respond with a concrete next step.", priority: "HIGH" },
      targetType: "lead",
      targetId: lead.id,
    });
  }
  if (intent === "PROPOSAL" && lead) {
    items.push({
      actionType: "CREATE_TASK",
      summary: `Create a proposal preparation task for ${lead.company}`,
      payload: { leadId: lead.id, title: `Prepare proposal outline for ${lead.company}`, priority: "MEDIUM" },
      targetType: "lead",
      targetId: lead.id,
    });
  }
  return items;
}

async function persistRecommendations({ organizationId, userId, conversationId, candidates }) {
  const saved = [];
  for (const candidate of candidates.slice(0, 5)) {
    if (!candidate?.title || !candidate?.summary) continue;
    const existing = await repo.findActiveRecommendation({
      organizationId,
      userId,
      type: candidate.type,
      title: candidate.title,
    });
    if (existing) {
      saved.push(existing);
      continue;
    }
    const record = await repo.createRecommendation({
      organizationId,
      userId,
      conversationId,
      type: candidate.type,
      title: candidate.title,
      summary: candidate.summary,
      confidence: candidate.confidence,
      payload: candidate.payload || {},
      sources: candidate.sources || null,
      status: "ACTIVE",
    });
    saved.push(record);
  }
  return saved;
}

async function persistActions({ organizationId, userId, conversationId, messageId, candidates }) {
  const saved = [];
  for (const candidate of candidates.slice(0, 3)) {
    try {
      const actionType = actions.ensureActionAllowed(candidate.actionType);
      actions.validatePayload(actionType, candidate.payload || {});
      const record = await repo.createActionRequest({
        organizationId,
        userId,
        conversationId,
        messageId,
        actionType,
        status: "PENDING",
        summary: candidate.summary || actions.describeAction(actionType, candidate.payload || {}),
        payload: candidate.payload || {},
        targetType: candidate.targetType || null,
        targetId: candidate.targetId || null,
      });
      saved.push(record);
    } catch {
      // Invalid or forbidden proposals are dropped rather than executed.
    }
  }
  return saved;
}

function publicConversation(conversation, { includeMessages = false } = {}) {
  if (!conversation) return null;
  return {
    id: conversation.id,
    title: conversation.title,
    contextClearedAt: conversation.contextClearedAt,
    lastMessageAt: conversation.lastMessageAt,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    messageCount: conversation._count?.messages ?? conversation.messages?.length ?? 0,
    ...(includeMessages
      ? {
          messages: (conversation.messages || []).map((message) => ({
            id: message.id,
            role: message.role,
            content: message.content,
            model: message.model,
            provider: message.provider,
            metadata: message.metadata,
            createdAt: message.createdAt,
          })),
        }
      : {}),
  };
}

async function chat({ organizationId, userId, body }) {
  const message = String(body.message || "").trim();
  if (!message) throw assistantError("Message is required", 400, "MESSAGE_REQUIRED");
  if (message.length > MAX_MESSAGE_CHARS) throw assistantError(`Message must be ${MAX_MESSAGE_CHARS} characters or fewer`, 400, "MESSAGE_TOO_LONG");

  let conversation;
  if (body.conversationId) {
    conversation = await repo.findConversation({ organizationId, userId, id: body.conversationId });
    if (!conversation) throw assistantError("Conversation not found", 404, "CONVERSATION_NOT_FOUND");
  } else {
    conversation = await repo.createConversation({ organizationId, userId, title: titleFromMessage(message) });
    conversation.messages = [];
  }

  const intent = detectIntent(message);
  const context = await contextService.buildContext({
    organizationId,
    userId,
    message,
    leadId: body.leadId || null,
    dealId: body.dealId || null,
    emailConversationId: body.emailConversationId || null,
  });

  const history = buildHistory(conversation.messages || [], conversation.contextClearedAt);

  const userMessage = await repo.createMessage({
    organizationId,
    conversationId: conversation.id,
    role: "USER",
    content: message,
    metadata: { intent },
  });

  const fallback = fallbackForIntent(intent, context, message);
  let reply;
  let aiAvailable = false;
  let model = null;
  let provider = "FALLBACK";
  let warning = null;

  try {
    const generated = await llm.generateAssistantReply({
      message,
      contextText: context.contextText,
      history,
    });
    reply = { ...generated };
    aiAvailable = true;
    model = generated.model;
    provider = generated.provider;
  } catch (error) {
    const timedOut = error?.name === "AbortError" || /abort/i.test(String(error?.message || ""));
    reply = { ...fallback, source: "FALLBACK" };
    warning = timedOut
      ? "The local AI timed out, so this answer uses deterministic CRM analysis."
      : error?.code === "AI_UNAVAILABLE"
        ? "The local AI is unavailable, so this answer uses deterministic CRM analysis."
        : "The local AI response could not be validated, so this answer uses deterministic CRM analysis.";
  }

  if (!reply.answer) reply = { ...fallback, source: "FALLBACK" };

  const assistantMessage = await repo.createMessage({
    organizationId,
    conversationId: conversation.id,
    role: "ASSISTANT",
    content: reply.answer,
    model,
    provider,
    metadata: {
      intent,
      aiAvailable,
      confidence: reply.confidence,
      sources: context.sources,
      facts: reply.facts,
      suggestions: reply.suggestions,
      warning,
    },
  });

  const recommendationCandidates = [
    ...(Array.isArray(reply.recommendations) ? reply.recommendations : []),
    ...buildHeuristicRecommendations(context),
  ];
  const recommendations = await persistRecommendations({
    organizationId,
    userId,
    conversationId: conversation.id,
    candidates: recommendationCandidates,
  });

  const actionCandidates = [
    ...(Array.isArray(reply.proposedActions) ? reply.proposedActions : []),
    ...buildHeuristicActions(intent, context, fallback),
  ];
  const actionRequests = await persistActions({
    organizationId,
    userId,
    conversationId: conversation.id,
    messageId: assistantMessage.id,
    candidates: actionCandidates,
  });

  await repo.updateConversation(conversation.id, {
    lastMessageAt: new Date(),
    ...(conversation.title === "New conversation" ? { title: titleFromMessage(message) } : {}),
  });

  return {
    conversation: { id: conversation.id, title: conversation.title },
    userMessage: { id: userMessage.id, role: userMessage.role, content: userMessage.content, createdAt: userMessage.createdAt },
    assistantMessage: {
      id: assistantMessage.id,
      role: assistantMessage.role,
      content: assistantMessage.content,
      model,
      provider,
      metadata: assistantMessage.metadata,
      createdAt: assistantMessage.createdAt,
    },
    reply: {
      answer: reply.answer,
      facts: reply.facts || [],
      suggestions: reply.suggestions || [],
      confidence: reply.confidence ?? 0.5,
      needsMoreInfo: Boolean(reply.needsMoreInfo),
      source: aiAvailable ? "AI" : "FALLBACK",
    },
    sources: context.sources,
    recommendations: recommendations.map(publicRecommendation),
    actions: actionRequests.map(publicAction),
    aiAvailable,
    model,
    provider,
    warning,
  };
}

function publicRecommendation(record) {
  if (!record) return null;
  return {
    id: record.id,
    type: record.type,
    title: record.title,
    summary: record.summary,
    confidence: record.confidence,
    status: record.status,
    payload: record.payload,
    createdAt: record.createdAt,
  };
}

function publicAction(record) {
  if (!record) return null;
  return {
    id: record.id,
    actionType: record.actionType,
    status: record.status,
    summary: record.summary,
    payload: record.payload,
    targetType: record.targetType,
    targetId: record.targetId,
    execution: record.executions?.[0] || null,
    createdAt: record.createdAt,
  };
}

async function listConversations({ organizationId, userId }) {
  const conversations = await repo.listConversations({ organizationId, userId });
  return conversations.map((conversation) => publicConversation(conversation));
}

async function getConversation({ organizationId, userId, id }) {
  const conversation = await repo.findConversation({ organizationId, userId, id });
  if (!conversation) throw assistantError("Conversation not found", 404, "CONVERSATION_NOT_FOUND");
  const [actionRequests, recommendations] = await Promise.all([
    repo.listActionRequests({ organizationId, userId, conversationId: id }),
    repo.listRecommendations({ organizationId, userId, status: null }),
  ]);
  return {
    conversation: publicConversation(conversation, { includeMessages: true }),
    actions: actionRequests.map(publicAction),
    recommendations: recommendations.filter((item) => item.conversationId === id).map(publicRecommendation),
  };
}

async function deleteConversation({ organizationId, userId, id }) {
  const conversation = await repo.findConversation({ organizationId, userId, id });
  if (!conversation) throw assistantError("Conversation not found", 404, "CONVERSATION_NOT_FOUND");
  await repo.deleteConversation(id);
  return { id, deleted: true };
}

async function clearConversation({ organizationId, userId, id }) {
  const conversation = await repo.findConversation({ organizationId, userId, id });
  if (!conversation) throw assistantError("Conversation not found", 404, "CONVERSATION_NOT_FOUND");
  const updated = await repo.updateConversation(id, { contextClearedAt: new Date() });
  return publicConversation({ ...updated, messages: conversation.messages });
}

async function listRecommendations({ organizationId, userId, status = "ACTIVE" }) {
  const items = await repo.listRecommendations({ organizationId, userId, status: status === "ALL" ? null : status });
  return items.map(publicRecommendation);
}

async function dismissRecommendation({ organizationId, userId, id }) {
  const recommendation = await repo.findRecommendation({ organizationId, userId, id });
  if (!recommendation) throw assistantError("Recommendation not found", 404, "RECOMMENDATION_NOT_FOUND");
  const updated = await repo.updateRecommendation(id, { status: "DISMISSED" });
  return publicRecommendation(updated);
}

async function claimAction({ organizationId, userId, id }) {
  const request = await repo.findActionRequest({ organizationId, userId, id });
  if (!request) throw assistantError("Action request not found", 404, "ACTION_NOT_FOUND");
  if (request.status !== "PENDING") {
    throw assistantError(`Action is already ${request.status.toLowerCase()}`, 409, "ACTION_NOT_PENDING");
  }
  return request;
}

function friendlyExecutionError(error) {
  if (error?.status && error.status < 500) return error.message;
  return "The action could not be completed. No changes were saved.";
}

async function approveAction({ organizationId, userId, id }) {
  const request = await claimAction({ organizationId, userId, id });
  // Atomically claim the pending request so a double click cannot execute twice.
  const claimed = await prisma.aIActionRequest.updateMany({
    where: { id: request.id, organizationId, userId, status: "PENDING" },
    data: { status: "APPROVED" },
  });
  if (claimed.count === 0) throw assistantError("Action is no longer pending", 409, "ACTION_NOT_PENDING");

  try {
    const outcome = await actions.executeAction({
      organizationId,
      actorId: userId,
      actionType: request.actionType,
      payload: request.payload || {},
    });
    await repo.createActionExecution({
      organizationId,
      actionRequestId: request.id,
      executedById: userId,
      status: "SUCCESS",
      result: outcome,
      error: null,
    });
    const updated = await repo.updateActionRequest(request.id, { status: "EXECUTED" });
    return { action: publicAction(updated), outcome };
  } catch (error) {
    await repo.createActionExecution({
      organizationId,
      actionRequestId: request.id,
      executedById: userId,
      status: "FAILED",
      result: null,
      error: friendlyExecutionError(error),
    });
    await repo.updateActionRequest(request.id, { status: "FAILED" });
    throw assistantError(friendlyExecutionError(error), error.status || 400, error.code || "ACTION_FAILED");
  }
}

async function rejectAction({ organizationId, userId, id }) {
  const request = await claimAction({ organizationId, userId, id });
  const updated = await repo.updateActionRequest(request.id, { status: "REJECTED" });
  await repo.createActionExecution({
    organizationId,
    actionRequestId: request.id,
    executedById: userId,
    status: "REJECTED",
    result: null,
    error: null,
  });
  return { action: publicAction(updated) };
}

async function listActions({ organizationId, userId, conversationId = null }) {
  const items = await repo.listActionRequests({ organizationId, userId, conversationId });
  return items.map(publicAction);
}

module.exports = {
  chat,
  listConversations,
  getConversation,
  deleteConversation,
  clearConversation,
  listRecommendations,
  dismissRecommendation,
  approveAction,
  rejectAction,
  listActions,
  detectIntent,
  fallbackForIntent,
  publicConversation,
  publicRecommendation,
  publicAction,
  MAX_MESSAGE_CHARS,
};
