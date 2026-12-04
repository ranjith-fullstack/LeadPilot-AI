/**
 * Narrative analysis for a lead score.
 *
 * AI output is treated as untrusted text. It is normalised field by field and
 * every missing or invalid field falls back to deterministic text derived from
 * the factor evidence. The analysis never changes the numeric score and never
 * asserts a fact that is not present in the stored record.
 */
const { categoryDefinition } = require("../scoring.constants");

function hasValue(value) {
  return value !== null && value !== undefined && String(value).trim() !== "";
}

function cleanString(value, maxLength = 320) {
  if (!hasValue(value)) return "";
  return String(value).replace(/\s+/g, " ").trim().slice(0, maxLength);
}

function cleanArray(value, maxItems = 8, maxLength = 320) {
  if (Array.isArray(value)) {
    return value
      .map((entry) => cleanString(entry, maxLength))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(/\r?\n|;+/)
      .map((entry) => cleanString(entry.replace(/^[-*]\s*/, ""), maxLength))
      .filter(Boolean)
      .slice(0, maxItems);
  }
  return [];
}

function factorLine(factor) {
  return `${factor.label}: ${factor.rationale}`;
}

function scorePercent(factor) {
  if (!factor.weightMax) return 0;
  return factor.points / factor.weightMax;
}

function buildDeterministicAnalysis({
  lead,
  factors,
  totalScore,
  category,
  missingInformation,
  confidence,
  verification,
}) {
  const definition = categoryDefinition(category);
  const company = cleanString(lead.companyName) || "This lead";
  const positives = [...factors]
    .filter((factor) => factor.points > 0)
    .sort((a, b) => scorePercent(b) - scorePercent(a));
  const negatives = [...factors]
    .filter((factor) => factor.weightMax > 0 && scorePercent(factor) < 0.4)
    .sort((a, b) => scorePercent(a) - scorePercent(b));

  const strongest = positives.slice(0, 3);
  const summary = `${company} scores ${totalScore}/100 and is classified as ${definition.label.toLowerCase()}. ${
    strongest.length
      ? `The strongest stored signals are ${strongest.map((factor) => factor.label.toLowerCase()).join(", ")}.`
      : "No strong positive signals are stored yet."
  } Confidence is ${confidence.toLowerCase()} because it reflects the completeness of stored data, not a guarantee of purchase intent.`;

  const whyValuable = strongest.length
    ? strongest.map((factor) => factorLine(factor))
    : ["No factor currently has a positive score, so value cannot be inferred from stored data."];

  const requirements = [];
  const industry = cleanString(lead.industry);
  if (industry) {
    requirements.push(
      `A ${industry} company may need clearer pipeline visibility and repeatable lead qualification. This is inferred from industry alone.`,
    );
  }
  if (lead.companySize) {
    requirements.push(
      `The stored size (${cleanString(lead.companySize)}) suggests a team that may value workflows for prioritising and contacting the right accounts. This is inferred, not confirmed.`,
    );
  }
  const techFactor = factors.find((factor) => factor.factorKey === "technologyRelevance");
  if (techFactor && Array.isArray(techFactor.evidence?.matchedKeywords) && techFactor.evidence.matchedKeywords.length) {
    requirements.push(
      `The stored copy mentions ${techFactor.evidence.matchedKeywords.slice(0, 4).join(", ")}. This may indicate an existing tool stack that needs integration or consolidation; verify before assuming.`,
    );
  }
  if (requirements.length === 0) {
    requirements.push("Not enough company information is stored to infer business requirements.");
  }

  const painPoints = [];
  if (negatives.length) {
    painPoints.push(
      `The record is weak on ${negatives.slice(0, 3).map((factor) => factor.label.toLowerCase()).join(", ")}. That limits confident personalisation.`,
    );
  }
  if (!hasValue(lead.website) && !hasValue(lead.domain)) {
    painPoints.push("No company website is stored, so the offering and audience cannot be reviewed.");
  }
  if (!verification) {
    painPoints.push("The email has not been technically verified, so the team should confirm the address before outreach.");
  } else if (verification.status === "DNS_TEMPORARY_FAILURE" || verification.status === "UNKNOWN") {
    painPoints.push("The latest DNS check was inconclusive. Retry verification before relying on the address.");
  }
  if (painPoints.length === 0) {
    painPoints.push("No specific pain point can be inferred from the stored data. More discovery is required.");
  }

  let recommendedService =
    "Run lead enrichment first, then use a verified-contact outreach workflow.";
  if (definition.key === "HOT" || definition.key === "HIGH_POTENTIAL") {
    recommendedService =
      "Prioritise a personalised audit or consultation built around the stored industry and company context.";
  } else if (definition.key === "POOR_FIT") {
    recommendedService =
      "Do not invest in a tailored offer yet. Complete the record and re-score before assigning outreach effort.";
  }

  const title = cleanString(lead.jobTitle).toLowerCase();
  const senior = /ceo|cto|cfo|coo|cmo|founder|co-founder|owner|president|chief|head|director|vp|vice president/.test(title);
  let outreachStrategy;
  if (definition.key === "HOT") {
    outreachStrategy = senior
      ? "Use a short, senior-to-senior message that references the company context and proposes a specific next step."
      : "Use a concise value-first message, then ask one qualifying question before proposing a meeting.";
  } else if (definition.key === "HIGH_POTENTIAL") {
    outreachStrategy = "Lead with a relevant observation, offer one concrete resource, and ask a single qualifying question.";
  } else if (definition.key === "MEDIUM_POTENTIAL") {
    outreachStrategy = "Use a low-friction discovery message. Validate the company's needs before presenting a tailored offer.";
  } else if (definition.key === "LOW_POTENTIAL") {
    outreachStrategy = "Keep outreach light. Confirm fit and missing details before spending time on a tailored pitch.";
  } else {
    outreachStrategy = "Deprioritise outreach. Enrich the record or revisit the account when stronger fit signals exist.";
  }

  const lowScoreReasons = negatives.slice(0, 6).map((factor) => `${factor.label}: ${factor.rationale}`);
  const missing = missingInformation.length
    ? missingInformation
    : ["No critical fields are missing, but all inferred statements still require human review."];

  return {
    leadSummary: summary,
    whyValuable,
    businessRequirements: requirements.slice(0, 6),
    painPoints: painPoints.slice(0, 6),
    recommendedService,
    outreachStrategy,
    lowScoreReasons,
    missingInformation: missing,
    confidence,
    inferred: true,
    source: "RULE_BASED",
    disclaimer:
      "This analysis is inferred from stored lead, website and verification data. It is not a guarantee of intent, budget or deliverability. Verify before acting.",
  };
}

