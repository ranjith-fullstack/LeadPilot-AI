const dns = require("dns").promises;
const net = require("net");
const http = require("http");
const https = require("https");

const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 8000;
const DEFAULT_MAX_BYTES = 512 * 1024;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

function ipv4ToParts(ip) {
  return ip.split(".").map((part) => Number.parseInt(part, 10));
}

/**
 * Conservative check for addresses that must never be reached by the
 * website discovery provider (loopback, private, link-local, CGNAT,
 * documentation, multicast and reserved ranges).
 */
function isPrivateIp(ip) {
  if (!ip) return true;
  const value = String(ip).trim().toLowerCase().replace(/^\[|\]$/g, "");

  if (net.isIPv4(value)) {
    const [a, b, c] = ipv4ToParts(value);
    if (a === 0) return true; // "this network" / unspecified
    if (a === 10) return true; // private
    if (a === 127) return true; // loopback
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a === 169 && b === 254) return true; // link-local / metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // private
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
    if (a === 192 && b === 168) return true; // private
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
    if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
    if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
    if (a >= 224) return true; // multicast + reserved + broadcast
    return false;
  }

  if (net.isIPv6(value)) {
    // Any "::"-prefixed form is unspecified, loopback, IPv4-compatible or
    // IPv4-mapped; blocking the whole family avoids hex-mapped bypasses.
    if (value.startsWith("::")) return true;
    if (/^fe[89ab][0-9a-f]:/.test(value)) return true; // fe80::/10 link-local
    if (/^fe[c-f][0-9a-f]:/.test(value)) return true; // fec0::/10 site-local
    if (/^f[cd][0-9a-f]{2}:/.test(value)) return true; // fc00::/7 unique local
    if (/^ff[0-9a-f]{2}:/.test(value)) return true; // multicast
    if (/^2001:0:/.test(value)) return true; // Teredo
    if (/^2001:db8:/.test(value)) return true; // documentation
    if (/^64:ff9b::/.test(value)) return true; // NAT64 well-known prefix
    // 6to4 embeds an IPv4 address in the next two hextets.
    if (/^2002:/.test(value)) {
      const groups = value.split(":");
      const hi = Number.parseInt(groups[1] || "0", 16);
      const lo = Number.parseInt(groups[2] || "0", 16);
      const embedded = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
      return isPrivateIp(embedded);
    }
    return false;
  }

  // Unknown host formats are treated as unsafe.
  return true;
}

/**
 * Rejects a DNS result set when any address is private. Split-horizon DNS can
 * return a public and a private record together, so every record is checked.
 */
function assertPublicAddresses(records) {
  if (!records || records.length === 0) {
    throw Object.assign(new Error("Destination host could not be resolved"), { code: "DNS_LOOKUP_FAILED" });
  }
  if (records.some((record) => isPrivateIp(record.address))) {
    throw Object.assign(new Error("Destination address is not permitted"), { code: "BLOCKED_ADDRESS" });
  }
  return records;
}

async function resolvePublicAddresses(hostname) {
  if (!hostname) throw Object.assign(new Error("URL hostname is required"), { code: "INVALID_URL" });

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw Object.assign(new Error("Destination address is not permitted"), { code: "BLOCKED_ADDRESS" });
    }
    return [{ address: hostname, family: net.isIPv6(hostname) ? 6 : 4 }];
  }

  let records;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw Object.assign(new Error("Destination host could not be resolved"), { code: "DNS_LOOKUP_FAILED" });
  }
  if (!records || records.length === 0) {
    throw Object.assign(new Error("Destination host could not be resolved"), { code: "DNS_LOOKUP_FAILED" });
  }
  // Reject when *any* resolved address is unsafe to avoid split-horizon tricks.
  return assertPublicAddresses(records);
}

function parseUrl(raw) {
  let url;
  try {
    const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw);
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    throw Object.assign(new Error("Invalid URL"), { code: "INVALID_URL" });
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw Object.assign(new Error("Only http and https URLs are supported"), { code: "INVALID_PROTOCOL" });
  }
  if (url.username || url.password) {
    throw Object.assign(new Error("URLs with embedded credentials are not supported"), { code: "INVALID_URL" });
  }
  if (!url.hostname) {
    throw Object.assign(new Error("URL hostname is required"), { code: "INVALID_URL" });
  }
  return url;
}

