const cheerio = require("cheerio");

const SOCIAL_HOSTS = [
  { key: "linkedin", pattern: /(^|\.)linkedin\.com$/i },
  { key: "facebook", pattern: /(^|\.)facebook\.com$/i },
  { key: "twitter", pattern: /(^|\.)(twitter\.com|x\.com)$/i },
  { key: "instagram", pattern: /(^|\.)instagram\.com$/i },
  { key: "youtube", pattern: /(^|\.)youtube\.com$/i },
  { key: "tiktok", pattern: /(^|\.)tiktok\.com$/i },
];

const CONTACT_PATTERNS = [
  { kind: "contact", pattern: /(\/contact|\/contact-us|\/contactus|\/kontakt|\/contatti|\/contacto|\/get-in-touch)/i },
  { kind: "about", pattern: /(\/about|\/about-us|\/aboutus|\/company|\/impressum|\/team|\/our-story)/i },
];

const GENERIC_TYPES = new Set(["organization", "localbusiness", "corporation", "website", "webpage", "store", "restaurant", "professionalservice"]);

function clean(value) {
  if (value === undefined || value === null) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text || null;
}

function absoluteUrl(value, baseUrl) {
  if (!value) return null;
  try {
    const url = new URL(String(value), baseUrl);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (url.username || url.password) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function meta($, key) {
  const byName = $(`meta[name="${key}"]`).first().attr("content");
  if (byName) return clean(byName);
  return clean($(`meta[property="${key}"]`).first().attr("content"));
}

function collectJsonLd($) {
  const nodes = [];
  $('script[type="application/ld+json"]').each((_, element) => {
    try {
      const parsed = JSON.parse($(element).contents().text());
      const walk = (node) => {
        if (Array.isArray(node)) {
          node.forEach(walk);
          return;
        }
        if (!node || typeof node !== "object") return;
        nodes.push(node);
        if (node["@graph"]) walk(node["@graph"]);
      };
      walk(parsed);
    } catch {
      // Invalid JSON-LD is ignored; other metadata is still usable.
    }
  });
  return nodes;
}

function typesOf(node) {
  const type = node["@type"];
  return (Array.isArray(type) ? type : [type]).filter(Boolean).map((value) => String(value).toLowerCase());
}

function primaryJsonLd(nodes) {
  return (
    nodes.find((node) => {
      const types = typesOf(node);
      return types.some((type) => ["organization", "localbusiness", "corporation", "store", "restaurant", "professionalservice"].includes(type));
    }) ||
    nodes.find((node) => typesOf(node).length > 0) ||
    null
  );
}

function formatAddress(address) {
  if (!address) return null;
  if (typeof address === "string") return clean(address);
  if (typeof address !== "object") return null;
  const parts = [
    address.streetAddress,
    address.addressLocality,
    address.addressRegion,
    address.postalCode,
    address.addressCountry,
  ]
    .map(clean)
    .filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

function extractEmailsFromLinks($, baseUrl) {
  const emails = [];
  const seen = new Set();
  $('a[href^="mailto:"]').each((_, element) => {
    const href = $(element).attr("href") || "";
    const email = decodeURIComponent(href.replace(/^mailto:/i, "").split("?")[0]).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) return;
    seen.add(email);
    emails.push({ value: email, sourceUrl: baseUrl });
  });
  return emails;
}

function extractPhonesFromLinks($, baseUrl) {
  const phones = [];
  const seen = new Set();
  $('a[href^="tel:"]').each((_, element) => {
    const href = $(element).attr("href") || "";
    const raw = href.replace(/^tel:/i, "").trim();
    const value = raw.replace(/[^\d+]/g, "");
    if (value.replace(/\D/g, "").length < 7 || seen.has(value)) return;
    seen.add(value);
    phones.push({ value, sourceUrl: baseUrl });
  });
  return phones;
}

function socialKey(url) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    const match = SOCIAL_HOSTS.find((social) => social.pattern.test(hostname));
    return match ? match.key : null;
  } catch {
    return null;
  }
}

