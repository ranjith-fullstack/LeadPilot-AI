/**
 * Syntax validation only.
 *
 * This function never claims a mailbox exists. It checks that the address is
 * shaped like an email address: one @, a bounded local part, and a dotted
 * domain label sequence. Domain rules are re-checked by domainValidation so the
 * two results can be reported independently.
 */
const MAX_EMAIL_LENGTH = 254;
const MAX_LOCAL_LENGTH = 64;

// Intentionally conservative. Quoted local parts and IP-literal domains are
// rejected: they are rare in business lead data and are a common source of
// parser disagreement between systems.
const LOCAL_ATOM = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;

function validateSyntax(email) {
  if (typeof email !== "string" || email.trim() === "") {
    return { syntaxValid: false, reason: "Email is empty." };
  }

  if (email.length > MAX_EMAIL_LENGTH) {
    return { syntaxValid: false, reason: `Email exceeds ${MAX_EMAIL_LENGTH} characters.` };
  }

  const parts = email.split("@");
  if (parts.length !== 2) {
    return { syntaxValid: false, reason: "Email must contain exactly one @." };
  }

  const [local, domain] = parts;

  if (!local || !domain) {
    return { syntaxValid: false, reason: "Email must have a local part and a domain." };
  }
  if (local.length > MAX_LOCAL_LENGTH) {
    return { syntaxValid: false, reason: `Local part exceeds ${MAX_LOCAL_LENGTH} characters.` };
  }
  if (!LOCAL_ATOM.test(local)) {
    return { syntaxValid: false, reason: "Local part contains unsupported characters or dot placement." };
  }
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) {
    return { syntaxValid: false, reason: "Local part has invalid dot placement." };
  }
  if (/\s/.test(email)) {
    return { syntaxValid: false, reason: "Email contains whitespace." };
  }
  if (!domain.includes(".")) {
    return { syntaxValid: false, reason: "Domain must contain a dot." };
  }

  return { syntaxValid: true, reason: "Email syntax is valid." };
}

module.exports = { validateSyntax, MAX_EMAIL_LENGTH, MAX_LOCAL_LENGTH };
