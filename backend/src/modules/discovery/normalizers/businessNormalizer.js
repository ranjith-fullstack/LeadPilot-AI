const { normalizeDomain } = require("../../leads/leads.service");

function normalizePhone(phone) {
  if (!phone) return null;
  const cleaned = String(phone).replace(/[^\d+]/g, "");
  return cleaned.replace(/(?!^)\+/g, "") || null;
}

function normalizeUrl(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  try {
    const url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function clean(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text || null;
}

function normalizeSourceUrl(value, website) {
  if (website) return website;
  const raw = clean(value);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.includes(".")) return normalizeUrl(raw) || raw;
  return raw;
}

function normalize(raw, provider) {
  const website = normalizeUrl(raw.website);
  return {
    provider,
    externalId: clean(raw.externalId),
    businessName: clean(raw.businessName),
    website,
    domain: clean(raw.domain) || normalizeDomain(website),
    industry: clean(raw.industry),
    businessCategory: clean(raw.businessCategory),
    country: clean(raw.country),
    state: clean(raw.state),
    city: clean(raw.city),
    address: clean(raw.address),
    publicPhone: normalizePhone(raw.publicPhone),
    publicEmail: clean(raw.publicEmail) ? clean(raw.publicEmail).toLowerCase() : null,
    sourceUrl: normalizeSourceUrl(raw.sourceUrl, website),
    rawData: raw.rawData || raw,
  };
}

function includesValue(actual, expected) {
  if (!expected) return true;
  if (!actual) return false;
  return String(actual).toLowerCase().includes(String(expected).toLowerCase());
}

/**
 * Applies the user's criteria to a normalized record. Providers that cannot
 * filter server-side (manual, CSV, website) still honour the same rules here.
 */
function matchesCriteria(record, criteria = {}) {
  if (!includesValue(record.country, criteria.country)) return false;
  if (!includesValue(record.state, criteria.state)) return false;
  if (!includesValue(record.city, criteria.city)) return false;
  if (!includesValue(record.industry, criteria.industry)) return false;
  if (!includesValue(record.businessCategory, criteria.businessCategory)) return false;

  if (criteria.websiteAvailability === "WITH_WEBSITE" && !record.website) return false;
  if (criteria.websiteAvailability === "WITHOUT_WEBSITE" && record.website) return false;

  if (Array.isArray(criteria.keywords) && criteria.keywords.length > 0) {
    const haystack = [record.businessName, record.industry, record.businessCategory, record.city]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const everyKeyword = criteria.keywords.every((keyword) =>
      haystack.includes(String(keyword).toLowerCase()),
    );
    if (!everyKeyword) return false;
  }

  return true;
}

function isValid(record) {
  return Boolean(record.businessName);
}

module.exports = {
  normalize,
  normalizePhone,
  normalizeUrl,
  matchesCriteria,
  isValid,
  clean,
};
