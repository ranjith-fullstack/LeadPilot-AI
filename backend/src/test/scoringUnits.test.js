const {
  DEFAULT_WEIGHTS,
  FACTOR_KEYS,
  WEIGHTS_TOTAL,
  CATEGORY_DEFINITIONS,
  normalizeWeights,
  validateWeights,
  classifyCategory,
  categoryDefinition,
} = require("../modules/scoring/scoring.constants");
const { computeScore, parseCompanySize } = require("../modules/scoring/services/scoringRules.service");
const { buildFingerprint } = require("../modules/scoring/services/scoringFingerprint.service");
const {
  buildDeterministicAnalysis,
  normalizeAiAnalysis,
  buildOllamaPrompt,
} = require("../modules/scoring/services/scoringAnalysis.service");
const ollama = require("../modules/scoring/providers/ollama.provider");

describe("scoring constants", () => {
  it("weights total 100 and cover every factor", () => {
    expect(Object.keys(DEFAULT_WEIGHTS)).toEqual(FACTOR_KEYS);
    expect(Object.values(DEFAULT_WEIGHTS).reduce((sum, value) => sum + value, 0)).toBe(WEIGHTS_TOTAL);
  });

  it("validates exact 100 and rejects other totals", () => {
    expect(validateWeights(DEFAULT_WEIGHTS).valid).toBe(true);
    expect(validateWeights({ ...DEFAULT_WEIGHTS, industryRelevance: 16 }).valid).toBe(false);
    expect(validateWeights({}).errors.length).toBeGreaterThan(0);
  });

  it("classifies every band", () => {
    expect(classifyCategory(100)).toBe("HOT");
    expect(classifyCategory(80)).toBe("HIGH_POTENTIAL");
    expect(classifyCategory(60)).toBe("MEDIUM_POTENTIAL");
    expect(classifyCategory(30)).toBe("LOW_POTENTIAL");
    expect(classifyCategory(10)).toBe("POOR_FIT");
    expect(classifyCategory(0)).toBe("POOR_FIT");
  });

  it("normalizes missing weights back to defaults", () => {
    const weights = normalizeWeights({ industryRelevance: 20 });
    expect(weights.industryRelevance).toBe(20);
    expect(weights.websiteQuality).toBe(DEFAULT_WEIGHTS.websiteQuality);
  });
});

describe("company size parser", () => {
  it.each([
    ["1-10", 6],
    ["11-50", 31],
    ["51-200", 126],
    ["201-500", 351],
    ["1000+", 1000],
    ["medium", 200],
  ])("parses %s", (input, expected) => {
    expect(parseCompanySize(input)).toBe(expected);
  });
});

describe("score calculation", () => {
  const emptyLead = { companyName: "Empty Co" };

  it("returns between 0 and 100", () => {
    const result = computeScore({ lead: emptyLead, weights: DEFAULT_WEIGHTS });
    expect(result.totalScore).toBeGreaterThanOrEqual(0);
    expect(result.totalScore).toBeLessThanOrEqual(100);
  });

  it("scores a rich lead highly", () => {
    const lead = {
      firstName: "A",
      lastName: "B",
      fullName: "A B",
      companyName: "Acme",
      jobTitle: "CEO",
      email: "a@acme.com",
      phone: "+1",
      website: "https://acme.com",
      domain: "acme.com",
      industry: "SaaS",
      companySize: "51-200",
      country: "United States",
      city: "Austin",
      linkedinUrl: "https://linkedin.com/x",
      companyDescription: "We are growing fast and hiring. Our cloud analytics platform.",
      metaDescription: "Automated CRM and analytics",
      websiteTitle: "Acme analytics",
      contactPageUrl: "https://acme.com/contact",
      socialUrls: ["https://linkedin.com/x"],
      status: "NEW",
      updatedAt: new Date(),
    };
    const result = computeScore({
      lead,
      organization: { industry: "SaaS", country: "United States" },
      verification: { status: "DOMAIN_HAS_MX", hasMxRecords: true },
      snapshot: {
        websiteAvailable: true,
        httpStatus: 200,
        pageTitle: "Acme",
        metaDescription: "desc",
        contactPageUrl: "contact",
        checkedAt: new Date(),
      },
      activities: [{ createdAt: new Date() }],
      weights: DEFAULT_WEIGHTS,
    });
    expect(result.totalScore).toBeGreaterThanOrEqual(90);
    expect(result.category).toBe("HOT");
    expect(result.factors).toHaveLength(10);
  });

  it("scores a lead with no data as poor fit", () => {
    const result = computeScore({ lead: emptyLead, weights: DEFAULT_WEIGHTS });
    expect(result.totalScore).toBeLessThanOrEqual(24);
    expect(result.category).toBe("POOR_FIT");
    expect(result.missingInformation.length).toBeGreaterThan(0);
  });

  it("keeps email validity technical and never claims mailbox existence", () => {
    const result = computeScore({
      lead: { companyName: "X", email: "x@example.com" },
      verification: { status: "DOMAIN_HAS_MX", hasMxRecords: true },
      weights: DEFAULT_WEIGHTS,
    });
    const factor = result.factors.find((entry) => entry.factorKey === "emailValidity");
    expect(factor.rationale).toMatch(/mailbox existence is still unknown|unknown/i);
    expect(factor.evidence.mailboxExistence).toBe("UNKNOWN");
  });

  it("treats disposable and role-based as scored, not invalid", () => {
    const disposable = computeScore({
      lead: { companyName: "X", email: "x@mailinator.com" },
      verification: { status: "DISPOSABLE", hasMxRecords: true },
      weights: DEFAULT_WEIGHTS,
    }).factors.find((entry) => entry.factorKey === "emailValidity");
    const role = computeScore({
      lead: { companyName: "X", email: "sales@example.com" },
      verification: { status: "ROLE_BASED", hasMxRecords: true },
      weights: DEFAULT_WEIGHTS,
    }).factors.find((entry) => entry.factorKey === "emailValidity");
    expect(disposable.points).toBeGreaterThan(0);
    expect(role.points).toBeGreaterThan(0);
  });

  it("respects configured weights", () => {
    const weights = normalizeWeights({ ...DEFAULT_WEIGHTS, industryRelevance: 40, websiteQuality: 0 });
    const result = computeScore({
      lead: { companyName: "X", industry: "SaaS", website: "https://x.com" },
      organization: { industry: "SaaS" },
      weights,
    });
    const industry = result.factors.find((entry) => entry.factorKey === "industryRelevance");
    const website = result.factors.find((entry) => entry.factorKey === "websiteQuality");
    expect(industry.weightMax).toBe(40);
    expect(website.weightMax).toBe(0);
    expect(website.points).toBe(0);
  });
});

