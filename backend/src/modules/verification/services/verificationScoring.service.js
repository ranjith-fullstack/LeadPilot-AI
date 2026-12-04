/**
 * Transparent technical scoring.
 *
 * The status is deliberately not a single "valid" boolean. Mailbox existence is
 * always UNKNOWN because this engine has no permitted mechanism that can prove
 * a specific mailbox exists. Confidence is always TECHNICAL_ONLY.
 */
const CONFIDENCE = "TECHNICAL_ONLY";
const MAILBOX_EXISTENCE = "UNKNOWN";

const INVALID_STATUSES = ["INVALID_SYNTAX", "INVALID_DOMAIN", "NO_MX_RECORDS"];
const UNKNOWN_STATUSES = ["UNKNOWN", "DNS_TEMPORARY_FAILURE"];

function explain({
  status,
  syntaxReason,
  domainReason,
  domain,
  mx,
  isDisposable,
  isRoleBased,
  rolePattern,
}) {
  switch (status) {
    case "INVALID_SYNTAX":
      return `The email syntax is invalid: ${syntaxReason} Mailbox existence was not checked.`;
    case "INVALID_DOMAIN":
      return `The domain is invalid: ${domainReason} No DNS lookup was performed.`;
    case "DNS_TEMPORARY_FAILURE":
      return `The syntax and domain are valid, but DNS lookup temporarily failed${
        mx?.errorCode ? ` (${mx.errorCode})` : ""
      }. This is not proof the address is invalid; retry later. Mailbox existence is unknown.`;
    case "NO_MX_RECORDS":
      return `The syntax is valid, but ${domain} returned no MX records${
        mx?.errorCode ? ` (${mx.errorCode})` : ""
      }. It cannot receive mail at this time. Mailbox existence is unknown.`;
    case "DISPOSABLE":
      return `${domain} is on the configured disposable-domain list. The address may receive mail, but it is intended to be temporary. Mailbox existence is unknown.`;
    case "ROLE_BASED":
      return `The local part matches the role-based pattern "${rolePattern}". Role-based addresses are not invalid, but they usually represent a team inbox rather than a person.${
        mx?.hasMxRecords ? " The domain has MX records." : ""
      } Mailbox existence is unknown.`;
    case "DOMAIN_HAS_MX":
      return `The email syntax is valid and ${domain} has MX records. MX records do not prove that this specific mailbox exists. Mailbox existence is unknown.`;
    case "VALID_SYNTAX":
      return "The email syntax is valid. No MX records were confirmed. Mailbox existence is unknown.";
    default:
      return "Verification could not reach a reliable conclusion. Mailbox existence is unknown.";
  }
}

function scoreVerification({
  syntaxValid,
  syntaxReason,
  domainValid,
  domainReason,
  domain,
  mx,
  isDisposable,
  isRoleBased,
  rolePattern,
}) {
  let status;

  if (!syntaxValid) {
    status = "INVALID_SYNTAX";
  } else if (!domainValid) {
    status = "INVALID_DOMAIN";
  } else if (mx?.temporaryFailure) {
    status = "DNS_TEMPORARY_FAILURE";
  } else if (!mx?.hasMxRecords) {
    status = "NO_MX_RECORDS";
  } else if (isDisposable) {
    status = "DISPOSABLE";
  } else if (isRoleBased) {
    status = "ROLE_BASED";
  } else if (mx?.hasMxRecords) {
    status = "DOMAIN_HAS_MX";
  } else {
    status = "UNKNOWN";
  }

  return {
    status,
    confidence: CONFIDENCE,
    mailboxExistence: MAILBOX_EXISTENCE,
    explanation: explain({
      status,
      syntaxReason,
      domainReason,
      domain,
      mx,
      isDisposable,
      isRoleBased,
      rolePattern,
    }),
  };
}

function countersFor(result) {
  return {
    validSyntax: result.syntaxValid ? 1 : 0,
    mx: result.hasMxRecords ? 1 : 0,
    invalid: INVALID_STATUSES.includes(result.status) ? 1 : 0,
    unknown: UNKNOWN_STATUSES.includes(result.status) ? 1 : 0,
  };
}

module.exports = {
  scoreVerification,
  countersFor,
  CONFIDENCE,
  MAILBOX_EXISTENCE,
  INVALID_STATUSES,
  UNKNOWN_STATUSES,
};
