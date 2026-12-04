const ollama = require("../scoring/providers/ollama.provider");

function clean(text, max = 12000) {
  if (text === null || text === undefined) return "";
  return String(text).replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim().slice(0, max);
}

function asList(value) {
  if (Array.isArray(value)) return value.map((v) => clean(v, 500)).filter(Boolean).slice(0, 20);
  if (typeof value === "string") return value.split(/\n|;|•|- /).map((v) => clean(v, 500)).filter(Boolean).slice(0, 20);
  return [];
}

function parseJson(raw) {
  const text = String(raw || "").trim();
  if (!text) throw new Error("Empty AI response");
  try { return JSON.parse(text); } catch {}
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) return JSON.parse(text.slice(start, end + 1));
  throw new Error("Invalid AI JSON");
}

function proposalContext(proposal, lead, deal, org) {
  return {
    organization: { name: org?.name || null, website: org?.website || null, industry: org?.industry || null },
    proposal: {
      title: proposal.title,
      type: proposal.type,
      currency: proposal.currency,
      customerName: proposal.customerName,
      customerCompany: proposal.customerCompany,
      projectDescription: clean(proposal.projectDescription, 2000),
      requirements: clean(proposal.requirements, 2000),
      scopeOfWork: clean(proposal.scopeOfWork, 2000),
      notes: clean(proposal.notes, 1000),
    },
    lead: lead ? {
      fullName: lead.fullName, companyName: lead.companyName, email: lead.email, jobTitle: lead.jobTitle,
      industry: lead.industry, website: lead.website, companyDescription: clean(lead.companyDescription, 1000),
      score: lead.score, status: lead.status,
    } : null,
    deal: deal ? {
      name: deal.name, value: deal.value?.toString?.() || deal.value, currency: deal.currency,
      stage: deal.stage?.name, probability: deal.probability, expectedCloseDate: deal.expectedCloseDate,
      services: deal.services, description: clean(deal.description, 1000),
    } : null,
    existingItems: (proposal.items || []).map((i) => ({ name: i.name, quantity: i.quantity, unitPrice: i.unitPrice, lineTotal: i.lineTotal })),
  };
}

function buildPrompt({ proposal, lead, deal, org, prompt }) {
  const context = JSON.stringify(proposalContext(proposal, lead, deal, org));
  return `You are an expert B2B proposal writer. Generate proposal content using ONLY the provided context.
Rules:
- Do not invent customer requirements, technical commitments, prices, guarantees, or timelines.
- If details are missing, explicitly mark them as "[To be confirmed]" or include them in missingDetails.
- Use existing company/deal/lead data where available.
- Keep language professional and factual.
- Return STRICT JSON only.

Required JSON shape:
{
  "executiveSummary": "string",
  "requirements": ["string"],
  "solution": "string",
  "scope": ["string"],
  "deliverables": ["string"],
  "technicalArchitecture": "string",
  "milestones": [{"name":"string","description":"string","target":"string"}],
  "timeline": [{"phase":"string","duration":"string","details":"string"}],
  "pricingExplanation": "string",
  "expectedOutcomes": ["string"],
  "assumptions": ["string"],
  "exclusions": ["string"],
  "termsAndConditions": ["string"],
  "missingDetails": ["string"]
}

User request: ${clean(prompt, 1000) || "Generate a complete proposal draft."}

Context JSON:
${context}`;
}

function normalizeAI(raw) {
  if (!raw || typeof raw !== "object") throw new Error("AI output invalid");
  const out = {
    executiveSummary: clean(raw.executiveSummary, 4000),
    requirements: asList(raw.requirements),
    solution: clean(raw.solution, 4000),
    scope: asList(raw.scope),
    deliverables: asList(raw.deliverables),
    technicalArchitecture: clean(raw.technicalArchitecture, 4000),
    milestones: Array.isArray(raw.milestones) ? raw.milestones.slice(0, 12).map((m) => ({
      name: clean(m?.name, 200), description: clean(m?.description, 500), target: clean(m?.target || m?.duration || m?.date, 120),
    })).filter((m) => m.name || m.description) : [],
    timeline: Array.isArray(raw.timeline) ? raw.timeline.slice(0, 12).map((t) => ({
      phase: clean(t?.phase || t?.name, 200), duration: clean(t?.duration || t?.target, 120), details: clean(t?.details || t?.description, 500),
    })).filter((t) => t.phase || t.details) : [],
    pricingExplanation: clean(raw.pricingExplanation, 3000),
    expectedOutcomes: asList(raw.expectedOutcomes),
    assumptions: asList(raw.assumptions),
    exclusions: asList(raw.exclusions),
    termsAndConditions: asList(raw.termsAndConditions),
    missingDetails: asList(raw.missingDetails),
  };
  if (!out.executiveSummary && !out.solution && out.scope.length === 0) throw new Error("AI output missing required content");
  return out;
}

