/**
 * Deterministic scoring rules.
 *
 * Every factor returns:
 *   - points and weightMax (so the UI can show "8 / 10")
 *   - a plain-language rationale
 *   - the evidence used (facts copied from stored records only)
 *   - whether the interpretation is inferred
 *   - the missing information that limited the factor
 *
 * Nothing here calls a network, invents a fact, or claims that a mailbox
 * exists. AI may later rewrite the narrative, but it cannot change these
 * numbers.
 */
const {
  DEFAULT_WEIGHTS,
  FACTOR_DEFINITIONS,
  HIGH_VALUE_INDUSTRIES,
  ADJACENT_INDUSTRIES,
  GROWTH_KEYWORDS,
  TECHNOLOGY_KEYWORDS,
  SENIOR_TITLE_PATTERN,
  DEFINITIVE_VERIFICATION_STATUSES,
  normalizeIndustry,
  normalizeWeights,
  classifyCategory,
} = require("../scoring.constants");

function hasValue(value) {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  return String(value).trim() !== "";
}

function text(value) {
  return hasValue(value) ? String(value).trim() : "";
}

function combineText(...values) {
  return values
    .map((value) => text(value))
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

function scale(max, ratio) {
  const points = Math.round(Math.max(0, Math.min(1, ratio)) * max);
  return Math.max(0, Math.min(max, points));
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchingKeywords(haystack, keywords) {
  if (!haystack) return [];
  return keywords.filter((keyword) => {
    const pattern = new RegExp(`\\b${escapeRegex(keyword)}\\b`, "i");
    return pattern.test(haystack);
  });
}

function parseCompanySize(value) {
  const raw = text(value).toLowerCase();
  if (!raw) return null;

  if (/^\d+$/.test(raw)) return Number(raw);

  const range = raw.match(/(\d[\d,]*)\s*(?:-|–|—|to)\s*(\d[\d,]*)/);
  if (range) {
    const low = Number(range[1].replace(/,/g, ""));
    const high = Number(range[2].replace(/,/g, ""));
    if (Number.isFinite(low) && Number.isFinite(high)) return Math.round((low + high) / 2);
  }

  const plus = raw.match(/(\d[\d,]*)\s*\+/);
  if (plus) return Number(plus[1].replace(/,/g, ""));

  if (/startup|micro|sole|freelancer/.test(raw)) return 8;
  if (/small|smb/.test(raw)) return 25;
  if (/medium|mid-market|mid market|midsize/.test(raw)) return 200;
  if (/large/.test(raw)) return 1000;
  if (/enterprise/.test(raw)) return 5000;

  return null;
}

function sizeRatio(size) {
  if (!Number.isFinite(size)) return 0;
  if (size <= 10) return 0.4;
  if (size <= 50) return 0.8;
  if (size <= 200) return 1;
  if (size <= 500) return 1;
  if (size <= 1000) return 0.8;
  if (size <= 5000) return 0.6;
  return 0.5;
}

function factor(definitions, key, weightMax, points, rationale, extras = {}) {
  const definition = definitions.find((entry) => entry.key === key);
  return {
    factorKey: key,
    label: definition ? definition.label : key,
    weightMax,
    points: Math.max(0, Math.min(weightMax, Math.round(points))),
    rationale,
    evidence: extras.evidence || {},
    inferred: Boolean(extras.inferred),
    missingInfo: extras.missingInfo || null,
  };
}

function industryFactor(defs, lead, organization, weights) {
  const max = weights.industryRelevance;
  const industry = normalizeIndustry(lead.industry);
  const target = normalizeIndustry(organization && organization.industry);

  if (!industry) {
    return factor(
      defs,
      "industryRelevance",
      max,
      0,
      "No industry is stored for this lead, so industry fit could not be assessed.",
      { missingInfo: "Industry is missing." },
    );
  }

  const matchesTarget =
    Boolean(target) && (industry.includes(target) || target.includes(industry));
  const highValue = HIGH_VALUE_INDUSTRIES.some(
    (entry) => industry.includes(entry) || entry.includes(industry),
  );
  const adjacent = ADJACENT_INDUSTRIES.some(
    (entry) => industry.includes(entry) || entry.includes(industry),
  );

  let ratio = 0.2;
  let rationale = `The industry "${text(lead.industry)}" is known but is not a declared target market.`;
  if (matchesTarget) {
    ratio = 1;
    rationale = `The industry "${text(lead.industry)}" matches the organization's target industry.`;
  } else if (highValue) {
    ratio = 0.8;
    rationale = `The industry "${text(lead.industry)}" is normally a high-value B2B segment.`;
  } else if (adjacent) {
    ratio = 0.47;
    rationale = `The industry "${text(lead.industry)}" is adjacent to typical B2B technology segments.`;
  }

  return factor(defs, "industryRelevance", max, scale(max, ratio), rationale, {
    evidence: {
      industry: text(lead.industry),
      targetIndustry: text(organization && organization.industry) || null,
      matchesTarget,
      highValue,
      adjacent,
    },
  });
}

function websiteFactor(defs, lead, snapshot, weights) {
  const max = weights.websiteQuality;
  const website = text(lead.website) || text(lead.domain);
  if (!website) {
    return factor(
      defs,
      "websiteQuality",
      max,
      0,
      "The lead has no stored website or domain.",
      { missingInfo: "Company website is missing." },
    );
  }

  let ratio = 0.2;
  const evidence = { website };
  const reasons = ["A website or domain is stored"];

  if (/^https:\/\//i.test(text(lead.website))) {
    ratio += 0.2;
    evidence.https = true;
    reasons.push("the stored URL uses HTTPS");
  }

  if (snapshot && snapshot.websiteAvailable === true) {
    ratio += 0.2;
    evidence.websiteAvailable = true;
    reasons.push("the latest stored snapshot reports the site as reachable");
  }

  if (
    snapshot &&
    Number.isInteger(snapshot.httpStatus) &&
    snapshot.httpStatus >= 200 &&
    snapshot.httpStatus < 400
  ) {
    ratio += 0.1;
    evidence.httpStatus = snapshot.httpStatus;
    reasons.push(`the snapshot returned HTTP ${snapshot.httpStatus}`);
  }

  const title = text(lead.websiteTitle) || text(snapshot && snapshot.pageTitle);
  if (title) {
    ratio += 0.1;
    evidence.pageTitle = title;
    reasons.push("a page title is available");
  }

  const description =
    text(lead.metaDescription) || text(snapshot && snapshot.metaDescription);
  if (description) {
    ratio += 0.1;
    reasons.push("a meta description is available");
  }

  const contactPage = text(lead.contactPageUrl) || text(snapshot && snapshot.contactPageUrl);
  if (contactPage) {
    ratio += 0.1;
    evidence.contactPageUrl = contactPage;
    reasons.push("a contact page is recorded");
  }

  return factor(
    defs,
    "websiteQuality",
    max,
    scale(max, ratio),
    `Website quality is based on stored facts: ${reasons.join(", ")}.`,
    { evidence },
  );
}

function companySizeFactor(defs, lead, weights) {
  const max = weights.companySize;
  const size = parseCompanySize(lead.companySize);
  if (!Number.isFinite(size)) {
    return factor(
      defs,
      "companySize",
      max,
      0,
      "No usable company size is stored for this lead.",
      { missingInfo: "Company size is missing or unparsable." },
    );
  }

  const ratio = sizeRatio(size);
  let rationale = `The stored company size (${text(lead.companySize)}) is outside the most productive sales band.`;
  if (ratio === 1) {
    rationale = `The stored company size (${text(lead.companySize)}) sits in the productive 51–500 employee band.`;
  } else if (ratio >= 0.8) {
    rationale = `The stored company size (${text(lead.companySize)}) is close to the productive sales band.`;
  }

  return factor(defs, "companySize", max, scale(max, ratio), rationale, {
    evidence: { companySize: text(lead.companySize), estimatedEmployees: size },
  });
}

function growthFactor(defs, lead, weights) {
  const max = weights.businessGrowth;
  const combined = combineText(lead.companyDescription, lead.metaDescription, lead.websiteTitle);
  if (!combined) {
    return factor(
      defs,
      "businessGrowth",
      max,
      0,
      "No company description or website copy is stored, so growth indicators could not be assessed.",
      { missingInfo: "Company description or website copy is missing." },
    );
  }

  const matched = matchingKeywords(combined, GROWTH_KEYWORDS);
  const ratio = Math.min(1, matched.length * 0.3);
  const rationale = matched.length
    ? `Stored company copy contains ${matched.length} explicit growth signal${
        matched.length === 1 ? "" : "s"
      }: ${matched.slice(0, 5).join(", ")}. This is a keyword-based inference, not a confirmed event.`
    : "No explicit growth language was found in the stored company copy. Absence of a keyword is not evidence of decline.";

  return factor(defs, "businessGrowth", max, scale(max, ratio), rationale, {
    evidence: { matchedSignals: matched.slice(0, 10) },
    inferred: true,
    missingInfo: matched.length ? null : "No growth language in stored company copy.",
  });
}

function emailFactor(defs, lead, verification, weights) {
  const max = weights.emailValidity;
  const email = text(lead.email);
  if (!email) {
    return factor(
      defs,
      "emailValidity",
      max,
      0,
      "The lead has no email address.",
      { missingInfo: "Email address is missing." },
    );
  }

  if (!verification) {
    return factor(
      defs,
      "emailValidity",
      max,
      scale(max, 0.27),
      "An email is stored but has not been verified. No syntax, domain or MX result exists yet.",
      {
        evidence: { emailPresent: true, verificationStatus: null },
        missingInfo: "Email has not been verified.",
      },
    );
  }

  const status = verification.status;
  let ratio = 0.27;
  let rationale = "The latest email check was inconclusive; retry it later.";

  switch (status) {
    case "DOMAIN_HAS_MX":
      ratio = 1;
      rationale =
        "The domain publishes MX records. This is a technical signal; mailbox existence is still unknown.";
      break;
    case "ROLE_BASED":
      ratio = verification.hasMxRecords ? 0.67 : 0.4;
      rationale =
        "The address is role-based (for example sales@ or info@). Role inboxes can be valid but are not personal mailboxes. Mailbox existence is unknown.";
      break;
    case "DISPOSABLE":
      ratio = verification.hasMxRecords ? 0.33 : 0.13;
      rationale =
        "The domain appears on a disposable-domain list. It may still receive mail, but it is a weaker outreach signal.";
      break;
    case "VALID_SYNTAX":
      ratio = 0.53;
      rationale =
        "The address syntax is valid, but no MX evidence was recorded. Mailbox existence is unknown.";
      break;
    case "NO_MX_RECORDS":
      ratio = 0.07;
      rationale =
        "The domain returned no MX records, so it cannot receive mail through MX at this time.";
      break;
    case "INVALID_SYNTAX":
    case "INVALID_DOMAIN":
      ratio = 0;
      rationale = "The latest email check found the address invalid.";
      break;
    case "DNS_TEMPORARY_FAILURE":
    case "UNKNOWN":
    default:
      ratio = 0.27;
      rationale =
        "The latest DNS check was inconclusive. This is not proof the address is invalid; retry later. Mailbox existence is unknown.";
      break;
  }

  return factor(defs, "emailValidity", max, scale(max, ratio), rationale, {
    evidence: {
      verificationStatus: status,
      hasMxRecords: Boolean(verification.hasMxRecords),
      isDisposable: Boolean(verification.isDisposable),
      isRoleBased: Boolean(verification.isRoleBased),
      mailboxExistence: "UNKNOWN",
      checkedAt: verification.checkedAt || null,
    },
  });
}

function contactFactor(defs, lead, weights) {
  const max = weights.contactCompleteness;
  const signals = [
    { key: "email", ratio: 0.3, present: hasValue(lead.email) },
    { key: "phone", ratio: 0.2, present: hasValue(lead.phone) },
    {
      key: "name",
      ratio: 0.1,
      present: hasValue(lead.fullName) || (hasValue(lead.firstName) && hasValue(lead.lastName)),
    },
    { key: "jobTitle", ratio: 0.1, present: hasValue(lead.jobTitle) },
    { key: "linkedinUrl", ratio: 0.1, present: hasValue(lead.linkedinUrl) },
    {
      key: "website",
      ratio: 0.1,
      present: hasValue(lead.website) || hasValue(lead.domain),
    },
    {
      key: "location",
      ratio: 0.1,
      present: hasValue(lead.city) || hasValue(lead.state) || hasValue(lead.country),
    },
  ];

  const present = signals.filter((signal) => signal.present).map((signal) => signal.key);
  const missing = signals.filter((signal) => !signal.present).map((signal) => signal.key);
  const ratio = signals.reduce(
    (total, signal) => total + (signal.present ? signal.ratio : 0),
    0,
  );

  return factor(
    defs,
    "contactCompleteness",
    max,
    scale(max, ratio),
    present.length
      ? `Contact fields present: ${present.join(", ")}.`
      : "No contact or identity fields are stored.",
    {
      evidence: { present, missing },
      missingInfo: missing.length ? `Missing contact fields: ${missing.join(", ")}.` : null,
    },
  );
}

function technologyFactor(defs, lead, snapshot, weights) {
  const max = weights.technologyRelevance;
  const combined = combineText(
    lead.companyDescription,
    lead.metaDescription,
    lead.websiteTitle,
    snapshot && snapshot.pageTitle,
    snapshot && snapshot.metaDescription,
  );
  const matched = matchingKeywords(combined, TECHNOLOGY_KEYWORDS);

  if (matched.length === 0) {
    const hasSite = hasValue(lead.website) || hasValue(lead.domain) || Boolean(snapshot);
    return factor(
      defs,
      "technologyRelevance",
      max,
      scale(max, hasSite ? 0.2 : 0),
      hasSite
        ? "A company website is stored, but no technology keywords were found in the available copy. This does not mean the company uses no technology."
        : "No website or company copy is stored, so technology relevance could not be assessed.",
      {
        evidence: { matchedKeywords: [] },
        inferred: true,
        missingInfo: hasSite
          ? "No technology keywords in stored website copy."
          : "Website or company copy is missing.",
      },
    );
  }

  const ratio = matched.length >= 3 ? 1 : matched.length === 2 ? 0.8 : 0.5;
  return factor(
    defs,
    "technologyRelevance",
    max,
    scale(max, ratio),
    `Stored company copy mentions ${matched.length} technology keyword${
      matched.length === 1 ? "" : "s"
    }: ${matched.slice(0, 6).join(", ")}. This is a text-based inference, not a verified tech stack.`,
    {
      evidence: { matchedKeywords: matched.slice(0, 10) },
      inferred: true,
    },
  );
}

function locationFactor(defs, lead, organization, weights) {
  const max = weights.locationRelevance;
  const leadCountry = text(lead.country);
  const leadCity = text(lead.city);
  const leadState = text(lead.state);
  const orgCountry = text(organization && organization.country);

  if (!leadCountry && !leadCity && !leadState) {
    return factor(
      defs,
      "locationRelevance",
      max,
      0,
      "No location is stored for this lead.",
      { missingInfo: "Lead location is missing." },
    );
  }

  if (orgCountry && leadCountry) {
    const match = organization.country.toLowerCase() === lead.country.toLowerCase();
    return factor(
      defs,
      "locationRelevance",
      max,
      scale(max, match ? 1 : 0.4),
      match
        ? `The lead country (${leadCountry}) matches the organization's country.`
        : `The lead country (${leadCountry}) differs from the organization's country (${orgCountry}).`,
      {
        evidence: { leadCountry, organizationCountry: orgCountry, matches: match },
      },
    );
  }

  const ratio = leadCountry ? 0.6 : 0.4;
  return factor(
    defs,
    "locationRelevance",
    max,
    scale(max, ratio),
    leadCountry
      ? `The lead country (${leadCountry}) is stored, but the organization has no country configured for comparison.`
      : "Only a city or state is stored, so country-level relevance could not be compared.",
    {
      evidence: { leadCountry: leadCountry || null, leadCity: leadCity || null, leadState: leadState || null },
      missingInfo: orgCountry ? null : "Organization country is not configured.",
    },
  );
}

function activityFactor(defs, lead, snapshot, activities, weights) {
  const max = weights.businessActivity;
  const signals = [];
  if (snapshot && snapshot.websiteAvailable === true) signals.push("website reachable");
  if (hasValue(lead.companyDescription) || hasValue(lead.metaDescription)) {
    signals.push("company description available");
  }
  if (hasValue(lead.contactPageUrl) || (snapshot && hasValue(snapshot.contactPageUrl))) {
    signals.push("contact page recorded");
  }
  if (Array.isArray(lead.socialUrls) && lead.socialUrls.length > 0) {
    signals.push("social profiles recorded");
  }
  if (snapshot && snapshot.checkedAt) {
    const ageMs = Date.now() - new Date(snapshot.checkedAt).getTime();
    if (Number.isFinite(ageMs) && ageMs <= 180 * 24 * 60 * 60 * 1000) {
      signals.push("website snapshot is recent");
    }
  }
  if (Array.isArray(activities) && activities.length > 0) {
    const latest = activities[0];
    const ageMs = latest && latest.createdAt ? Date.now() - new Date(latest.createdAt).getTime() : NaN;
    if (Number.isFinite(ageMs) && ageMs <= 30 * 24 * 60 * 60 * 1000) {
      signals.push("recent CRM activity");
    }
  }

  const ratio = Math.min(1, signals.length * 0.2);
  return factor(
    defs,
    "businessActivity",
    max,
    scale(max, ratio),
    signals.length
      ? `Activity evidence found: ${signals.join(", ")}.`
      : "No website, description, contact page or recent activity evidence is stored.",
    {
      evidence: { signals },
      missingInfo: signals.length ? null : "No business activity evidence is stored.",
    },
  );
}

function buyingPotentialFactor(defs, lead, computed, weights) {
  const max = weights.buyingPotential;
  const signals = [];

  if (SENIOR_TITLE_PATTERN.test(text(lead.jobTitle))) {
    signals.push({ key: "seniorTitle", ratio: 0.3, value: text(lead.jobTitle) });
  }

  const industry = computed.industryRelevance;
  if (industry.weightMax > 0 && industry.points / industry.weightMax >= 0.8) {
    signals.push({ key: "industryFit", ratio: 0.3, value: industry.points });
  }

  const size = computed.companySize;
  if (size.weightMax > 0 && size.points / size.weightMax >= 0.8) {
    signals.push({ key: "companySizeFit", ratio: 0.2, value: size.points });
  }

  const email = computed.emailValidity;
  if (email.weightMax > 0 && email.points / email.weightMax >= 0.67) {
    signals.push({ key: "emailSignal", ratio: 0.2, value: email.points });
  }

  const ratio = signals.reduce((total, signal) => total + signal.ratio, 0);
  return factor(
    defs,
    "buyingPotential",
    max,
    scale(max, ratio),
    signals.length
      ? `Buying potential combines ${signals.map((signal) => signal.key).join(", ")}. This is an inference from stored signals, not a prediction of a purchase.`
      : "Not enough seniority, fit, size or email signals are stored to infer buying potential.",
    {
      evidence: { signals: signals.map((signal) => signal.key) },
      inferred: true,
      missingInfo: signals.length
        ? null
        : "Seniority, industry fit, company size or verified email signals are missing.",
    },
  );
}

function computeConfidence({ dataCompleteness, verification, lead }) {
  const hasCore =
    hasValue(lead.industry) &&
    hasValue(lead.companySize) &&
    (hasValue(lead.website) || hasValue(lead.domain)) &&
    hasValue(lead.email);
  const definitive = verification && DEFINITIVE_VERIFICATION_STATUSES.includes(verification.status);

  if (dataCompleteness >= 0.75 && hasCore && definitive) return "HIGH";
  if (dataCompleteness >= 0.5) return "MEDIUM";
  return "LOW";
}

/**
 * Compute the deterministic score for one lead.
 *
 * @param {object} input
 * @param {object} input.lead
 * @param {object|null} input.organization
 * @param {object|null} input.verification latest EmailVerification row
 * @param {object|null} input.snapshot latest CompanyWebsiteSnapshot row
 * @param {object[]} input.activities recent LeadActivity rows
 * @param {object} [input.weights]
 */
function computeScore({
  lead,
  organization = null,
  verification = null,
  snapshot = null,
  activities = [],
  weights,
}) {
  const activeWeights = normalizeWeights(weights || DEFAULT_WEIGHTS);
  const defs = FACTOR_DEFINITIONS;

  const factors = [
    industryFactor(defs, lead, organization, activeWeights),
    websiteFactor(defs, lead, snapshot, activeWeights),
    companySizeFactor(defs, lead, activeWeights),
    growthFactor(defs, lead, activeWeights),
    emailFactor(defs, lead, verification, activeWeights),
    contactFactor(defs, lead, activeWeights),
    technologyFactor(defs, lead, snapshot, activeWeights),
    locationFactor(defs, lead, organization, activeWeights),
    activityFactor(defs, lead, snapshot, activities, activeWeights),
  ];

  const byKey = Object.fromEntries(factors.map((entry) => [entry.factorKey, entry]));
  byKey.buyingPotential = buyingPotentialFactor(defs, lead, byKey, activeWeights);
  factors.push(byKey.buyingPotential);

  const totalScore = Math.max(
    0,
    Math.min(
      100,
      factors.reduce((total, entry) => total + entry.points, 0),
    ),
  );
  const category = classifyCategory(totalScore);

  const missingInformation = Array.from(
    new Set(
      factors
        .map((entry) => entry.missingInfo)
        .filter(Boolean)
        .flatMap((entry) => String(entry).split(/(?<=\.)\s+/))
        .map((entry) => entry.trim())
        .filter(Boolean),
    ),
  );

  const completenessFields = [
    lead.industry,
    lead.companySize,
    lead.website || lead.domain,
    lead.email,
    lead.phone,
    lead.jobTitle,
    lead.country,
    lead.companyDescription || lead.metaDescription,
  ];
  const presentFields = completenessFields.filter((value) => hasValue(value)).length;
  const dataCompleteness = Math.round((presentFields / completenessFields.length) * 100) / 100;
  const confidence = computeConfidence({ dataCompleteness, verification, lead });

  return {
    totalScore,
    category,
    factors,
    missingInformation,
    dataCompleteness,
    confidence,
    weights: activeWeights,
  };
}

module.exports = {
  computeScore,
  parseCompanySize,
  computeConfidence,
  matchingKeywords,
  sizeRatio,
};
