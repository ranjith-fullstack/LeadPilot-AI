/**
 * Lead scoring orchestration.
 *
 * Design decisions:
 *   - The numeric score is deterministic and rule-based. Ollama only produces
 *     the narrative analysis; it cannot change factor points.
 *   - Every scoring run is an immutable LeadScore row with its own factors and
 *     a history entry. Nothing is overwritten, so score history is preserved.
 *   - Identical inputs are not re-scored unless an explicit rescore is asked
 *     for. This prevents duplicate AI calls and duplicate history rows.
 *   - Scores become outdated when lead, website, verification or configuration
 *     inputs change. A fingerprint makes that detection explicit.
 */
const repo = require("./scoring.repository");
const ollama = require("./providers/ollama.provider");
const {
  DEFAULT_WEIGHTS,
  FACTOR_DEFINITIONS,
  FACTOR_KEYS,
  CATEGORY_DEFINITIONS,
  normalizeWeights,
  validateWeights,
  categoryDefinition,
} = require("./scoring.constants");
const { computeScore } = require("./services/scoringRules.service");
const { buildFingerprint } = require("./services/scoringFingerprint.service");
const {
  buildDeterministicAnalysis,
  normalizeAiAnalysis,
  buildOllamaPrompt,
} = require("./services/scoringAnalysis.service");

const inFlight = new Map();
const DUPLICATE_REASON = "UNCHANGED_INPUTS";

function scoringError(message, status = 400, code = null) {
  return Object.assign(new Error(message), { status, code });
}

