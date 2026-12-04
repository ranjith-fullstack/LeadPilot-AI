const { normalizeEmail, extractDomain, extractLocalPart } = require("../modules/verification/services/emailNormalizer");
const { validateSyntax } = require("../modules/verification/services/emailSyntax.service");
const { validateDomain } = require("../modules/verification/services/domainValidation.service");
const {
  detectRoleAddress,
  setRolePatternsForTests,
} = require("../modules/verification/services/roleAddress.service");
const { scoreVerification } = require("../modules/verification/services/verificationScoring.service");
const { resolveMx, setDnsResolverForTests } = require("../modules/verification/providers/dns.provider");
const {
  isDisposableDomain,
  getDisposableListMetadata,
  setDisposableDomainsForTests,
} = require("../modules/verification/providers/disposableDomain.provider");
const {
  verifyEmail,
  setRuntimeOptionsForTests,
  resetRuntimeOptionsForTests,
} = require("../modules/verification/verification.service");

function resolverFrom(handler) {
  return { resolveMx: vi.fn(handler) };
}

afterEach(() => {
  setDnsResolverForTests(null);
  setDisposableDomainsForTests(null);
  setRolePatternsForTests(null);
  resetRuntimeOptionsForTests();
});

describe("email normalizer", () => {
  it("trims whitespace and lowercases the address while preserving the original", () => {
    const result = normalizeEmail("  John.Doe@Example.COM  ");
    expect(result.original).toBe("  John.Doe@Example.COM  ");
    expect(result.normalized).toBe("john.doe@example.com");
    expect(extractDomain(result.normalized)).toBe("example.com");
    expect(extractLocalPart(result.normalized)).toBe("john.doe");
  });

  it("does not silently remove internal whitespace", () => {
    const result = normalizeEmail("john doe@example.com");
    expect(result.normalized).toBe("john doe@example.com");
    expect(validateSyntax(result.normalized).syntaxValid).toBe(false);
  });
});

describe("email syntax", () => {
  it.each([
    "john@example.com",
    "first.last+tag@sub.example.co.uk",
    "user_name@example.io",
    "a@b.co",
  ])("accepts %s", (email) => {
    expect(validateSyntax(email).syntaxValid).toBe(true);
  });

  it.each([
    ["not-an-email", "one @"],
    ["a@b", "dot"],
    ["a..b@example.com", "dot placement"],
    [".a@example.com", "dot placement"],
    ["a.@example.com", "dot placement"],
    ["a b@example.com", "whitespace"],
    ["a@@example.com", "exactly one"],
    ["a@example", "dot"],
  ])("rejects %s", (email) => {
    expect(validateSyntax(email).syntaxValid).toBe(false);
  });

  it("keeps syntax and domain validity independent", () => {
    // Shape is valid even though the domain label is not. The domain check
    // reports INVALID_DOMAIN separately.
    expect(validateSyntax("a@-example.com").syntaxValid).toBe(true);
    expect(validateDomain("-example.com").domainValid).toBe(false);
  });

  it("rejects an overlong local part", () => {
    const local = "a".repeat(65);
    expect(validateSyntax(`${local}@example.com`).syntaxValid).toBe(false);
  });
});

describe("domain validation", () => {
  it.each(["example.com", "sub.example.co.uk", "xn--bcher-kva.example"])(
    "accepts %s",
    (domain) => {
      expect(validateDomain(domain).domainValid).toBe(true);
    },
  );

  it.each([
    ["example", "dot"],
    ["-example.com", "invalid"],
    ["example..com", "dot placement"],
    ["exa_mple.com", "underscores"],
    ["127.0.0.1", "IP addresses"],
    ["example.c", "Top-level"],
  ])("rejects %s", (domain) => {
    expect(validateDomain(domain).domainValid).toBe(false);
  });
});

describe("role-based detection", () => {
  it.each([
    ["info", true, "info"],
    ["sales+uk", true, "sales"],
    ["support.uk", true, "support"],
    ["billing", true, "billing"],
    ["john", false, null],
    ["information", false, null],
  ])("classifies %s", (local, expected, pattern) => {
    const result = detectRoleAddress(local);
    expect(result.isRoleBased).toBe(expected);
    expect(result.matchedPattern).toBe(pattern);
  });

  it("supports a configured pattern list", () => {
    setRolePatternsForTests(["custom", "team"]);
    expect(detectRoleAddress("custom").isRoleBased).toBe(true);
    expect(detectRoleAddress("info").isRoleBased).toBe(false);
  });
});