async function generateWithAI({ proposal, lead, deal, org, prompt }) {
  const available = await ollama.isAvailable();
  if (!available) return { ...generateFallback({ proposal, lead, deal, org }), aiAvailable: false, provider: "FALLBACK" };
  try {
    const result = await ollama.generateAnalysis(buildPrompt({ proposal, lead, deal, org, prompt }), {
      temperature: 0.2,
      numPredict: 1800,
      timeoutMs: 90000,
    });
    const raw = result?.analysis ?? parseJson(result?.response);
    const parsed = normalizeAI(raw);
    return { content: parsed, aiAvailable: true, provider: "ollama", model: result?.model || null, warning: null };
  } catch (error) {
    return { ...generateFallback({ proposal, lead, deal, org }), aiAvailable: false, provider: "FALLBACK", warning: `AI generation unavailable: ${error.message}` };
  }
}

function generateFallback({ proposal, lead, deal }) {
  const company = proposal.customerCompany || lead?.companyName || "the customer";
  const type = String(proposal.type || "project").replace(/_/g, " ").toLowerCase();
  const hasRequirements = !!clean(proposal.requirements);
  const hasScope = !!clean(proposal.scopeOfWork);
  const missingDetails = [];
  if (!hasRequirements) missingDetails.push("Detailed customer requirements [To be confirmed]");
  if (!proposal.validUntil) missingDetails.push("Proposal validity period [To be confirmed]");
  if (!proposal.paymentTerms) missingDetails.push("Payment terms [To be confirmed]");
  if (!(proposal.items || []).length) missingDetails.push("Pricing and quotation line items [To be confirmed]");
  if (!clean(proposal.projectDescription)) missingDetails.push("Project description / business goals [To be confirmed]");
  return {
    content: {
      executiveSummary: `This proposal outlines a ${type} engagement for ${company}. ${clean(proposal.projectDescription) || "The project description should be confirmed with the customer before finalizing this proposal."}`,
      requirements: hasRequirements ? asList(proposal.requirements) : ["Customer requirements [To be confirmed]"],
      solution: `LeadPilot proposes a structured delivery approach for ${company}${deal?.name ? ` related to ${deal.name}` : ""}. The final solution details should be reviewed against confirmed requirements before sending.`,
      scope: hasScope ? asList(proposal.scopeOfWork) : ["Scope items [To be confirmed]"],
      deliverables: asList(proposal.deliverables).length ? asList(proposal.deliverables) : ["Deliverables [To be confirmed]"],
      technicalArchitecture: "Technical architecture summary [To be confirmed based on approved requirements].",
      milestones: [{ name: "Discovery and confirmation", description: "Confirm requirements, scope, and success criteria.", target: "[To be confirmed]" }, { name: "Delivery", description: "Execute agreed scope and milestones.", target: "[To be confirmed]" }],
      timeline: [{ phase: "Planning", duration: "[To be confirmed]", details: "Finalize scope, dependencies and schedule." }],
      pricingExplanation: (proposal.items || []).length ? "Pricing is based on the quotation items listed below. Final commercial terms should be reviewed before approval." : "Pricing [To be confirmed]. Add quotation items to calculate totals.",
      expectedOutcomes: ["Clear project scope and delivery plan [To be confirmed]", "Agreed commercial terms [To be confirmed]"],
      assumptions: ["Customer will provide timely access to required information and stakeholders. [To be confirmed]", "Scope changes may affect timeline and pricing. [To be confirmed]"],
      exclusions: ["Any work not explicitly listed in scope is excluded. [To be confirmed]"],
      termsAndConditions: proposal.termsAndConditions ? asList(proposal.termsAndConditions) : ["Payment terms [To be confirmed]", "Proposal validity [To be confirmed]", "Scope change process [To be confirmed]"],
      missingDetails,
    },
    aiAvailable: false,
    provider: "FALLBACK",
    model: null,
    warning: "Local AI unavailable; generated a deterministic draft from existing proposal data. Review all [To be confirmed] fields before approval.",
  };
}

module.exports = { generateWithAI, generateFallback };