function failureCode(error) {
  if (error && error.code) return error.code;
  if (error && error.status === 404) return "LEAD_NOT_FOUND";
  return "SCORING_FAILED";
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

function factorSortIndex(key) {
  return FACTOR_KEYS.indexOf(key);
}

function orderFactors(factors = []) {
  return [...factors].sort((a, b) => factorSortIndex(a.factorKey) - factorSortIndex(b.factorKey));
}

function hydrateScore(score) {
  if (!score) return null;
  return {
    ...score,
    factors: orderFactors(score.factors),
    categoryLabel: categoryDefinition(score.category).label,
    weights: normalizeWeights(score.weightsSnapshot),
  };
}

function topAndWeakFactors(factors) {
  const ratio = (factor) => (factor.weightMax ? factor.points / factor.weightMax : 0);
  const top = [...factors]
    .filter((factor) => factor.points > 0)
    .sort((a, b) => ratio(b) - ratio(a))
    .slice(0, 3)
    .map((factor) => `${factor.label} (${factor.points}/${factor.weightMax})`);
  const weak = [...factors]
    .filter((factor) => factor.weightMax > 0 && ratio(factor) < 0.4)
    .sort((a, b) => ratio(a) - ratio(b))
    .slice(0, 3)
    .map((factor) => `${factor.label} (${factor.points}/${factor.weightMax})`);
  return { top, weak };
}

function buildExplanation({ totalScore, category, confidence, dataCompleteness, factors }) {
  const definition = categoryDefinition(category);
  const { top, weak } = topAndWeakFactors(factors);
  const parts = [
    `Total score ${totalScore}/100 (${definition.label}).`,
    top.length ? `Strongest signals: ${top.join(", ")}.` : "No positive signals are stored yet.",
    weak.length ? `Weakest signals: ${weak.join(", ")}.` : "No factor is critically weak.",
    `Confidence is ${confidence.toLowerCase()} based on ${Math.round(
      dataCompleteness * 100,
    )}% field completeness.`,
    "Email validity is a technical signal only; mailbox existence is never confirmed.",
  ];
  return parts.join(" ");
}

async function getConfiguration({ organizationId, actorId = null }) {
  const config = await repo.getOrCreateConfiguration({ organizationId, actorId });
  return {
    ...config,
    weights: normalizeWeights(config.weights),
    factors: FACTOR_DEFINITIONS,
    defaults: DEFAULT_WEIGHTS,
  };
}

async function updateConfiguration({
  organizationId,
  actorId,
  weights,
  autoRescore,
  preferAi,
  aiModel,
}) {
  const existing = await repo.getOrCreateConfiguration({ organizationId, actorId });
  const nextWeights = weights === undefined ? normalizeWeights(existing.weights) : weights;

  const validation = validateWeights(nextWeights);
  if (!validation.valid) {
    throw scoringError(`Invalid scoring weights: ${validation.errors.join("; ")}`, 400, "INVALID_WEIGHTS");
  }

  const normalized = normalizeWeights(nextWeights);
  const weightsChanged =
    JSON.stringify(normalizeWeights(existing.weights)) !== JSON.stringify(normalized);
  const version = weightsChanged ? existing.version + 1 : existing.version;

  const config = await repo.updateConfiguration(organizationId, {
    weights: normalized,
    version,
    autoRescore: autoRescore === undefined ? existing.autoRescore : Boolean(autoRescore),
    preferAi: preferAi === undefined ? existing.preferAi : Boolean(preferAi),
    aiModel: aiModel === undefined ? existing.aiModel : aiModel || null,
    updatedById: actorId || null,
  });

  if (weightsChanged) {
    await repo.markAllOutdated(
      organizationId,
      "Scoring weights changed. Rescore to apply the new configuration.",
    );
  }

  await repo
    .createAuditLog({
      organizationId,
      actorUserId: actorId || null,
      action: "SCORING_CONFIGURATION_UPDATED",
      resourceType: "ScoringConfiguration",
      resourceId: config.id,
      metadata: {
        version: config.version,
        weightsChanged,
        autoRescore: config.autoRescore,
        preferAi: config.preferAi,
        weights: normalized,
      },
    })
    .catch(() => null);

  return {
    ...config,
    weights: normalized,
    factors: FACTOR_DEFINITIONS,
    defaults: DEFAULT_WEIGHTS,
  };
}

async function loadContext(organizationId, leadId) {
  const [lead, organization] = await Promise.all([
    repo.findLeadContext(organizationId, leadId),
    repo.findOrganization(organizationId),
  ]);
  if (!lead) throw scoringError("Lead not found", 404, "LEAD_NOT_FOUND");
  if (!organization) throw scoringError("Organization not found", 404, "ORGANIZATION_NOT_FOUND");
  return { lead, organization };
}

function contextParts(lead) {
  return {
    verification: (lead.emailVerifications && lead.emailVerifications[0]) || null,
    snapshot: (lead.websiteSnapshots && lead.websiteSnapshots[0]) || null,
    activities: lead.activities || [],
  };
}

async function buildAnalysis({
  lead,
  computed,
  shouldUseAi,
  config,
  organization,
}) {
  const fallback = buildDeterministicAnalysis({
    lead,
    factors: computed.factors,
    totalScore: computed.totalScore,
    category: computed.category,
    missingInformation: computed.missingInformation,
    confidence: computed.confidence,
    verification: contextParts(lead).verification,
  });

  if (!shouldUseAi) {
    return {
      analysis: fallback,
      scoringMethod: "RULE_BASED",
      aiAvailable: false,
      aiProvider: null,
      aiModel: null,
    };
  }

  const available = await ollama.isAvailable();
  if (!available) {
    return {
      analysis: { ...fallback, aiUnavailable: true },
      scoringMethod: "RULE_BASED",
      aiAvailable: false,
      aiProvider: null,
      aiModel: null,
    };
  }

  try {
    const prompt = buildOllamaPrompt({
      lead,
      factors: computed.factors,
      totalScore: computed.totalScore,
      category: computed.category,
      missingInformation: computed.missingInformation,
      confidence: computed.confidence,
    });
    const result = await ollama.generateAnalysis(prompt, { model: config.aiModel || undefined });
    return {
      analysis: normalizeAiAnalysis(result.analysis, fallback),
      scoringMethod: "AI_ASSISTED",
      aiAvailable: true,
      aiProvider: "ollama",
      aiModel: result.model,
    };
  } catch {
    // A model failure must never fail the scoring request or leak a prompt.
    return {
      analysis: { ...fallback, aiUnavailable: true },
      scoringMethod: "RULE_BASED",
      aiAvailable: false,
      aiProvider: null,
      aiModel: null,
    };
  }
}

async function runScoreLead({
  organizationId,
  leadId,
  actorId = null,
  useAi,
  force = false,
  reason = "MANUAL",
}) {
  const [{ lead, organization }, config] = await Promise.all([
    loadContext(organizationId, leadId),
    repo.getOrCreateConfiguration({ organizationId, actorId }),
  ]);
  const activeWeights = normalizeWeights(config.weights);
  const { verification, snapshot, activities } = contextParts(lead);

  const fingerprint = buildFingerprint({
    lead,
    organization,
    verification,
    snapshot,
    config,
  });

  const latest = await repo.findLatestScore(organizationId, leadId);

  if (
    latest &&
    !force &&
    !latest.isOutdated &&
    latest.inputFingerprint === fingerprint &&
    latest.configVersion === config.version
  ) {
    return {
      score: hydrateScore(latest),
      deduplicated: true,
      deduplicationReason: DUPLICATE_REASON,
      previousScore: latest.totalScore,
    };
  }

  const computed = computeScore({
    lead,
    organization,
    verification,
    snapshot,
    activities,
    weights: activeWeights,
  });

  const shouldUseAi =
    useAi === true ||
    (useAi === undefined && config.preferAi && process.env.NODE_ENV !== "test");

  const ai = await buildAnalysis({
    lead,
    computed,
    shouldUseAi,
    config,
    organization,
  });

  const explanation = buildExplanation({
    totalScore: computed.totalScore,
    category: computed.category,
    confidence: computed.confidence,
    dataCompleteness: computed.dataCompleteness,
    factors: computed.factors,
  });

  const created = await repo.createScore({
    score: {
      organizationId,
      leadId,
      totalScore: computed.totalScore,
      category: computed.category,
      scoringMethod: ai.scoringMethod,
      confidence: computed.confidence,
      summary: ai.analysis.leadSummary,
      explanation,
      aiProvider: ai.aiProvider,
      aiModel: ai.aiModel,
      aiAvailable: ai.aiAvailable,
      analysis: ai.analysis,
      inputFingerprint: fingerprint,
      isOutdated: false,
      outdatedReason: null,
      weightsSnapshot: activeWeights,
      configVersion: config.version,
      scoredById: actorId || null,
    },
    factors: computed.factors.map((factor) => ({
      organizationId,
      leadId,
      factorKey: factor.factorKey,
      label: factor.label,
      weightMax: factor.weightMax,
      points: factor.points,
      rationale: factor.rationale,
      evidence: factor.evidence || {},
      inferred: Boolean(factor.inferred),
      missingInfo: factor.missingInfo || null,
    })),
    history: {
      organizationId,
      leadId,
      previousScore: latest ? latest.totalScore : null,
      newScore: computed.totalScore,
      previousCategory: latest ? latest.category : null,
      newCategory: computed.category,
      method: ai.scoringMethod,
      reason,
      actorId: actorId || null,
    },
    activity: {
      organizationId,
      leadId,
      actorId: actorId || null,
      action: "LEAD_SCORED",
      description: `Lead scored ${computed.totalScore}/100 (${computed.category})`,
      metadata: {
        score: computed.totalScore,
        category: computed.category,
        method: ai.scoringMethod,
        reason,
      },
    },
    audit: {
      organizationId,
      actorUserId: actorId || null,
      action: "LEAD_SCORED",
      resourceType: "Lead",
      resourceId: leadId,
      metadata: {
        score: computed.totalScore,
        category: computed.category,
        method: ai.scoringMethod,
        reason,
      },
    },
  });

  return {
    score: hydrateScore(created),
    deduplicated: false,
    previousScore: latest ? latest.totalScore : null,
  };
}

async function scoreLead({ organizationId, leadId, actorId = null, useAi, force = false, reason = "MANUAL" }) {
  const key = `${organizationId}:${leadId}`;
  if (inFlight.has(key)) {
    const result = await inFlight.get(key);
    return { ...result, deduplicated: true, deduplicationReason: "IN_FLIGHT" };
  }

  const promise = runScoreLead({
    organizationId,
    leadId,
    actorId,
    useAi,
    force,
    reason,
  }).finally(() => inFlight.delete(key));

  inFlight.set(key, promise);
  return promise;
}

async function getLatestScore({ organizationId, leadId, refreshOutdated = true }) {
  const [{ lead, organization }, config, latest] = await Promise.all([
    loadContext(organizationId, leadId),
    repo.getOrCreateConfiguration({ organizationId }),
    repo.findLatestScore(organizationId, leadId),
  ]);
  if (!latest) return null;

  if (refreshOutdated && !latest.isOutdated) {
    const { verification, snapshot } = contextParts(lead);
    const fingerprint = buildFingerprint({ lead, organization, verification, snapshot, config });
    if (fingerprint !== latest.inputFingerprint) {
      const updated = await repo.updateScore(latest.id, {
        isOutdated: true,
        outdatedReason:
          "Lead data, website snapshot, email verification or scoring configuration changed after this score was calculated.",
      });
      return hydrateScore({ ...latest, ...updated, factors: latest.factors });
    }
  }

  return hydrateScore(latest);
}

async function listScoreRuns({ organizationId, leadId, page = 1, limit = 20 }) {
  await loadContext(organizationId, leadId);
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    repo.listScoreRuns(organizationId, leadId, skip, limit),
    repo.countScoreRuns(organizationId, leadId),
  ]);
  return {
    items: items.map(hydrateScore),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

async function getHistory({ organizationId, leadId, page = 1, limit = 20 }) {
  await loadContext(organizationId, leadId);
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    repo.listHistory(organizationId, leadId, skip, limit),
    repo.countHistory(organizationId, leadId),
  ]);
  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