describe("disposable domain list", () => {
  it("recognises bundled disposable domains and their subdomains", () => {
    expect(isDisposableDomain("mailinator.com")).toBe(true);
    expect(isDisposableDomain("inbox.mailinator.com")).toBe(true);
    expect(isDisposableDomain("example.com")).toBe(false);
  });

  it("reports source, license and version metadata", () => {
    const meta = getDisposableListMetadata();
    expect(meta.license).toBe("CC0-1.0");
    expect(meta.source).toContain("disposable-email-domains");
    expect(meta.available).toBe(true);
    expect(meta.domainCount).toBeGreaterThan(100);
  });

  it("supports an injected list for deterministic tests", () => {
    setDisposableDomainsForTests(["temporary.test"]);
    expect(isDisposableDomain("temporary.test")).toBe(true);
    expect(isDisposableDomain("mailinator.com")).toBe(false);
  });
});

describe("MX provider", () => {
  it("returns priority-sorted MX records", async () => {
    setDnsResolverForTests(
      resolverFrom(async () => [
        { exchange: "mx2.example.com.", priority: 20 },
        { exchange: "mx1.example.com.", priority: 10 },
      ]),
    );
    const result = await resolveMx("example.com", { timeoutMs: 200, retries: 0 });
    expect(result.hasMxRecords).toBe(true);
    expect(result.records.map((r) => r.exchange)).toEqual(["mx1.example.com", "mx2.example.com"]);
    expect(result.temporaryFailure).toBe(false);
  });

  it("reports no MX records for NXDOMAIN/ENOTFOUND", async () => {
    setDnsResolverForTests(
      resolverFrom(async () => {
        throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
      }),
    );
    const result = await resolveMx("missing.test", { timeoutMs: 200, retries: 0 });
    expect(result.hasMxRecords).toBe(false);
    expect(result.temporaryFailure).toBe(false);
    expect(result.errorCode).toBe("ENOTFOUND");
  });

  it("retries a temporary DNS failure once", async () => {
    let calls = 0;
    setDnsResolverForTests(
      resolverFrom(async () => {
        calls += 1;
        if (calls === 1) throw Object.assign(new Error("temporary"), { code: "EAI_AGAIN" });
        return [{ exchange: "mx.example.com", priority: 10 }];
      }),
    );
    const result = await resolveMx("example.com", { timeoutMs: 500, retries: 1 });
    expect(calls).toBe(2);
    expect(result.hasMxRecords).toBe(true);
    expect(result.attempts).toBe(2);
  });

  it("times out without hanging", async () => {
    setDnsResolverForTests(
      resolverFrom(() => new Promise(() => {})),
    );
    const result = await resolveMx("slow.test", { timeoutMs: 30, retries: 0 });
    expect(result.hasMxRecords).toBe(false);
    expect(result.temporaryFailure).toBe(true);
    expect(result.errorCode).toBe("ETIMEOUT");
  });

  it("surfaces a temporary failure after bounded retries", async () => {
    let calls = 0;
    setDnsResolverForTests(
      resolverFrom(async () => {
        calls += 1;
        throw Object.assign(new Error("refused"), { code: "EREFUSED" });
      }),
    );
    const result = await resolveMx("refused.test", { timeoutMs: 200, retries: 1 });
    expect(calls).toBe(2);
    expect(result.temporaryFailure).toBe(true);
    expect(result.errorCode).toBe("EREFUSED");
  });
});