function requestOnce({ url, address, family, timeoutMs, maxBytes, userAgent, contentTypes, accept }) {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const request = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: {
          Host: url.host,
          Accept: accept || "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
          "User-Agent": userAgent,
          "Accept-Encoding": "identity",
        },
        // Pin the already validated address so DNS rebinding cannot retarget us.
        lookup: (hostname, options, callback) => {
          if (options && options.all) return callback(null, [{ address, family }]);
          return callback(null, address, family);
        },
        timeout: timeoutMs,
      },
      (response) => {
        const status = response.statusCode || 0;
        if (status >= 300 && status < 400) {
          response.resume();
          return finish(resolve, { status, headers: response.headers, body: null });
        }
        if (status < 200 || status >= 300) {
          response.resume();
          return finish(reject, Object.assign(new Error(`Upstream responded with status ${status}`), { code: "UPSTREAM_STATUS", status }));
        }

        const contentType = String(response.headers["content-type"] || "").toLowerCase();
        const acceptedTypes = contentTypes || ["text/html", "application/xhtml+xml"];
        if (!acceptedTypes.some((type) => contentType.includes(type))) {
          response.resume();
          return finish(reject, Object.assign(new Error("Unsupported content type"), { code: "UNSUPPORTED_CONTENT_TYPE" }));
        }

        const declaredLength = Number.parseInt(response.headers["content-length"] || "0", 10);
        if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
          response.destroy();
          return finish(reject, Object.assign(new Error("Response body is too large"), { code: "BODY_TOO_LARGE" }));
        }

        const chunks = [];
        let bytes = 0;
        response.on("data", (chunk) => {
          bytes += chunk.length;
          if (bytes > maxBytes) {
            response.destroy();
            return finish(reject, Object.assign(new Error("Response body is too large"), { code: "BODY_TOO_LARGE" }));
          }
          chunks.push(chunk);
        });
        response.on("end", () => {
          finish(resolve, { status, headers: response.headers, body: Buffer.concat(chunks).toString("utf8") });
        });
        response.on("error", (error) => finish(reject, error));
      },
    );

    request.on("timeout", () => {
      request.destroy(Object.assign(new Error("Request timed out"), { code: "TIMEOUT" }));
    });
    request.on("error", (error) => finish(reject, error));
    request.end();
  });
}

let addressResolver = resolvePublicAddresses;

/**
 * Fetch an HTML page with SSRF protections:
 * - only http/https URLs without embedded credentials
 * - DNS resolved once and every address checked; the validated address is pinned
 * - redirects followed manually, each hop re-validated
 * - response timeout, byte cap and content-type check
 *
 * @returns {Promise<{ html: string, finalUrl: string, status: number }>}
 */
async function fetchSafe(rawUrl, options = {}) {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const userAgent = options.userAgent || "LeadPilotAI-Discovery/1.0 (+user-provided website)";
  const contentTypes = options.contentTypes || ["text/html", "application/xhtml+xml"];
  const accept = options.accept || "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1";

  let currentUrl = parseUrl(rawUrl);
  let redirects = 0;

  for (;;) {
    const addresses = await addressResolver(currentUrl.hostname);
    const chosen = addresses[0];
    const response = await requestOnce({
      url: currentUrl,
      address: chosen.address,
      family: chosen.family,
      timeoutMs,
      maxBytes,
      userAgent,
      contentTypes,
      accept,
    });

    if (response.status >= 300 && response.status < 400 && response.headers.location) {
      if (redirects >= maxRedirects) {
        throw Object.assign(new Error("Too many redirects"), { code: "TOO_MANY_REDIRECTS" });
      }
      redirects += 1;
      currentUrl = parseUrl(new URL(response.headers.location, currentUrl).toString());
      continue;
    }

    if (!response.body) {
      throw Object.assign(new Error("Upstream returned an empty body"), { code: "EMPTY_RESPONSE" });
    }

    return { body: response.body, finalUrl: currentUrl.toString(), status: response.status };
  }
}

async function fetchHtml(rawUrl, options = {}) {
  const response = await fetchSafe(rawUrl, options);
  return { html: response.body, finalUrl: response.finalUrl, status: response.status };
}

async function fetchJson(rawUrl, options = {}) {
  const response = await fetchSafe(rawUrl, {
    ...options,
    contentTypes: ["application/json", "text/json"],
    accept: "application/json",
  });
  return { data: JSON.parse(response.body), finalUrl: response.finalUrl, status: response.status };
}

module.exports = {
  fetchHtml,
  fetchJson,
  fetchSafe,
  assertPublicAddresses,
  isPrivateIp,
  resolvePublicAddresses,
  setAddressResolverForTests: (resolver) => {
    addressResolver = resolver || resolvePublicAddresses;
  },
  MAX_TIMEOUT_MS: 15000,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_BYTES,
};
