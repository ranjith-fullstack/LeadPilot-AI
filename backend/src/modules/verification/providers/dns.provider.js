/**
 * DNS MX provider
 * ---------------
 * Only MX lookups are performed. An MX record proves that a domain advertises
 * mail exchangers; it does not prove that a specific mailbox exists. We do not
 * perform SMTP probing and we never claim mailbox existence.
 *
 * Temporary DNS errors are retried a bounded number of times. Every lookup is
 * wrapped in a timeout so a slow resolver cannot stall a job. A resolver can be
 * injected in tests, which keeps unit tests deterministic and offline.
 */
const dns = require("dns").promises;

const TEMPORARY_DNS_CODES = new Set([
  "ETIMEOUT",
  "ETIMEDOUT",
  "ESERVFAIL",
  "EREFUSED",
  "ECONNREFUSED",
  "ECONNRESET",
  "EAI_AGAIN",
  "EPIPE",
]);

const NO_MX_CODES = new Set(["ENOTFOUND", "ENODATA", "NXDOMAIN"]);

const DEFAULT_TIMEOUT_MS = 3000;
const DEFAULT_RETRIES = 1;
const RETRY_DELAY_MS = 120;

let resolverOverride = null;

function setDnsResolverForTests(resolver) {
  resolverOverride = resolver || null;
}

function getResolver() {
  return resolverOverride || dns;
}

function errorCodeOf(error) {
  if (!error) return "UNKNOWN";
  return error.code || error.errno || error.name || "UNKNOWN";
}

function sleep(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (typeof timer.unref === "function") timer.unref();
  });
}

function withTimeout(promise, timeoutMs) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`DNS lookup timed out after ${timeoutMs}ms`);
      error.code = "ETIMEOUT";
      reject(error);
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function normalizeRecords(records) {
  if (!Array.isArray(records)) return [];
  return records
    .map((record) => ({
      exchange: String(record.exchange || record.Exchange || "").trim().replace(/\.$/, ""),
      priority: Number(record.priority ?? record.Priority ?? 0),
    }))
    .filter((record) => record.exchange.length > 0)
    .sort((a, b) => a.priority - b.priority);
}

/**
 * @returns {Promise<{
 *   hasMxRecords: boolean,
 *   records: Array<{exchange: string, priority: number}>,
 *   temporaryFailure: boolean,
 *   errorCode: string|null,
 *   errorMessage: string|null,
 *   attempts: number
 * }>}
 */
async function resolveMx(domain, { timeoutMs = DEFAULT_TIMEOUT_MS, retries = DEFAULT_RETRIES } = {}) {
  if (!domain) {
    return {
      hasMxRecords: false,
      records: [],
      temporaryFailure: false,
      errorCode: "INVALID_DOMAIN",
      errorMessage: "Domain is empty.",
      attempts: 0,
    };
  }

  const resolver = getResolver();
  const maxAttempts = Math.max(1, Number(retries) + 1);
  let lastCode = "UNKNOWN";
  let lastMessage = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const records = await withTimeout(resolver.resolveMx(domain), timeoutMs);
      const normalized = normalizeRecords(records);
      return {
        hasMxRecords: normalized.length > 0,
        records: normalized,
        temporaryFailure: false,
        errorCode: normalized.length > 0 ? null : "NO_MX_RECORDS",
        errorMessage: normalized.length > 0 ? null : "No MX records returned.",
        attempts: attempt,
      };
    } catch (error) {
      lastCode = errorCodeOf(error);
      lastMessage = error?.message || "DNS lookup failed.";

      if (NO_MX_CODES.has(lastCode)) {
        return {
          hasMxRecords: false,
          records: [],
          temporaryFailure: false,
          errorCode: lastCode,
          errorMessage: lastMessage,
          attempts: attempt,
        };
      }

      const temporary = TEMPORARY_DNS_CODES.has(lastCode);
      if (!temporary || attempt === maxAttempts) {
        return {
          hasMxRecords: false,
          records: [],
          temporaryFailure: temporary,
          errorCode: lastCode,
          errorMessage: lastMessage,
          attempts: attempt,
        };
      }

      await sleep(RETRY_DELAY_MS * attempt);
    }
  }

  return {
    hasMxRecords: false,
    records: [],
    temporaryFailure: true,
    errorCode: lastCode,
    errorMessage: lastMessage,
    attempts: maxAttempts,
  };
}

module.exports = {
  resolveMx,
  setDnsResolverForTests,
  TEMPORARY_DNS_CODES,
  NO_MX_CODES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_RETRIES,
};
