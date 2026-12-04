/**
 * Email normalization
 * -------------------
 * We trim surrounding whitespace and lowercase the whole address for
 * comparison and display. Lowercasing the local part is a deliberate
 * verification convenience: RFC 5321 allows a case-sensitive local part, but
 * virtually every provider treats it case-insensitively. The original value is
 * always stored alongside the normalized value so a reviewer can see exactly
 * what was checked.
 *
 * Internal whitespace is NOT removed. An address containing a space must fail
 * syntax validation instead of being silently repaired into something valid.
 */
function normalizeEmail(input) {
  if (typeof input !== "string") {
    return { original: "", normalized: "" };
  }
  const original = input;
  return {
    original,
    normalized: input.trim().toLowerCase(),
  };
}

function extractDomain(normalizedEmail) {
  if (typeof normalizedEmail !== "string") return "";
  const at = normalizedEmail.lastIndexOf("@");
  if (at === -1) return "";
  return normalizedEmail.slice(at + 1).trim();
}

function extractLocalPart(normalizedEmail) {
  if (typeof normalizedEmail !== "string") return "";
  const at = normalizedEmail.lastIndexOf("@");
  if (at === -1) return normalizedEmail;
  return normalizedEmail.slice(0, at);
}

module.exports = { normalizeEmail, extractDomain, extractLocalPart };
