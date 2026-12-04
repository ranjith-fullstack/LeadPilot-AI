const repo = require("./enrichment.repository");
const WebsiteMetadataProvider = require("./providers/websiteMetadata.provider");
const PublicContactProvider = require("./providers/publicContact.provider");
const { normalizeWebsiteInput, classifyFetchError, EnrichmentError } = require("./services/urlSafety.service");
const history = require("./services/enrichmentHistory.service");

/**
 * Documented population policy
 * ----------------------------
 * Enrichment never writes to a lead automatically. Every collected value is
 * stored as a PENDING suggestion, whether the target field was empty or already
 * populated. A user must accept it explicitly. This keeps empty fields from
 * being silently filled with low-quality data and guarantees an audit trail for
 * every accepted change. When a field already has a value we also store that
 * old value on the suggestion so the reviewer sees the conflict.
 */
const POPULATION_POLICY = "ALL_SUGGESTIONS_REQUIRE_MANUAL_ACCEPTANCE";

const FIELD_GROUPS = {
  WEBSITE_METADATA: ["websiteTitle", "metaDescription", "canonicalUrl", "websiteLanguage"],
  COMPANY_DESCRIPTION: ["companyDescription", "industry", "businessCategory"],
  PUBLIC_CONTACT: ["publicEmail", "publicPhone", "address", "contactPageUrl", "socialUrls"],
};

const RECORD_FIELD_NAMES = {
  publicEmail: "email",
  publicPhone: "phone",
};

// Test seam: replaces the hardened network fetcher with a deterministic mock.
let fetcherOverride;

function setFetcher(fetcher) {
  fetcherOverride = fetcher || undefined;
}

function getFetcher() {
  return fetcherOverride;
}

function hasValue(value) {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  return String(value).trim() !== "";
}

function comparable(value) {
  if (Array.isArray(value)) return JSON.stringify(value);
  return value === null || value === undefined ? "" : String(value).trim();
}

function leadValue(lead, fieldName) {
  const value = lead[fieldName];
  if (fieldName === "socialUrls") return Array.isArray(value) ? value : null;
  return hasValue(value) ? String(value).trim() : null;
}

function oldValueFor(lead, fieldName) {
  const existing = leadValue(lead, fieldName);
  if (!hasValue(existing)) return null;
  return Array.isArray(existing) ? JSON.stringify(existing) : existing;
}

function suggestionFor(lead, fieldName, newValue, { sourceUrl, sourceType, confidence }) {
  if (!hasValue(newValue)) return null;
  const normalized = Array.isArray(newValue) ? JSON.stringify(newValue) : String(newValue).trim();
  if (!normalized) return null;

  const oldValue = oldValueFor(lead, fieldName);
  if (oldValue !== null && comparable(oldValue) === comparable(normalized)) return null;

  return {
    fieldName,
    oldValue,
    newValue: normalized,
    sourceUrl,
    sourceType,
    confidence,
    verificationStatus: "PENDING",
  };
}