/**
 * Merge an AI response into the deterministic fallback. Any missing or invalid
 * field keeps the fallback value, so the UI always receives a complete, safe
 * analysis object.
 */
function normalizeAiAnalysis(raw, fallback) {
  const source = raw && typeof raw === "object" ? raw : {};
  const confidence = ["LOW", "MEDIUM", "HIGH"].includes(source.confidence)
    ? source.confidence
    : fallback.confidence;
  const cleanedWhy = cleanArray(source.whyValuable);
  const cleanedRequirements = cleanArray(source.businessRequirements || source.potentialRequirements);
  const cleanedPain = cleanArray(source.painPoints || source.possiblePainPoints);
  const cleanedLow = cleanArray(source.lowScoreReasons);
  const cleanedMissing = cleanArray(source.missingInformation);

  return {
    leadSummary: cleanString(source.leadSummary || source.summary) || fallback.leadSummary,
    whyValuable: cleanedWhy.length ? cleanedWhy : fallback.whyValuable,
    businessRequirements:
      cleanedRequirements.length ? cleanedRequirements : fallback.businessRequirements,
    painPoints: cleanedPain.length ? cleanedPain : fallback.painPoints,
    recommendedService:
      cleanString(source.recommendedService) || fallback.recommendedService,
    outreachStrategy:
      cleanString(source.outreachStrategy || source.recommendedOutreach) ||
      fallback.outreachStrategy,
    lowScoreReasons: cleanedLow.length ? cleanedLow : fallback.lowScoreReasons,
    missingInformation: cleanedMissing.length ? cleanedMissing : fallback.missingInformation,
    confidence,
    inferred: true,
    source: "OLLAMA",
    disclaimer: fallback.disclaimer,
  };
}

/**
 * Build a compact, privacy-conscious prompt. Email address, phone and any
 * other direct contact detail are intentionally excluded.
 */
function buildOllamaPrompt({ lead, factors, totalScore, category, missingInformation, confidence }) {
  const definition = categoryDefinition(category);
  const facts = {
    companyName: cleanString(lead.companyName, 160) || null,
    industry: cleanString(lead.industry, 120) || null,
    companySize: cleanString(lead.companySize, 60) || null,
    country: cleanString(lead.country, 80) || null,
    city: cleanString(lead.city, 80) || null,
    jobTitle: cleanString(lead.jobTitle, 120) || null,
    website: cleanString(lead.website || lead.domain, 200) || null,
    companyDescription: cleanString(lead.companyDescription, 900) || null,
    metaDescription: cleanString(lead.metaDescription, 500) || null,
    status: lead.status || null,
    totalScore,
    category: definition.label,
    confidence,
    factors: factors.map((factor) => ({
      label: factor.label,
      points: factor.points,
      weightMax: factor.weightMax,
      rationale: factor.rationale,
      inferred: factor.inferred,
      missingInfo: factor.missingInfo,
    })),
    missingInformation,
  };

  return [
    "You are a careful B2B sales analyst. Use ONLY the JSON facts below.",
    "Do not invent revenue, funding, headcount, intent, budget, technology, or pain points.",
    "Every statement must be labelled as an inference when it is not directly in the facts.",
    "Do not claim that an email mailbox exists or that the lead is verified.",
    "Return ONLY a JSON object with these keys:",
    "leadSummary (string), whyValuable (string array), businessRequirements (string array),",
    "painPoints (string array), recommendedService (string), outreachStrategy (string),",
    "lowScoreReasons (string array), missingInformation (string array),",
    'confidence ("LOW" | "MEDIUM" | "HIGH").',
    "Keep each array to at most 6 short items.",
    "",
    "FACTS:",
    JSON.stringify(facts),
  ].join("\n");
}

module.exports = {
  buildDeterministicAnalysis,
  normalizeAiAnalysis,
  buildOllamaPrompt,
  cleanString,
  cleanArray,
};