function collectSocialUrls($, baseUrl, jsonLd) {
  const urls = [];
  const seen = new Set();
  const add = (value) => {
    const url = absoluteUrl(value, baseUrl);
    if (!url || !socialKey(url) || seen.has(url)) return;
    seen.add(url);
    urls.push(url);
  };
  $("a[href]").each((_, element) => add($(element).attr("href")));
  if (Array.isArray(jsonLd?.sameAs)) jsonLd.sameAs.forEach(add);
  return urls.slice(0, 10);
}

function collectContactCandidates($, baseUrl) {
  const base = new URL(baseUrl);
  const results = [];
  const seen = new Set();

  $("a[href]").each((_, element) => {
    const href = $(element).attr("href");
    if (!href || /^(mailto:|tel:|javascript:)/i.test(href)) return;
    const url = absoluteUrl(href, baseUrl);
    if (!url) return;
    const parsed = new URL(url);
    if (parsed.hostname !== base.hostname) return;
    if (seen.has(url)) return;

    const label = clean($(element).text()) || "";
    const haystack = `${parsed.pathname} ${label}`;
    const match = CONTACT_PATTERNS.find((entry) => entry.pattern.test(haystack));
    if (!match) return;

    seen.add(url);
    results.push({ url, label: label || parsed.pathname, kind: match.kind });
  });

  const rank = { contact: 0, about: 1 };
  return results.sort((left, right) => rank[left.kind] - rank[right.kind]).slice(0, 3);
}

/**
 * Parses HTML with cheerio (no scripts executed) and returns only explicitly
 * published metadata and contact details.
 */
function extractMetadata(html, baseUrl) {
  const $ = cheerio.load(html || "");
  const jsonLdNodes = collectJsonLd($);
  const jsonLd = primaryJsonLd(jsonLdNodes);

  const rawTitle = clean($("title").first().text());
  const ogTitle = meta($, "og:title");
  const title = rawTitle || ogTitle || clean(jsonLd?.name);

  const description = meta($, "description") || meta($, "og:description") || clean(jsonLd?.description);
  const canonicalUrl = absoluteUrl($('link[rel="canonical"]').first().attr("href"), baseUrl);
  const ogUrl = absoluteUrl(meta($, "og:url"), baseUrl);
  const language = clean($("html").attr("lang")) || meta($, "language");
  const industry = meta($, "industry") || meta($, "business:industry") || clean(
    Array.isArray(jsonLd?.industry) ? jsonLd.industry[0] : jsonLd?.industry,
  );
  const explicitCategory = meta($, "business:category") || meta($, "category") || meta($, "businessCategory");
  const jsonLdTypes = jsonLd ? typesOf(jsonLd).filter((type) => !GENERIC_TYPES.has(type)) : [];
  const businessCategory = explicitCategory || (jsonLdTypes.length ? jsonLdTypes[0] : null);

  const emails = extractEmailsFromLinks($, baseUrl);
  const phones = extractPhonesFromLinks($, baseUrl);
  const jsonLdEmail = clean(jsonLd?.email);
  if (jsonLdEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(jsonLdEmail)) {
    emails.push({ value: jsonLdEmail.toLowerCase(), sourceUrl: baseUrl });
  }
  const jsonLdPhone = clean(jsonLd?.telephone);
  if (jsonLdPhone) phones.push({ value: jsonLdPhone.replace(/[^\d+]/g, ""), sourceUrl: baseUrl });

  const address = formatAddress(jsonLd?.address) || clean($("address").first().text());
  const socialUrls = collectSocialUrls($, baseUrl, jsonLd);
  const contactCandidates = collectContactCandidates($, baseUrl);

  return {
    title,
    ogTitle,
    description,
    ogDescription: meta($, "og:description"),
    canonicalUrl,
    ogUrl,
    language,
    industry: clean(industry),
    businessCategory: clean(businessCategory),
    jsonLdType: jsonLd ? typesOf(jsonLd)[0] || null : null,
    jsonLdUrl: absoluteUrl(jsonLd?.url, baseUrl),
    address,
    publicEmail: emails[0]?.value || null,
    publicPhone: phones[0]?.value || null,
    socialUrls,
    contactCandidates,
    emails,
    phones,
  };
}

module.exports = {
  extractMetadata,
  clean,
  absoluteUrl,
  socialKey,
};