const CATEGORY_ORDER = Object.fromEntries(
  CATEGORY_DEFINITIONS.map((definition, index) => [definition.key, index]),
);

async function listRanking({
  organizationId,
  page = 1,
  limit = 25,
  category,
  search,
  outdated,
  sortBy = "totalScore",
  sortOrder = "desc",
}) {
  const scores = await repo.findLatestScores(organizationId);
  const term = String(search || "").trim().toLowerCase();

  let filtered = scores.map(hydrateScore);
  if (category) filtered = filtered.filter((score) => score.category === category);
  if (outdated === true) filtered = filtered.filter((score) => score.isOutdated);
  if (outdated === false) filtered = filtered.filter((score) => !score.isOutdated);
  if (term) {
    filtered = filtered.filter((score) => {
      const lead = score.lead || {};
      return [lead.companyName, lead.fullName, lead.firstName, lead.lastName, lead.email, lead.industry]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }

  const direction = sortOrder === "asc" ? 1 : -1;
  const sorters = {
    totalScore: (a, b) => (a.totalScore - b.totalScore) * direction,
    category: (a, b) =>
      ((CATEGORY_ORDER[a.category] || 99) - (CATEGORY_ORDER[b.category] || 99)) * direction,
    createdAt: (a, b) => (new Date(a.createdAt) - new Date(b.createdAt)) * direction,
    companyName: (a, b) =>
      String((a.lead && a.lead.companyName) || "").localeCompare(
        String((b.lead && b.lead.companyName) || ""),
      ) * direction,
  };
  filtered.sort(sorters[sortBy] || sorters.totalScore);

  const total = filtered.length;
  const skip = (page - 1) * limit;
  const items = filtered.slice(skip, skip + limit);

  return {
    items,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    filters: { category: category || null, search: search || null, outdated: outdated ?? null },
  };
}

async function getStatistics({ organizationId }) {
  const [scores, totalLeads, totalRuns] = await Promise.all([
    repo.findLatestScores(organizationId),
    repo.countActiveLeads(organizationId),
    repo.countAllScoreRuns(organizationId),
  ]);

  const hydrated = scores.map(hydrateScore);
  const categoryCounts = Object.fromEntries(CATEGORY_DEFINITIONS.map((entry) => [entry.key, 0]));
  const methodCounts = { RULE_BASED: 0, AI_ASSISTED: 0 };
  const confidenceCounts = { LOW: 0, MEDIUM: 0, HIGH: 0 };
  let total = 0;
  let outdatedCount = 0;
  let lastScoredAt = null;

  for (const score of hydrated) {
    categoryCounts[score.category] = (categoryCounts[score.category] || 0) + 1;
    methodCounts[score.scoringMethod] = (methodCounts[score.scoringMethod] || 0) + 1;
    confidenceCounts[score.confidence] = (confidenceCounts[score.confidence] || 0) + 1;
    total += score.totalScore;
    if (score.isOutdated) outdatedCount += 1;
    if (!lastScoredAt || new Date(score.createdAt) > new Date(lastScoredAt)) {
      lastScoredAt = score.createdAt;
    }
  }

  const scoredLeads = hydrated.length;
  const topLeads = [...hydrated]
    .sort((a, b) => b.totalScore - a.totalScore)
    .slice(0, 5)
    .map((score) => ({
      leadId: score.leadId,
      totalScore: score.totalScore,
      category: score.category,
      categoryLabel: score.categoryLabel,
      confidence: score.confidence,
      isOutdated: score.isOutdated,
      lead: score.lead,
    }));

  return {
    totalLeads,
    scoredLeads,
    unscoredLeads: Math.max(0, totalLeads - scoredLeads),
    totalScoreRuns: totalRuns,
    outdatedCount,
    averageScore: scoredLeads ? Math.round((total / scoredLeads) * 10) / 10 : null,
    categoryCounts,
    distribution: CATEGORY_DEFINITIONS.map((entry) => ({
      key: entry.key,
      label: entry.label,
      min: entry.min,
      max: entry.max,
      count: categoryCounts[entry.key] || 0,
    })),
    methodCounts,
    confidenceCounts,
    topLeads,
    lastScoredAt,
    ai: {
      provider: "ollama",
      model: process.env.OLLAMA_MODEL || "llama3.2",
      note: "AI narration is used only when requested and available. The numeric score is always deterministic.",
    },
  };
}

async function bulkScore({
  organizationId,
  leadIds,
  actorId = null,
  useAi = false,
  force = false,
  reason = "BULK",
}) {
  const uniqueIds = Array.from(new Set((leadIds || []).filter(Boolean)));
  const leads = await repo.findLeadContexts(organizationId, uniqueIds);
  const found = new Set(leads.map((lead) => lead.id));
  const errors = uniqueIds
    .filter((id) => !found.has(id))
    .map((leadId) => ({
      leadId,
      code: "LEAD_NOT_FOUND",
      message: "Lead not found in this organization.",
    }));

  const results = await mapWithConcurrency(uniqueIds.filter((id) => found.has(id)), 3, async (leadId) => {
    try {
      const result = await scoreLead({
        organizationId,
        leadId,
        actorId,
        useAi,
        force,
        reason,
      });
      return {
        leadId,
        status: result.deduplicated ? "DEDUPLICATED" : "SCORED",
        totalScore: result.score.totalScore,
        category: result.score.category,
        categoryLabel: result.score.categoryLabel,
        confidence: result.score.confidence,
        scoringMethod: result.score.scoringMethod,
        isOutdated: result.score.isOutdated,
      };
    } catch (error) {
      errors.push({
        leadId,
        code: failureCode(error),
        message: error?.message || "Scoring failed for this lead.",
      });
      return {
        leadId,
        status: "FAILED",
        totalScore: null,
        category: null,
        error: error?.message || "Scoring failed for this lead.",
      };
    }
  });

  const scored = results.filter((result) => result.status === "SCORED").length;
  const deduplicated = results.filter((result) => result.status === "DEDUPLICATED").length;

  await repo
    .createAuditLog({
      organizationId,
      actorUserId: actorId || null,
      action: "LEADS_BULK_SCORED",
      resourceType: "Lead",
      resourceId: null,
      metadata: {
        requested: uniqueIds.length,
        scored,
        deduplicated,
        failed: errors.length,
        useAi: Boolean(useAi),
        force: Boolean(force),
      },
    })
    .catch(() => null);

  return {
    total: uniqueIds.length,
    scored,
    deduplicated,
    failed: errors.length,
    useAi: Boolean(useAi),
    force: Boolean(force),
    results,
    errors,
  };
}

async function markLeadScoresOutdated({
  organizationId,
  leadIds,
  reason = "Lead data changed after this score was calculated.",
}) {
  const uniqueIds = Array.from(new Set((leadIds || []).filter(Boolean)));
  if (!uniqueIds.length) return { updated: 0 };

  const result = await repo.markOutdatedForLeads(organizationId, uniqueIds, reason);

  // Automatic rescoring is optional, rule-based only, and disabled in tests so
  // background work cannot outlive the test database cleanup.
  if (process.env.NODE_ENV !== "test") {
    const config = await repo.findConfiguration(organizationId).catch(() => null);
    if (config && config.autoRescore) {
      setImmediate(() => {
        for (const leadId of uniqueIds) {
          scoreLead({
            organizationId,
            leadId,
            actorId: null,
            useAi: false,
            force: true,
            reason: "AUTO_RESCORE",
          }).catch(() => {
            // Automatic rescoring is best effort; the explicit UI action remains.
          });
        }
      });
    }
  }

  return { updated: result.count };
}

async function markLeadScoreOutdated({ organizationId, leadId, reason }) {
  return markLeadScoresOutdated({ organizationId, leadIds: [leadId], reason });
}

function resetInFlightForTests() {
  inFlight.clear();
}

module.exports = {
  DEFAULT_WEIGHTS,
  FACTOR_DEFINITIONS,
  getConfiguration,
  updateConfiguration,
  scoreLead,
  getLatestScore,
  listScoreRuns,
  getHistory,
  listRanking,
  getStatistics,
  bulkScore,
  markLeadScoreOutdated,
  markLeadScoresOutdated,
  hydrateScore,
  resetInFlightForTests,
};
