const DiscoveryProvider = require("./discoveryProvider.interface");
const { fetchHtml } = require("../lib/safeFetch");

function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

function firstMatch(html, patterns) {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match && match[1]) return decodeEntities(match[1]);
  }
  return null;
}

function cleanText(value) {
  if (!value) return null;
  const text = decodeEntities(value).replace(/\s+/g, " ").trim();
  return text || null;
}

function extractEmails(html) {
  const matches = html.match(/mailto:([^"'>?\s]+)/gi) || [];
  const seen = new Set();
  const emails = [];
  for (const match of matches) {
    const email = decodeURIComponent(match.replace(/^mailto:/i, "").split("?")[0]).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    if (seen.has(email)) continue;
    seen.add(email);
    emails.push(email);
    if (emails.length >= 3) break;
  }
  return emails;
}

function extractPhones(html) {
  const matches = html.match(/tel:([+\d\s().-]{7,})/gi) || [];
  const phones = [];
  const seen = new Set();
  for (const match of matches) {
    const phone = match.replace(/^tel:/i, "").trim();
    if (seen.has(phone)) continue;
    seen.add(phone);
    phones.push(phone);
    if (phones.length >= 3) break;
  }
  return phones;
}

class WebsiteProvider extends DiscoveryProvider {
  constructor({ fetchPage = fetchHtml, timeoutMs = 8000, maxBytes = 512 * 1024 } = {}) {
    super();
    this.fetchPage = fetchPage;
    this.timeoutMs = timeoutMs;
    this.maxBytes = maxBytes;
  }

  get name() { return "WEBSITE"; }

  getCapabilities() {
    return {
      filters: ["url", "urls[]", "country", "state", "city", "industry", "businessCategory", "keywords", "websiteAvailability"],
      pagination: false,
      rateLimit: "sequential, 8s timeout per request",
      fields: ["businessName", "website", "domain", "publicEmail", "publicPhone", "sourceUrl"],
      requirements: [
        "URLs supplied by the user",
        "publicly reachable HTML pages only",
        "private, loopback and link-local addresses are blocked",
      ],
    };
  }

  async search(criteria) {
    const urls = Array.isArray(criteria.urls)
      ? criteria.urls
      : criteria.url
        ? [criteria.url]
        : [];
    const results = [];
    const failures = [];

    for (const rawUrl of urls.slice(0, 25)) {
      try {
        const page = await this.fetchPage(rawUrl, { timeoutMs: this.timeoutMs, maxBytes: this.maxBytes });
        const html = page.html || "";
        const finalUrl = new URL(page.finalUrl);
        const title = firstMatch(html, [
          /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:site_name["']/i,
          /<title[^>]*>([\s\S]*?)<\/title>/i,
          /<h1[^>]*>([\s\S]*?)<\/h1>/i,
        ]);
        const description = firstMatch(html, [
          /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i,
          /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i,
        ]);
        const hostname = finalUrl.hostname.replace(/^www\./, "").toLowerCase();
        const emails = extractEmails(html);
        const phones = extractPhones(html);

        results.push({
          externalId: hostname,
          businessName: cleanText(title) || hostname,
          website: page.finalUrl,
          domain: hostname,
          industry: null,
          businessCategory: null,
          country: criteria.country || null,
          state: criteria.state || null,
          city: criteria.city || null,
          address: null,
          publicPhone: phones[0] || null,
          publicEmail: emails[0] || null,
          sourceUrl: page.finalUrl,
          rawData: { title: cleanText(title), description, emails, phones, status: page.status },
        });
      } catch (error) {
        failures.push({ url: rawUrl, error: error.message || "Website could not be read" });
      }
    }

    return { results, failures };
  }

  async getDetails(sourceId) {
    return null;
  }

  async healthCheck() {
    return { healthy: true, message: "Website provider ready; fetches user-supplied public pages only" };
  }
}

module.exports = WebsiteProvider;
module.exports.WebsiteProvider = WebsiteProvider;
module.exports.decodeEntities = decodeEntities;
module.exports.extractEmails = extractEmails;
module.exports.extractPhones = extractPhones;
