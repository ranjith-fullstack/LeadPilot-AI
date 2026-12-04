/**
 * Role-based address detection.
 *
 * Role-based addresses (info@, sales@, ...) are not invalid. They are usually
 * shared team inboxes rather than a named person, so they are reported as a
 * distinct flag and, when no stronger finding exists, as the ROLE_BASED status.
 *
 * The pattern list is configurable through VERIFICATION_ROLE_PREFIXES as a
 * comma-separated list. The defaults below cover the patterns commonly used in
 * B2B lead data.
 */
const DEFAULT_ROLE_PATTERNS = [
  "info",
  "sales",
  "support",
  "admin",
  "contact",
  "hello",
  "office",
  "billing",
  "careers",
  "press",
  "marketing",
  "accounts",
  "finance",
  "help",
  "hr",
  "jobs",
  "legal",
  "enquiries",
  "inquiries",
  "noreply",
  "no-reply",
  "postmaster",
  "recruitment",
  "team",
  "webmaster",
];

let overridePatterns = null;

function normalizePattern(value) {
  return String(value || "").trim().toLowerCase();
}

function getRolePatterns() {
  if (overridePatterns) return overridePatterns;
  const configured = process.env.VERIFICATION_ROLE_PREFIXES;
  if (configured && configured.trim()) {
    const list = configured
      .split(",")
      .map(normalizePattern)
      .filter(Boolean);
    if (list.length > 0) return list;
  }
  return DEFAULT_ROLE_PATTERNS;
}

function setRolePatternsForTests(patterns) {
  overridePatterns = Array.isArray(patterns) ? patterns.map(normalizePattern).filter(Boolean) : null;
}

function detectRoleAddress(localPart) {
  if (!localPart) return { isRoleBased: false, matchedPattern: null };

  const normalized = normalizePattern(localPart);
  // Remove a plus tag: sales+uk@example.com is still a sales inbox.
  const base = normalized.split("+")[0];

  for (const pattern of getRolePatterns()) {
    if (base === pattern) return { isRoleBased: true, matchedPattern: pattern };
    if (
      base.startsWith(`${pattern}.`) ||
      base.startsWith(`${pattern}-`) ||
      base.startsWith(`${pattern}_`)
    ) {
      return { isRoleBased: true, matchedPattern: pattern };
    }
  }

  return { isRoleBased: false, matchedPattern: null };
}

module.exports = {
  detectRoleAddress,
  getRolePatterns,
  setRolePatternsForTests,
  DEFAULT_ROLE_PATTERNS,
};
