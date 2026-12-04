const net = require("net");
const { URL } = require("url");
const {
  isPrivateIp,
  resolvePublicAddresses,
} = require("../../discovery/lib/safeFetch");

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

class EnrichmentError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = "EnrichmentError";
    this.code = code;
    this.status = status;
  }
}

/**
 * Normalizes a user/lead supplied website or domain. No domain is guessed from
 * a company name; callers receive null when there is nothing safe to fetch.
 */
function normalizeWebsiteInput(input) {
  if (input === undefined || input === null) return null;
  const raw = String(input).trim();
  if (!raw) return null;

  let url;
  try {
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    throw new EnrichmentError("INVALID_URL", "The website URL is not valid.", 400);
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new EnrichmentError("INVALID_URL", "Only http and https websites can be enriched.", 400);
  }
  if (url.username || url.password) {
    throw new EnrichmentError("INVALID_URL", "Website URLs with embedded credentials are not supported.", 400);
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  const isLoopbackName = hostname === "localhost" || hostname.endsWith(".localhost");
  if (!hostname || isLoopbackName || (net.isIP(hostname) && isPrivateIp(hostname))) {
    throw new EnrichmentError("BLOCKED_URL", "This website address is not permitted.", 400);
  }

  url.hash = "";
  return url.toString();
}

function classifyFetchError(error) {
  const code = error?.code;
  const message = String(error?.message || "");

  if (code === "BLOCKED_ADDRESS" || code === "BLOCKED_BY_ROBOTS") return "BLOCKED_URL";
  if (code === "DNS_LOOKUP_FAILED" || code === "ENOTFOUND" || code === "EAI_AGAIN") return "DNS_FAILURE";
  if (code === "TIMEOUT" || code === "ETIMEDOUT" || /timed out/i.test(message)) return "TIMEOUT";
  if (code === "INVALID_URL" || code === "INVALID_PROTOCOL") return "INVALID_URL";
  if (code === "UNSUPPORTED_CONTENT_TYPE") return "UNSUPPORTED_CONTENT";
  if (code === "BODY_TOO_LARGE") return "RESPONSE_TOO_LARGE";
  if (code === "TOO_MANY_REDIRECTS") return "REDIRECT_LIMIT";
  if (
    code === "DEPTH_ZERO_SELF_SIGNED_CERT" ||
    code === "SELF_SIGNED_CERT_IN_CHAIN" ||
    code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" ||
    code === "CERT_HAS_EXPIRED" ||
    code === "ERR_TLS_CERT_ALTNAME_INVALID" ||
    code === "ERR_SSL_WRONG_VERSION_NUMBER" ||
    /certificate|tls|ssl/i.test(message)
  ) {
    return "TLS_ERROR";
  }
  if (code === "UPSTREAM_STATUS" || code === "ECONNREFUSED" || code === "EHOSTUNREACH" || code === "ECONNRESET") {
    return "WEBSITE_UNAVAILABLE";
  }
  return "FETCH_FAILED";
}

function errorForCode(code, message) {
  return new EnrichmentError(code, message || "Website enrichment failed.", 502);
}

async function assertPublicAddress(hostname) {
  return resolvePublicAddresses(hostname);
}

module.exports = {
  EnrichmentError,
  normalizeWebsiteInput,
  classifyFetchError,
  errorForCode,
  assertPublicAddress,
  isPrivateIp,
  resolvePublicAddresses,
};