describe("transparent scoring", () => {
  const base = {
    syntaxValid: true,
    syntaxReason: "Email syntax is valid.",
    domainValid: true,
    domainReason: "Domain format is valid.",
    domain: "example.com",
    mx: { hasMxRecords: true, temporaryFailure: false, errorCode: null },
    isDisposable: false,
    isRoleBased: false,
    rolePattern: null,
  };

  it("returns DOMAIN_HAS_MX without claiming mailbox existence", () => {
    const result = scoreVerification(base);
    expect(result.status).toBe("DOMAIN_HAS_MX");
    expect(result.mailboxExistence).toBe("UNKNOWN");
    expect(result.confidence).toBe("TECHNICAL_ONLY");
    expect(result.explanation).toMatch(/do(es)? not prove/i);
  });

  it.each([
    [{ ...base, syntaxValid: false }, "INVALID_SYNTAX"],
    [{ ...base, domainValid: false }, "INVALID_DOMAIN"],
    [{ ...base, mx: { hasMxRecords: false, temporaryFailure: true, errorCode: "ETIMEOUT" } }, "DNS_TEMPORARY_FAILURE"],
    [{ ...base, mx: { hasMxRecords: false, temporaryFailure: false, errorCode: "ENOTFOUND" } }, "NO_MX_RECORDS"],
    [{ ...base, isDisposable: true }, "DISPOSABLE"],
    [{ ...base, isRoleBased: true, rolePattern: "info" }, "ROLE_BASED"],
  ])("maps findings to the expected independent status", (input, status) => {
    expect(scoreVerification(input).status).toBe(status);
  });
});

describe("verifyEmail pipeline", () => {
  beforeEach(() => {
    setDisposableDomainsForTests(["mailinator.com"]);
  });

  it("runs syntax, domain, disposable, role and MX checks", async () => {
    setDnsResolverForTests(
      resolverFrom(async () => [{ exchange: "mx.example.com", priority: 5 }]),
    );
    const result = await verifyEmail("Sales@Example.com");
    expect(result.normalizedEmail).toBe("sales@example.com");
    expect(result.syntaxValid).toBe(true);
    expect(result.domainValid).toBe(true);
    expect(result.hasMxRecords).toBe(true);
    expect(result.isRoleBased).toBe(true);
    expect(result.isDisposable).toBe(false);
    expect(result.status).toBe("ROLE_BASED");
    expect(result.mailboxExistence).toBe("UNKNOWN");
    expect(result.mxHost).toBe("mx.example.com");
  });

  it("does not perform DNS for invalid syntax", async () => {
    const resolve = vi.fn();
    setDnsResolverForTests({ resolveMx: resolve });
    const result = await verifyEmail("not-an-email");
    expect(result.status).toBe("INVALID_SYNTAX");
    expect(result.hasMxRecords).toBe(false);
    expect(resolve).not.toHaveBeenCalled();
  });

  it("marks a disposable domain even when MX exists", async () => {
    setDnsResolverForTests(
      resolverFrom(async () => [{ exchange: "mx.mailinator.com", priority: 1 }]),
    );
    const result = await verifyEmail("user@mailinator.com");
    expect(result.isDisposable).toBe(true);
    expect(result.hasMxRecords).toBe(true);
    expect(result.status).toBe("DISPOSABLE");
  });

  it("reports a temporary DNS failure distinctly", async () => {
    setRuntimeOptionsForTests({ dnsRetries: 0, dnsTimeoutMs: 100 });
    setDnsResolverForTests(
      resolverFrom(async () => {
        throw Object.assign(new Error("temporary"), { code: "ESERVFAIL" });
      }),
    );
    const result = await verifyEmail("user@example.com");
    expect(result.status).toBe("DNS_TEMPORARY_FAILURE");
    expect(result.dnsErrorCode).toBe("ESERVFAIL");
    expect(result.mailboxExistence).toBe("UNKNOWN");
  });
});

describe("real DNS integration (optional)", () => {
  it("resolves a well-known domain when network access is available", async () => {
    setDnsResolverForTests(null);
    const result = await resolveMx("gmail.com", { timeoutMs: 5000, retries: 1 });
    if (result.temporaryFailure) {
      // Offline or restricted CI: the deterministic mocked tests above remain
      // the authoritative coverage. No false failure is reported.
      // eslint-disable-next-line no-console
      console.warn("[verification] real DNS check skipped: temporary resolver failure");
      return;
    }
    expect(result.hasMxRecords).toBe(true);
    expect(result.records.length).toBeGreaterThan(0);
  }, 15000);
});
