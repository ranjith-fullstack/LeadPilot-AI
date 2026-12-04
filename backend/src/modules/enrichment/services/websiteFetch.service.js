const { fetchSafe } = require("../../discovery/lib/safeFetch");
const {
  normalizeWebsiteInput,
  classifyFetchError,
  EnrichmentError,
} = require("./urlSafety.service");
const { extractMetadata } = require("./metadataExtraction.service");

const USER_AGENT = "LeadPilotAI-Enrichment/1.0 (+user-requested company enrichment)";

const PAGE_OPTIONS = {
  contentTypes: ["text/html", "application/xhtml+xml"],
  accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
  maxBytes: 512 * 1024,
  timeoutMs: 8000,
  maxRedirects: 3,
  userAgent: USER_AGENT,
};

const TEXT_OPTIONS = {
  contentTypes: ["text/plain", "text/html"],
  accept: "text/plain,*/*;q=0.1",
  maxBytes: 64 * 1024,
  timeoutMs: 5000,
  maxRedirects: 2,
  userAgent: USER_AGENT,
};

const XML_OPTIONS = {
  contentTypes: ["application/xml", "text/xml", "text/plain"],
  accept: "application/xml,text/xml;q=0.9,*/*;q=0.1",
  maxBytes: 1024 * 1024,
  timeoutMs: 6000,
  maxRedirects: 2,
  userAgent: USER_AGENT,
};

function decorate(error) {
  if (!error.errorCode) error.errorCode = classifyFetchError(error);
  return error;
}

async function callFetcher(fetcher, url, options) {
  try {
    return await fetcher(url, options);
  } catch (error) {
    throw decorate(error);
  }
}

function parseRobots(text) {
  const rules = [];
  const sitemaps = [];
  let agents = [];

  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const directive = line.slice(0, separator).trim().toLowerCase();
    const value = line.slice(separator + 1).trim();

    if (directive === "sitemap") {
      if (/^https?:\/\//i.test(value)) sitemaps.push(value);
      continue;
    }
    if (directive === "user-agent") {
      agents.push(value.toLowerCase());
      continue;
    }
    if (directive === "allow" || directive === "disallow") {
      const applies = agents.length === 0 || agents.some((agent) => agent === "*" || agent.includes("leadpilot"));
      if (!applies) continue;
      if (!value) continue; // empty Disallow means allow everything
      rules.push({ path: value, allow: directive === "allow" });
    }
  }

  return { rules, sitemaps };
}

function isPathAllowed(url, robots) {
  if (!robots || robots.status === "UNAVAILABLE") return true;
  const path = `${new URL(url).pathname}${new URL(url).search}`;
  let best = null;
  for (const rule of robots.rules || []) {
    if (!path.startsWith(rule.path)) continue;
    if (!best || rule.path.length > best.path.length || (rule.path.length === best.path.length && rule.allow)) {
      best = rule;
    }
  }
  return best ? best.allow : true;
}

async function fetchRobots(website, fetcher = fetchSafe) {
  const origin = new URL(website).origin;
  try {
    const response = await callFetcher(fetcher, `${origin}/robots.txt`, TEXT_OPTIONS);
    const parsed = parseRobots(response.body);
    return {
      status: isPathAllowed(`${origin}/`, { rules: parsed.rules, status: "ALLOWED" }) ? "ALLOWED" : "DISALLOWED",
      rules: parsed.rules,
      sitemaps: parsed.sitemaps,
      sourceUrl: `${origin}/robots.txt`,
    };
  } catch (error) {
    return {
      status: "UNAVAILABLE",
      rules: [],
      sitemaps: [],
      sourceUrl: `${origin}/robots.txt`,
      errorMessage: error.message,
    };
  }
}

async function fetchSitemap(origin, robots, fetcher = fetchSafe) {
  const candidates = (robots.sitemaps.length ? robots.sitemaps : [`${origin}/sitemap.xml`]).filter((candidate) => {
    try {
      return new URL(candidate).origin === origin;
    } catch {
      return false;
    }
  });
  for (const candidate of candidates.slice(0, 2)) {
    try {
      const response = await callFetcher(fetcher, candidate, XML_OPTIONS);
      if (response.status >= 200 && response.status < 300 && response.body) return true;
    } catch {
      // Sitemap availability is informational only.
    }
  }
  return false;
}

async function fetchPage(rawUrl, { fetcher = fetchSafe } = {}) {
  const url = normalizeWebsiteInput(rawUrl);
  if (!url) throw new EnrichmentError("MISSING_WEBSITE", "The lead has no company website or domain to enrich.", 400);
  const response = await callFetcher(fetcher, url, PAGE_OPTIONS);
  return {
    website: url,
    finalUrl: response.finalUrl || url,
    httpStatus: response.status,
    html: response.body,
  };
}

async function fetchContactPage(rawUrl, { fetcher = fetchSafe } = {}) {
  return fetchPage(rawUrl, { fetcher });
}

/**
 * Fetches a company website with the hardened fetcher and collects website
 * intelligence. Robots, sitemap and contact-page checks are best-effort and
 * never invent values.
 */
async function collectWebsiteIntelligence(rawUrl, { fetcher = fetchSafe } = {}) {
  const website = normalizeWebsiteInput(rawUrl);
  if (!website) throw new EnrichmentError("MISSING_WEBSITE", "The lead has no company website or domain to enrich.", 400);

  let robots = await fetchRobots(website, fetcher);
  if (!isPathAllowed(website, robots)) {
    throw new EnrichmentError("BLOCKED_URL", "The website's robots policy does not permit this page to be fetched.", 400);
  }

  const page = await fetchPage(website, { fetcher });
  const finalOrigin = new URL(page.finalUrl).origin;
  if (finalOrigin !== new URL(website).origin) {
    robots = await fetchRobots(page.finalUrl, fetcher);
    if (!isPathAllowed(page.finalUrl, robots)) {
      throw new EnrichmentError("BLOCKED_URL", "The redirected website's robots policy does not permit fetching.", 400);
    }
  }

  const metadata = extractMetadata(page.html, page.finalUrl);
  const sitemapAvailable = await fetchSitemap(finalOrigin, robots, fetcher);

  return {
    website,
    finalUrl: page.finalUrl,
    httpStatus: page.httpStatus,
    html: page.html,
    metadata,
    robots,
    sitemapAvailable,
  };
}

module.exports = {
  USER_AGENT,
  PAGE_OPTIONS,
  parseRobots,
  isPathAllowed,
  fetchRobots,
  fetchSitemap,
  fetchPage,
  fetchContactPage,
  collectWebsiteIntelligence,
};