describe("fingerprint", () => {
  it("changes when a lead field changes", () => {
    const base = { lead: { companyName: "Acme", industry: "SaaS" }, organization: null, verification: null, snapshot: null, config: { version: 1, weights: DEFAULT_WEIGHTS } };
    const first = buildFingerprint(base);
    const second = buildFingerprint({ ...base, lead: { ...base.lead, industry: "Finance" } });
    expect(first).not.toBe(second);
  });

  it("changes when verification checkedAt changes", () => {
    const base = { lead: { companyName: "Acme" }, organization: null, verification: { status: "DOMAIN_HAS_MX", checkedAt: "2026-01-01T00:00:00.000Z", hasMxRecords: true }, snapshot: null, config: { version: 1, weights: DEFAULT_WEIGHTS } };
    const first = buildFingerprint(base);
    const second = buildFingerprint({ ...base, verification: { ...base.verification, checkedAt: "2026-01-02T00:00:00.000Z" } });
    expect(first).not.toBe(second);
  });
});

describe("analysis", () => {
  it("deterministic analysis has all required fields", () => {
    const lead = { companyName: "Acme", industry: "SaaS" };
    const computed = computeScore({ lead, weights: DEFAULT_WEIGHTS });
    const analysis = buildDeterministicAnalysis({
      lead,
      factors: computed.factors,
      totalScore: computed.totalScore,
      category: computed.category,
      missingInformation: computed.missingInformation,
      confidence: computed.confidence,
      verification: null,
    });
    expect(analysis.leadSummary).toContain("Acme");
    expect(Array.isArray(analysis.whyValuable)).toBe(true);
    expect(Array.isArray(analysis.businessRequirements)).toBe(true);
    expect(Array.isArray(analysis.painPoints)).toBe(true);
    expect(analysis.recommendedService).toBeTruthy();
    expect(analysis.outreachStrategy).toBeTruthy();
    expect(Array.isArray(analysis.lowScoreReasons)).toBe(true);
    expect(Array.isArray(analysis.missingInformation)).toBe(true);
    expect(analysis.inferred).toBe(true);
    expect(analysis.source).toBe("RULE_BASED");
  });

  it("normalizes AI output and falls back missing fields", () => {
    const lead = { companyName: "Acme" };
    const computed = computeScore({ lead, weights: DEFAULT_WEIGHTS });
    const fallback = buildDeterministicAnalysis({
      lead,
      factors: computed.factors,
      totalScore: computed.totalScore,
      category: computed.category,
      missingInformation: computed.missingInformation,
      confidence: computed.confidence,
      verification: null,
    });
    const normalized = normalizeAiAnalysis({ leadSummary: "Short summary", confidence: "HIGH" }, fallback);
    expect(normalized.leadSummary).toBe("Short summary");
    expect(normalized.confidence).toBe("HIGH");
    expect(normalized.whyValuable).toEqual(fallback.whyValuable);
    expect(normalized.source).toBe("OLLAMA");
  });

  it("builds a prompt that excludes direct contact details", () => {
    const lead = { companyName: "Acme", email: "secret@example.com", phone: "123" };
    const computed = computeScore({ lead, weights: DEFAULT_WEIGHTS });
    const prompt = buildOllamaPrompt({
      lead,
      factors: computed.factors,
      totalScore: computed.totalScore,
      category: computed.category,
      missingInformation: computed.missingInformation,
      confidence: computed.confidence,
    });
    expect(prompt).not.toContain("secret@example.com");
    expect(prompt).not.toContain("123");
  });
});

describe("ollama provider", () => {
  afterEach(() => {
    ollama.resetOllamaForTests();
  });

  it("returns false when the server is unavailable", async () => {
    ollama.setFetchForTests(async () => {
      throw new Error("down");
    });
    expect(await ollama.isAvailable()).toBe(false);
  });

  it("parses an Ollama JSON response", async () => {
    ollama.setFetchForTests(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ response: JSON.stringify({ leadSummary: "ok" }) }),
    }));
    const result = await ollama.generateAnalysis("prompt");
    expect(result.analysis.leadSummary).toBe("ok");
  });

  it("throws on malformed JSON", async () => {
    ollama.setFetchForTests(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ response: "not json" }),
    }));
    await expect(ollama.generateAnalysis("prompt")).rejects.toThrow();
  });
});
