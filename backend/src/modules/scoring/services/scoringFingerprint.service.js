/**
 * Input fingerprint for a score.
 *
 * A score becomes stale when any scoring-relevant input changes: lead fields,
 * the latest website snapshot, the latest email verification, the organization
 * market context, or the scoring configuration version/weights. The fingerprint
 * is a SHA-256 of a stable, explicit projection; it never contains more data
 * than the fields listed here.
 */
const crypto = require("crypto");
const { normalizeWeights } = require("../scoring.constants");

const LEAD_FIELDS = [
  "firstName",
  "lastName",
  "fullName",
  "companyName",
  "jobTitle",
  "email",
  "phone",
  "website",
  "domain",
  "industry",
  "companySize",
  "country",
  "state",
  "city",
  "linkedinUrl",
  "companyDescription",
  "businessCategory",
  "websiteTitle",
  "metaDescription",
  "contactPageUrl",
  "socialUrls",
  "status",
];

function projection({ lead, organization, verification, snapshot, config }) {
  const leadProjection = {};
  for (const field of LEAD_FIELDS) {
    const value = lead ? lead[field] : null;
    leadProjection[field] = value instanceof Date ? value.toISOString() : value ?? null;
  }

  return {
    lead: leadProjection,
    organization: {
      industry: (organization && organization.industry) || null,
      country: (organization && organization.country) || null,
    },
    verification: verification
      ? {
          status: verification.status,
          checkedAt: verification.checkedAt
            ? new Date(verification.checkedAt).toISOString()
            : null,
          hasMxRecords: Boolean(verification.hasMxRecords),
          isDisposable: Boolean(verification.isDisposable),
          isRoleBased: Boolean(verification.isRoleBased),
        }
      : null,
    snapshot: snapshot
      ? {
          checkedAt: snapshot.checkedAt ? new Date(snapshot.checkedAt).toISOString() : null,
          websiteAvailable: snapshot.websiteAvailable ?? null,
          httpStatus: snapshot.httpStatus ?? null,
          pageTitle: snapshot.pageTitle || null,
          metaDescription: snapshot.metaDescription || null,
          contactPageUrl: snapshot.contactPageUrl || null,
        }
      : null,
    config: {
      version: config ? config.version : 1,
      weights: normalizeWeights(config ? config.weights : {}),
    },
  };
}

function buildFingerprint(input) {
  return crypto
    .createHash("sha256")
    .update(JSON.stringify(projection(input)))
    .digest("hex");
}

module.exports = { buildFingerprint, projection };
