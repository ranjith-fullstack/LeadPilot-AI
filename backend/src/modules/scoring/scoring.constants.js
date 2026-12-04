/**
 * Lead scoring constants and deterministic helpers.
 *
 * The score is always computed from explicit, inspectable factors. AI (Ollama)
 * only writes the narrative analysis; it never changes the numeric score. This
 * keeps results reproducible and testable, and makes the rule-based fallback
 * behave exactly like the AI-assisted path when Ollama is unavailable.
 */

const DEFAULT_WEIGHTS = Object.freeze({
  industryRelevance: 15,
  websiteQuality: 10,
  companySize: 10,
  businessGrowth: 10,
  emailValidity: 15,
  contactCompleteness: 10,
  technologyRelevance: 10,
  locationRelevance: 5,
  businessActivity: 5,
  buyingPotential: 10,
});

const FACTOR_DEFINITIONS = Object.freeze([
  {
    key: "industryRelevance",
    label: "Industry relevance",
    description: "How closely the lead's industry matches the organization's target market.",
  },
  {
    key: "websiteQuality",
    label: "Company website quality",
    description: "Presence and technical quality of the company website and stored snapshot.",
  },
  {
    key: "companySize",
    label: "Company size",
    description: "Firmographic size band compared with a productive sales sweet spot.",
  },
  {
    key: "businessGrowth",
    label: "Business growth indicators",
    description: "Explicit growth language found in stored company descriptions.",
  },
  {
    key: "emailValidity",
    label: "Email validity",
    description: "Latest technical email verification result. Mailbox existence is never confirmed.",
  },
  {
    key: "contactCompleteness",
    label: "Contact information completeness",
    description: "How many useful contact and identity fields are present.",
  },
  {
    key: "technologyRelevance",
    label: "Technology relevance",
    description: "Technology keywords found in stored website metadata.",
  },
  {
    key: "locationRelevance",
    label: "Location relevance",
    description: "Whether the lead's location matches the organization's market.",
  },
  {
    key: "businessActivity",
    label: "Business activity",
    description: "Evidence that the company website and record are active and maintained.",
  },
  {
    key: "buyingPotential",
    label: "Overall buying potential",
    description: "A transparent composite of seniority, fit, size and email signals.",
  },
]);

const FACTOR_KEYS = Object.freeze(FACTOR_DEFINITIONS.map((factor) => factor.key));
const WEIGHTS_TOTAL = 100;

const CATEGORY_DEFINITIONS = Object.freeze([
  { key: "HOT", label: "Hot lead", min: 90, max: 100 },
  { key: "HIGH_POTENTIAL", label: "High potential", min: 75, max: 89 },
  { key: "MEDIUM_POTENTIAL", label: "Medium potential", min: 50, max: 74 },
  { key: "LOW_POTENTIAL", label: "Low potential", min: 25, max: 49 },
  { key: "POOR_FIT", label: "Poor fit", min: 0, max: 24 },
]);

const HIGH_VALUE_INDUSTRIES = Object.freeze([
  "software",
  "saas",
  "technology",
  "information technology",
  "it services",
  "cloud",
  "cybersecurity",
  "data",
  "analytics",
  "artificial intelligence",
  "fintech",
  "financial services",
  "banking",
  "insurance",
  "healthcare",
  "medical",
  "pharmaceutical",
  "biotechnology",
  "manufacturing",
  "industrial",
  "logistics",
  "e-commerce",
  "ecommerce",
  "telecommunications",
  "telecom",
  "marketing",
  "advertising",
  "professional services",
  "consulting",
  "legal",
  "real estate",
  "energy",
  "automotive",
  "aerospace",
]);

const ADJACENT_INDUSTRIES = Object.freeze([
  "retail",
  "education",
  "hospitality",
  "travel",
  "construction",
  "agriculture",
  "food",
  "media",
  "entertainment",
  "non-profit",
  "nonprofit",
  "government",
  "utilities",
]);

