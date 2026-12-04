const { extractMetadata } = require("../services/metadataExtraction.service");
const { discoverContactPages, selectContactCandidate } = require("../services/contactPageDiscovery.service");
const { fetchContactPage, isPathAllowed } = require("../services/websiteFetch.service");

class PublicContactProvider {
  constructor({ fetcher } = {}) {
    this.fetcher = fetcher;
  }

  get name() {
    return "PUBLIC_CONTACT";
  }

  /**
   * Collects only contact details the site publishes. It fetches at most one
   * contact/about page, and only when robots.txt permits it.
   */
  async collect({ baseUrl, html, robots }) {
    const baseMetadata = extractMetadata(html, baseUrl);
    const candidates = discoverContactPages(html, baseUrl);
    const chosen = selectContactCandidate(candidates, (url) => isPathAllowed(url, robots));

    const result = {
      contactPageUrl: null,
      contactPageAvailable: false,
      publicEmail: baseMetadata.publicEmail,
      publicPhone: baseMetadata.publicPhone,
      address: baseMetadata.address,
      socialUrls: baseMetadata.socialUrls,
      sourceUrl: baseUrl,
      contactSourceUrl: null,
      errorMessage: null,
    };

    if (!chosen) return result;

    try {
      const page = await fetchContactPage(chosen.url, { fetcher: this.fetcher });
      const contactMetadata = extractMetadata(page.html, page.finalUrl);
      result.contactPageUrl = page.finalUrl;
      result.contactPageAvailable = true;
      result.contactSourceUrl = page.finalUrl;
      result.publicEmail = contactMetadata.publicEmail || result.publicEmail;
      result.publicPhone = contactMetadata.publicPhone || result.publicPhone;
      result.address = contactMetadata.address || result.address;
      result.socialUrls = Array.from(new Set([...result.socialUrls, ...contactMetadata.socialUrls])).slice(0, 10);
    } catch (error) {
      result.errorMessage = error.message || "Contact page could not be fetched.";
    }

    return result;
  }
}

module.exports = PublicContactProvider;
module.exports.PublicContactProvider = PublicContactProvider;
