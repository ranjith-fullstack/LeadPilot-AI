/**
 * Domain format validation.
 *
 * A valid domain format is not proof that the domain exists or can receive
 * mail. It only means the labels conform to DNS hostname rules. MX existence is
 * checked separately.
 */
const MAX_DOMAIN_LENGTH = 253;
const LABEL = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const TLD = /^[A-Za-z]{2,63}$/;

function validateDomain(input) {
  if (typeof input !== "string" || input.trim() === "") {
    return { domainValid: false, domain: "", reason: "Domain is empty." };
  }

  const domain = input.trim().toLowerCase().replace(/\.$/, "");

  if (domain.length > MAX_DOMAIN_LENGTH) {
    return { domainValid: false, domain, reason: `Domain exceeds ${MAX_DOMAIN_LENGTH} characters.` };
  }
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..")) {
    return { domainValid: false, domain, reason: "Domain has invalid dot placement." };
  }
  if (domain.includes("_")) {
    return { domainValid: false, domain, reason: "Domain must not contain underscores." };
  }
  if (domain.startsWith("[") || domain.endsWith("]")) {
    return { domainValid: false, domain, reason: "IP-literal domains are not supported." };
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(domain)) {
    return { domainValid: false, domain, reason: "IP addresses are not accepted as email domains." };
  }
  if (!domain.includes(".")) {
    return { domainValid: false, domain, reason: "Domain must contain a dot." };
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return { domainValid: false, domain, reason: "Domain must have at least two labels." };
  }
  for (const label of labels) {
    if (label.length === 0 || label.length > 63) {
      return { domainValid: false, domain, reason: "Domain label length is invalid." };
    }
    if (!LABEL.test(label)) {
      return { domainValid: false, domain, reason: `Domain label "${label}" is invalid.` };
    }
  }

  const tld = labels[labels.length - 1];
  if (!TLD.test(tld)) {
    return { domainValid: false, domain, reason: "Top-level domain is invalid." };
  }

  return { domainValid: true, domain, reason: "Domain format is valid." };
}

module.exports = { validateDomain, MAX_DOMAIN_LENGTH };
