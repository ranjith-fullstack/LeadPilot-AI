/**
 * Disposable domain provider
 * --------------------------
 * Data source: disposable-email-domains/disposable-email-domains
 *   https://github.com/disposable-email-domains/disposable-email-domains
 * License: CC0-1.0 (public domain dedication)
 *
 * A snapshot is bundled at ./data/disposable-domains.txt so runtime never
 * depends on an external download. The metadata file records the source,
 * license, version, update date, domain count and SHA-256 of the snapshot.
 *
 * Refresh procedure (operator-controlled, never automatic at runtime):
 *   node scripts/updateDisposableDomains.js
 * or set DISPOSABLE_DOMAIN_LIST_PATH to a reviewed file.
 *
 * Download failure is explicit and never overwrites the existing list.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DEFAULT_LIST_PATH = path.join(__dirname, "..", "data", "disposable-domains.txt");
const DEFAULT_META_PATH = path.join(__dirname, "..", "data", "disposable-domains.meta.json");

let cachedDomains = null;
let cachedMetadata = null;
let overrideDomains = null;

function listPath() {
  return process.env.DISPOSABLE_DOMAIN_LIST_PATH || DEFAULT_LIST_PATH;
}

function metaPath() {
  return process.env.DISPOSABLE_DOMAIN_META_PATH || DEFAULT_META_PATH;
}

function readMetadata() {
  if (cachedMetadata) return cachedMetadata;
  try {
    const raw = fs.readFileSync(metaPath(), "utf8");
    cachedMetadata = JSON.parse(raw);
  } catch {
    cachedMetadata = {
      source: "disposable-email-domains/disposable-email-domains",
      sourceUrl: "https://github.com/disposable-email-domains/disposable-email-domains",
      license: "CC0-1.0",
      version: "unknown",
      updatedAt: null,
      domainCount: null,
      sha256: null,
    };
  }
  return cachedMetadata;
}

function loadDomains() {
  if (overrideDomains) return overrideDomains;
  if (cachedDomains) return cachedDomains;

  const domains = new Set();
  try {
    const raw = fs.readFileSync(listPath(), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const value = line.trim().toLowerCase();
      if (!value || value.startsWith("#")) continue;
      domains.add(value);
    }
  } catch (error) {
    // A missing local list must not crash verification. Every address simply
    // reports isDisposable=false; the metadata response explains that the list
    // is unavailable.
    // eslint-disable-next-line no-console
    console.warn(`[verification] Disposable domain list unavailable: ${error.message}`);
  }

  cachedDomains = domains;
  return cachedDomains;
}

function clearCache() {
  cachedDomains = null;
  cachedMetadata = null;
}

function setDisposableDomainsForTests(domains) {
  overrideDomains = domains ? new Set(Array.from(domains).map((d) => String(d).toLowerCase())) : null;
  if (!overrideDomains) clearCache();
}

function isDisposableDomain(domain) {
  if (!domain) return false;
  const domains = loadDomains();
  if (domains.size === 0) return false;

  const normalized = String(domain).toLowerCase().replace(/\.$/, "");
  const labels = normalized.split(".");
  // Check the domain and each parent so mail.example.mailinator.com matches
  // mailinator.com. We never check a single-label suffix such as "com".
  for (let i = 0; i < labels.length - 1; i += 1) {
    const candidate = labels.slice(i).join(".");
    if (domains.has(candidate)) return true;
  }
  return false;
}

function getDisposableListMetadata() {
  const meta = readMetadata();
  const domains = loadDomains();
  return {
    source: meta.source,
    sourceUrl: meta.sourceUrl,
    license: meta.license,
    licenseUrl: meta.licenseUrl || null,
    version: meta.version,
    updatedAt: meta.updatedAt,
    domainCount: meta.domainCount ?? domains.size,
    loadedDomainCount: domains.size,
    sha256: meta.sha256,
    available: domains.size > 0,
  };
}

/**
 * Controlled refresh. Used by the operator script, not by the API at runtime.
 * Returns metadata for the newly written file.
 */
async function downloadDisposableDomains({
  url =
    process.env.DISPOSABLE_DOMAIN_LIST_URL ||
    "https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf",
  destination = listPath(),
  metadataDestination = metaPath(),
  timeoutMs = 20000,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new Error("No fetch implementation available for disposable list refresh.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(url, { signal: controller.signal });
  } catch (error) {
    throw new Error(`Disposable domain download failed: ${error.message}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    throw new Error(`Disposable domain download failed with HTTP ${response.status}.`);
  }

  const text = await response.text();
  const domains = Array.from(
    new Set(
      text
        .split(/\r?\n/)
        .map((line) => line.trim().toLowerCase())
        .filter((line) => line && !line.startsWith("#") && /^[a-z0-9.-]+$/.test(line)),
    ),
  ).sort();

  if (domains.length < 100) {
    throw new Error("Disposable domain download looked invalid; existing list was not replaced.");
  }

  const body = `${domains.join("\n")}\n`;
  const hash = crypto.createHash("sha256").update(body).digest("hex");
  const now = new Date();
  const metadata = {
    source: "disposable-email-domains/disposable-email-domains",
    sourceUrl: "https://github.com/disposable-email-domains/disposable-email-domains",
    downloadUrl: url,
    license: "CC0-1.0",
    licenseUrl: "https://github.com/disposable-email-domains/disposable-email-domains/blob/main/LICENSE.txt",
    version: now.toISOString().slice(0, 10),
    updatedAt: now.toISOString(),
    domainCount: domains.length,
    sha256: hash,
    notes:
      "Bundled snapshot. Runtime reads the local file only; downloads are never required. Refresh with backend/scripts/updateDisposableDomains.js.",
  };

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, body, "utf8");
  fs.writeFileSync(metadataDestination, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");
  clearCache();

  return metadata;
}

module.exports = {
  isDisposableDomain,
  loadDomains,
  getDisposableListMetadata,
  downloadDisposableDomains,
  setDisposableDomainsForTests,
  clearCache,
  DEFAULT_LIST_PATH,
  DEFAULT_META_PATH,
};