const GROWTH_KEYWORDS = Object.freeze([
  "hiring",
  "we are growing",
  "growing",
  "growth",
  "expanding",
  "expansion",
  "raised",
  "funding",
  "series a",
  "series b",
  "series c",
  "series d",
  "new office",
  "launched",
  "launching",
  "rapid growth",
  "scaling",
  "scale-up",
  "acquired",
  "acquisition",
  "partnership",
  "opening",
  "record revenue",
]);

const TECHNOLOGY_KEYWORDS = Object.freeze([
  "shopify",
  "wordpress",
  "woocommerce",
  "magento",
  "hubspot",
  "salesforce",
  "zendesk",
  "intercom",
  "stripe",
  "react",
  "node",
  "aws",
  "azure",
  "google cloud",
  "api",
  "saas",
  "crm",
  "erp",
  "automation",
  "artificial intelligence",
  "machine learning",
  "cloud",
  "ecommerce",
  "e-commerce",
  "analytics",
]);

const SENIOR_TITLE_PATTERN =
  /\b(ceo|cto|cfo|coo|cmo|founder|co-founder|owner|president|chief|head|director|vp|vice president|manager|lead)\b/i;

const DEFINITIVE_VERIFICATION_STATUSES = Object.freeze([
  "DOMAIN_HAS_MX",
  "VALID_SYNTAX",
  "NO_MX_RECORDS",
  "INVALID_SYNTAX",
  "INVALID_DOMAIN",
  "DISPOSABLE",
  "ROLE_BASED",
]);

function normalizeIndustry(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ");
}

function normalizeWeights(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const weights = {};
  for (const key of FACTOR_KEYS) {
    const value = Number(source[key]);
    weights[key] = Number.isFinite(value)
      ? Math.max(0, Math.min(WEIGHTS_TOTAL, Math.round(value)))
      : DEFAULT_WEIGHTS[key];
  }
  return weights;
}

function validateWeights(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { valid: false, total: 0, errors: ["weights must be an object"] };
  }

  const unknownKeys = Object.keys(raw).filter((key) => !FACTOR_KEYS.includes(key));
  if (unknownKeys.length > 0) {
    errors.push(`unknown weight keys: ${unknownKeys.join(", ")}`);
  }

  let total = 0;
  for (const key of FACTOR_KEYS) {
    const value = raw[key];
    if (!Number.isInteger(value)) {
      errors.push(`${key} must be an integer`);
      continue;
    }
    if (value < 0 || value > WEIGHTS_TOTAL) {
      errors.push(`${key} must be between 0 and ${WEIGHTS_TOTAL}`);
    }
    total += value;
  }

  if (total !== WEIGHTS_TOTAL) {
    errors.push(`weights must total ${WEIGHTS_TOTAL}, received ${total}`);
  }

  return { valid: errors.length === 0, total, errors };
}

function classifyCategory(totalScore) {
  const score = Math.max(0, Math.min(WEIGHTS_TOTAL, Math.round(Number(totalScore) || 0)));
  const category = CATEGORY_DEFINITIONS.find(
    (entry) => score >= entry.min && score <= entry.max,
  );
  return category ? category.key : "POOR_FIT";
}

function categoryDefinition(key) {
  return (
    CATEGORY_DEFINITIONS.find((entry) => entry.key === key) || CATEGORY_DEFINITIONS[4]
  );
}

module.exports = {
  DEFAULT_WEIGHTS,
  FACTOR_DEFINITIONS,
  FACTOR_KEYS,
  WEIGHTS_TOTAL,
  CATEGORY_DEFINITIONS,
  HIGH_VALUE_INDUSTRIES,
  ADJACENT_INDUSTRIES,
  GROWTH_KEYWORDS,
  TECHNOLOGY_KEYWORDS,
  SENIOR_TITLE_PATTERN,
  DEFINITIVE_VERIFICATION_STATUSES,
  normalizeIndustry,
  normalizeWeights,
  validateWeights,
  classifyCategory,
  categoryDefinition,
};