function buildSuggestions({ lead, metadata, contact, fields, pageUrl }) {
  const requested = new Set(fields);
  const suggestions = [];
  const contactSource = contact?.contactSourceUrl || pageUrl;
  const baseSource = pageUrl;

  if (requested.has("WEBSITE_METADATA")) {
    const entries = [
      ["websiteTitle", metadata.title, 0.95],
      ["metaDescription", metadata.description, 0.95],
      ["canonicalUrl", metadata.canonicalUrl || metadata.ogUrl, 0.9],
      ["websiteLanguage", metadata.language, 0.9],
    ];
    for (const [fieldName, value, confidence] of entries) {
      const suggestion = suggestionFor(lead, fieldName, value, {
        sourceUrl: baseSource,
        sourceType: "WEBSITE_METADATA",
        confidence,
      });
      if (suggestion) suggestions.push(suggestion);
    }
  }

  if (requested.has("COMPANY_DESCRIPTION")) {
    const entries = [
      ["companyDescription", metadata.description, 0.75],
      ["industry", metadata.industry, 0.9],
      ["businessCategory", metadata.businessCategory, 0.8],
    ];
    for (const [fieldName, value, confidence] of entries) {
      const suggestion = suggestionFor(lead, fieldName, value, {
        sourceUrl: baseSource,
        sourceType: metadata.jsonLdType ? "STRUCTURED_DATA" : "WEBSITE_METADATA",
        confidence,
      });
      if (suggestion) suggestions.push(suggestion);
    }
  }

  if (requested.has("PUBLIC_CONTACT")) {
    const contactPageUrl = contact?.contactPageUrl || null;
    const entries = [
      ["email", contact?.publicEmail || metadata.publicEmail, 0.95],
      ["phone", contact?.publicPhone || metadata.publicPhone, 0.95],
      ["address", contact?.address || metadata.address, 0.85],
      ["contactPageUrl", contactPageUrl, 0.95],
      ["socialUrls", contact?.socialUrls || metadata.socialUrls, 0.9],
    ];
    for (const [fieldName, value, confidence] of entries) {
      const suggestion = suggestionFor(lead, fieldName, value, {
        sourceUrl: fieldName === "contactPageUrl" ? contactPageUrl || contactSource : contactSource,
        sourceType: "PUBLIC_CONTACT",
        confidence,
      });
      if (suggestion) suggestions.push(suggestion);
    }
  }

  return suggestions;
}

function errorCodeOf(error) {
  if (error instanceof EnrichmentError) return error.code;
  return classifyFetchError(error);
}

async function persistFailureSnapshot({ organizationId, leadId, website, errorMessage }) {
  try {
    await repo.createSnapshot({
      organizationId,
      leadId,
      website,
      httpStatus: null,
      websiteAvailable: false,
      checkedAt: new Date(),
      errorMessage,
    });
  } catch {
    // A snapshot failure must not mask the original enrichment error.
  }
}

async function runEnrichmentJob(jobId, organizationId) {
  const job = await repo.findJob(jobId);
  if (!job || job.organizationId !== organizationId || job.status !== "QUEUED") return;

  await repo.updateJob(jobId, { status: "RUNNING", startedAt: new Date() });

  let website = job.sourceUrl || null;

  try {
    const lead = await repo.findLead(job.leadId);
    if (!lead || lead.organizationId !== organizationId) {
      throw new EnrichmentError("LEAD_NOT_FOUND", "Lead not found.", 404);
    }

    const candidate = job.sourceUrl || lead.website || lead.domain;
    if (!hasValue(candidate)) {
      throw new EnrichmentError("MISSING_WEBSITE", "The lead has no company website or domain to enrich.", 400);
    }

    website = normalizeWebsiteInput(candidate);
    if (job.sourceUrl !== website) {
      await repo.updateJob(jobId, { sourceUrl: website });
    }

    const fetcher = getFetcher();
    const websiteProvider = new WebsiteMetadataProvider({ fetcher });
    const intelligence = await websiteProvider.collect(website);
    const { metadata } = intelligence;

    const requested = new Set(job.requestedFields || []);

    let contact = null;
    if (requested.has("PUBLIC_CONTACT")) {
      const contactProvider = new PublicContactProvider({ fetcher });
      contact = await contactProvider.collect({
        baseUrl: intelligence.finalUrl,
        html: intelligence.html,
        robots: intelligence.robots,
      });
    }

    const contactPageUrl =
      contact?.contactPageUrl || metadata.contactCandidates?.[0]?.url || null;
    const contactPageAvailable = Boolean(contact?.contactPageAvailable || metadata.contactCandidates?.[0]);

    await repo.createSnapshot({
      organizationId,
      leadId: lead.id,
      website,
      httpStatus: intelligence.httpStatus,
      websiteAvailable: true,
      pageTitle: metadata.title,
      metaDescription: metadata.description,
      canonicalUrl: metadata.canonicalUrl || metadata.ogUrl,
      contactPageUrl,
      language: metadata.language,
      robotsStatus: intelligence.robots?.status || "UNAVAILABLE",
      sitemapAvailable: Boolean(intelligence.sitemapAvailable),
      contactPageAvailable,
      checkedAt: new Date(),
      errorMessage: contact?.errorMessage || null,
    });

    const suggestions = buildSuggestions({
      lead,
      metadata,
      contact,
      fields: job.requestedFields || [],
      pageUrl: intelligence.finalUrl,
    });

    for (const suggestion of suggestions) {
      await repo.upsertPendingRecord({
        organizationId,
        leadId: lead.id,
        enrichmentJobId: job.id,
        fieldName: suggestion.fieldName,
        oldValue: suggestion.oldValue,
        newValue: suggestion.newValue,
        sourceUrl: suggestion.sourceUrl,
        sourceType: suggestion.sourceType,
        confidence: suggestion.confidence,
        verificationStatus: "PENDING",
        collectedAt: new Date(),
      });
    }

    const partial = Boolean(contact?.errorMessage);
    await repo.updateJob(jobId, {
      status: partial ? "PARTIALLY_COMPLETED" : "COMPLETED",
      completedAt: new Date(),
      errorCode: partial ? "CONTACT_PAGE_FAILED" : null,
      errorMessage: partial ? contact.errorMessage : null,
    });
  } catch (error) {
    const code = errorCodeOf(error);
    const message = error?.message || "Company enrichment failed.";

    if (website) {
      await persistFailureSnapshot({
        organizationId,
        leadId: job.leadId,
        website,
        errorMessage: message,
      });
    }

    await repo.updateJob(jobId, {
      status: "FAILED",
      completedAt: new Date(),
      errorCode: code,
      errorMessage: message,
    });
  }
}

