const DiscoveryProvider = require("./discoveryProvider.interface");

class CsvProvider extends DiscoveryProvider {
  get name() { return "CSV"; }
  getCapabilities() {
    return {
      filters: ["rows[]", "country", "state", "city", "industry", "businessCategory", "keywords", "websiteAvailability"],
      pagination: false,
      rateLimit: "none",
      fields: ["businessName", "website", "domain", "industry", "businessCategory", "country", "state", "city", "address", "publicPhone", "publicEmail", "sourceUrl"],
      requirements: ["user-uploaded CSV"],
    };
  }
  async search(criteria) {
    const rows = Array.isArray(criteria.rows) ? criteria.rows : [];
    return rows.map((r, i) => ({
      externalId: r.externalId || `csv-${i}`,
      businessName: r.businessName || r["Business Name"] || r.name || r.Company,
      website: r.website || r.Website || null,
      industry: r.industry || r.Industry || null,
      businessCategory: r.businessCategory || null,
      country: r.country || r.Country || criteria.country || null,
      state: r.state || r.State || criteria.state || null,
      city: r.city || r.City || criteria.city || null,
      address: r.address || r.Address || null,
      publicPhone: r.phone || r.Phone || null,
      publicEmail: r.email || r.Email || null,
      sourceUrl: "csv-upload",
      rawData: r,
    }));
  }
  async getDetails() { return null; }
  async healthCheck() { return { healthy: true, message: "csv provider available" }; }
}

module.exports = CsvProvider;
module.exports.CsvProvider = CsvProvider;
