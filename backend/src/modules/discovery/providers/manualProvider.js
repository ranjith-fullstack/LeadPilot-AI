const DiscoveryProvider = require("./discoveryProvider.interface");

class ManualProvider extends DiscoveryProvider {
  get name() { return "MANUAL"; }
  getCapabilities() {
    return {
      filters: ["businesses[]", "country", "state", "city", "industry", "businessCategory", "keywords", "websiteAvailability"],
      pagination: false,
      rateLimit: "none",
      fields: ["businessName", "website", "domain", "industry", "businessCategory", "country", "state", "city", "address", "publicPhone", "publicEmail", "sourceUrl"],
      requirements: ["user-supplied business records"],
    };
  }
  async search(criteria) {
    const items = Array.isArray(criteria.businesses) ? criteria.businesses : [];
    return items.map((b, i) => ({
      externalId: b.externalId || `manual-${i}`,
      businessName: b.businessName || b.name,
      website: b.website || null,
      industry: b.industry || null,
      businessCategory: b.businessCategory || null,
      country: b.country || criteria.country || null,
      state: b.state || criteria.state || null,
      city: b.city || criteria.city || null,
      address: b.address || null,
      publicPhone: b.phone || null,
      publicEmail: b.email || null,
      sourceUrl: b.sourceUrl || "manual-entry",
      rawData: b,
    }));
  }
  async getDetails(sourceId) { return null; }
  async healthCheck() { return { healthy: true, message: "manual provider available" }; }
}

module.exports = ManualProvider;
module.exports.ManualProvider = ManualProvider;
