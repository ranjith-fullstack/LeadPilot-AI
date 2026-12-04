/**
 * MX lookup service
 * ----------------
 * Turns a raw DNS answer into the three outcomes the verification engine must
 * distinguish:
 *
 *   - MX records present        (DOMAIN_HAS_MX is a technical signal only)
 *   - no MX records             (NO_MX_RECORDS; domain is not configured to
 *                                receive mail through MX)
 *   - temporary DNS failure     (DNS_TEMPORARY_FAILURE; inconclusive, retryable)
 *
 * The network call itself lives in providers/dns.provider.js so tests can
 * inject a deterministic resolver. No SMTP probing is performed and mailbox
 * existence is never inferred.
 */
const { resolveMx } = require("../providers/dns.provider");

const MX_RESULT = {
  PRESENT: "PRESENT",
  NONE: "NONE",
  TEMPORARY_FAILURE: "TEMPORARY_FAILURE",
};

function classifyMxResult(result) {
  if (!result) return MX_RESULT.TEMPORARY_FAILURE;
  if (result.hasMxRecords) return MX_RESULT.PRESENT;
  if (result.temporaryFailure) return MX_RESULT.TEMPORARY_FAILURE;
  return MX_RESULT.NONE;
}

async function lookupMx(domain, options = {}) {
  const result = await resolveMx(domain, options);
  return {
    ...result,
    outcome: classifyMxResult(result),
    firstHost: result.records?.[0]?.exchange || null,
  };
}

function isRetryableMxOutcome(result) {
  return (
    !result ||
    result.temporaryFailure === true ||
    result.outcome === MX_RESULT.TEMPORARY_FAILURE
  );
}

module.exports = {
  MX_RESULT,
  classifyMxResult,
  lookupMx,
  isRetryableMxOutcome,
};