async function createJob({ organizationId, leadId, userId, fields, website }) {
  const lead = await repo.findLead(leadId);
  if (!lead || lead.organizationId !== organizationId) {
    throw Object.assign(new Error("Lead not found"), { status: 404 });
  }

  const requestedFields = Array.from(new Set(fields || []));
  if (requestedFields.length === 0) {
    throw Object.assign(new Error("At least one enrichment field group is required"), { status: 400 });
  }
  for (const group of requestedFields) {
    if (!FIELD_GROUPS[group]) {
      throw Object.assign(new Error(`Unsupported enrichment field group: ${group}`), { status: 400 });
    }
  }

  const candidate = website || lead.website || lead.domain;
  if (!hasValue(candidate)) {
    throw Object.assign(new Error("The lead has no company website or domain to enrich."), {
      status: 400,
      code: "MISSING_WEBSITE",
    });
  }

  const sourceUrl = normalizeWebsiteInput(candidate);

  const job = await repo.createJob({
    organizationId,
    leadId: lead.id,
    requestedById: userId,
    status: "QUEUED",
    sourceUrl,
    requestedFields,
  });

  // Enrichment jobs run in-process, consistent with discovery. Failures are
  // persisted on the job instead of being lost with the request.
  setImmediate(() => {
    runEnrichmentJob(job.id, organizationId).catch(async (error) => {
      try {
        await repo.updateJob(job.id, {
          status: "FAILED",
          completedAt: new Date(),
          errorCode: errorCodeOf(error),
          errorMessage: error?.message || "Company enrichment failed.",
        });
      } catch {
        // The job row may have been removed with its lead; nothing else to do.
      }
    });
  });

  return job;
}

async function getJob(jobId, organizationId) {
  return history.getJob(jobId, organizationId);
}

async function listSuggestions(organizationId, leadId) {
  return history.listSuggestions(organizationId, leadId);
}

async function listHistory(organizationId, leadId) {
  return history.listHistory(organizationId, leadId);
}

async function listJobsForLead(organizationId, leadId) {
  return history.listJobsForLead(organizationId, leadId);
}

async function latestSnapshot(organizationId, leadId) {
  return history.latestSnapshot(organizationId, leadId);
}

module.exports = {
  POPULATION_POLICY,
  FIELD_GROUPS,
  RECORD_FIELD_NAMES,
  createJob,
  runEnrichmentJob,
  getJob,
  listSuggestions,
  listHistory,
  listJobsForLead,
  latestSnapshot,
  setFetcher,
  buildSuggestions,
};
