const DiscoveryProvider = require("./discoveryProvider.interface");
const { fetchJson } = require("../lib/safeFetch");

function pick(item, keys) {
  for (const key of keys) {
    const value = item[key];
    if (value !== undefined && value !== null && String(value).trim() !== "") return String(value).trim();
  }
  return null;
}

/**
 * Configurable open-data provider. It only runs when the operator explicitly
 * configures a permitted JSON dataset endpoint; otherwise it reports itself as
 * unavailable rather than inventing records.
 */
class OpenDataProvider extends DiscoveryProvider {
  constructor({ fetchJsonImpl = fetchJson } = {}) {
    super();
    this.fetchJson = fetchJsonImpl;
  }

  get name() { return "OPEN_DATA"; }

  getCapabilities() {
    return {
      filters: ["country", "city", "state", "industry", "keywords"],
      pagination: false,
      rateLimit: "depends on configured dataset",
      fields: ["businessName", "website", "industry", "city", "state", "country", "address", "publicPhone", "publicEmail"],
      requirements: [
        "DISCOVERY_OPEN_DATA_URL must point to a permitted JSON dataset endpoint",
        "endpoint must return an array or { results | businesses: [] }",
        "SSRF protections and response size limits apply",
      ],
    };
  }

  sourceUrl(criteria) {
    const base = process.env.DISCOVERY_OPEN_DATA_URL;
    if (!base) return null;
    const url = new URL(base);
    if (criteria.country) url.searchParams.set("country", criteria.country);
    if (criteria.state) url.searchParams.set("state", criteria.state);
    if (criteria.city) url.searchParams.set("city", criteria.city);
    if (criteria.industry) url.searchParams.set("industry", criteria.industry);
    if (Array.isArray(criteria.keywords) && criteria.keywords.length > 0) {
      url.searchParams.set("q", criteria.keywords.join(" "));
    }
    return url.toString();
  }

  async search(criteria = {}) {
    const sourceUrl = this.sourceUrl(criteria);
    if (!sourceUrl) {
      throw new Error(
        "Open data discovery is not configured. Set DISCOVERY_OPEN_DATA_URL to a permitted JSON dataset endpoint.",
      );
    }

    const response = await this.fetchJson(sourceUrl, { timeoutMs: 10000, maxBytes: 2 * 1024 * 1024 });
    const payload = response.data;
    const items = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.results)
        ? payload.results
        : Array.isArray(payload?.businesses)
          ? payload.businesses
          : null;

    if (!items) {
      throw new Error("Open data endpoint returned an unsupported payload shape.");
    }

    return items.slice(0, 1000).map((item, index) => ({
      externalId: pick(item, ["id", "externalId", "external_id", "place_id"]) || `open-data-${index}`,
      businessName: pick(item, ["businessName", "business_name", "name", "company", "company_name"]),
      website: pick(item, ["website", "url", "site"]),
      industry: pick(item, ["industry", "sector", "category"]),
      businessCategory: pick(item, ["businessCategory", "business_category", "type"]),
      country: pick(item, ["country", "country_name"]),
      state: pick(item, ["state", "region"]),
      city: pick(item, ["city", "town", "locality"]),
      address: pick(item, ["address", "street", "full_address"]),
      publicPhone: pick(item, ["publicPhone", "phone", "telephone"]),
      publicEmail: pick(item, ["publicEmail", "email"]),
      sourceUrl,
      rawData: item,
    }));
  }

  async getDetails() {
    return null;
  }

  async healthCheck() {
    if (!process.env.DISCOVERY_OPEN_DATA_URL) {
      return {
        healthy: false,
        message: "No open data source configured. Set DISCOVERY_OPEN_DATA_URL to enable this provider.",
      };
    }
    return { healthy: true, message: "Open data endpoint configured by the operator." };
  }
}

module.exports = OpenDataProvider;
module.exports.OpenDataProvider = OpenDataProvider;
