const http = require("http");
const {
  fetchHtml,
  setAddressResolverForTests,
  resolvePublicAddresses,
  assertPublicAddresses,
  isPrivateIp,
} = require("../modules/discovery/lib/safeFetch");
const publicContactProvider = require("../modules/enrichment/providers/publicContact.provider");
const {
  normalizeWebsiteInput,
  classifyFetchError,
} = require("../modules/enrichment/services/urlSafety.service");
const { extractMetadata } = require("../modules/enrichment/services/metadataExtraction.service");
const { discoverContactPages } = require("../modules/enrichment/services/contactPageDiscovery.service");
const {
  collectWebsiteIntelligence,
  parseRobots,
  isPathAllowed,
} = require("../modules/enrichment/services/websiteFetch.service");

const originalResolver = resolvePublicAddresses;

function startServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve) => {
    server.closeAllConnections?.();
    server.close(() => resolve());
  });
}

function publicTestResolver(hostname) {
  if (hostname === "public.test") return Promise.resolve([{ address: "127.0.0.1", family: 4 }]);
  return originalResolver(hostname);
}

afterEach(() => {
  setAddressResolverForTests(null);
});

describe("enrichment URL safety", () => {
  it("normalizes domains and public websites", () => {
    expect(normalizeWebsiteInput("acme.example.com")).toBe("https://acme.example.com/");
    expect(normalizeWebsiteInput("http://acme.example.com/path#frag")).toBe("http://acme.example.com/path");
  });

  it("rejects invalid, credentialed, non-http and private targets", () => {
    expect(() => normalizeWebsiteInput("not a url")).toThrow(/not valid/i);
    expect(() => normalizeWebsiteInput("file:///etc/passwd")).toThrow(/http and https/i);
    expect(() => normalizeWebsiteInput("http://user:pass@acme.example.com")).toThrow(/credentials/i);
    expect(() => normalizeWebsiteInput("http://127.0.0.1/")).toThrow(/not permitted/i);
    expect(() => normalizeWebsiteInput("http://localhost/")).toThrow(/not permitted/i);
    expect(() => normalizeWebsiteInput("http://169.254.169.254/latest/meta-data")).toThrow(/not permitted/i);
  });

  it("maps network failures to explicit enrichment error codes", () => {
    expect(classifyFetchError({ code: "DNS_LOOKUP_FAILED" })).toBe("DNS_FAILURE");
    expect(classifyFetchError({ code: "TIMEOUT" })).toBe("TIMEOUT");
    expect(classifyFetchError({ code: "CERT_HAS_EXPIRED" })).toBe("TLS_ERROR");
    expect(classifyFetchError({ code: "BODY_TOO_LARGE" })).toBe("RESPONSE_TOO_LARGE");
    expect(classifyFetchError({ code: "TOO_MANY_REDIRECTS" })).toBe("REDIRECT_LIMIT");
    expect(classifyFetchError({ code: "UNSUPPORTED_CONTENT_TYPE" })).toBe("UNSUPPORTED_CONTENT");
  });
});

describe("metadata extraction", () => {
  const html = `
    <html lang="en-GB">
      <head>
        <title>Acme &amp; Sons Dental</title>
        <meta name="description" content="Family dental clinic in Leeds." />
        <link rel="canonical" href="/" />
        <meta property="og:title" content="Acme Dental" />
        <meta property="og:url" content="https://acme.example.com/home" />
        <meta name="industry" content="Dental services" />
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "Dentist",
            "name": "Acme Dental",
            "email": "hello@acme.example.com",
            "telephone": "+44 113 000 0000",
            "address": {
              "streetAddress": "1 Main Street",
              "addressLocality": "Leeds",
              "postalCode": "LS1 1AA",
              "addressCountry": "GB"
            },
            "sameAs": ["https://www.linkedin.com/company/acme-dental"]
          }
        </script>
      </head>
      <body>
        <a href="/contact-us">Contact us</a>
        <a href="/about">About</a>
        <a href="http://evil.example.net/contact">External contact</a>
        <a href="mailto:hello@acme.example.com?subject=Hi">Email</a>
        <a href="tel:+44-113-000-0000">Call</a>
        <a href="https://facebook.com/acmedental">Facebook</a>
      </body>
    </html>
  `;

  it("extracts explicit metadata, structured data and contact links without running scripts", () => {
    const result = extractMetadata(html, "https://acme.example.com/");
    expect(result.title).toBe("Acme & Sons Dental");
    expect(result.description).toBe("Family dental clinic in Leeds.");
    expect(result.canonicalUrl).toBe("https://acme.example.com/");
    expect(result.ogUrl).toBe("https://acme.example.com/home");
    expect(result.language).toBe("en-GB");
    expect(result.industry).toBe("Dental services");
    expect(result.businessCategory).toBe("dentist");
    expect(result.publicEmail).toBe("hello@acme.example.com");
    expect(result.publicPhone).toContain("441130000000");
    expect(result.address).toContain("1 Main Street");
    expect(result.socialUrls).toEqual(
      expect.arrayContaining([
        "https://www.linkedin.com/company/acme-dental",
        "https://facebook.com/acmedental",
      ]),
    );

    const contactUrls = result.contactCandidates.map((candidate) => candidate.url);
    expect(contactUrls).toContain("https://acme.example.com/contact-us");
    expect(contactUrls).toContain("https://acme.example.com/about");
    expect(contactUrls.some((url) => url.includes("evil.example.net"))).toBe(false);
  });

  it("returns no values instead of guessing when metadata is missing", () => {
    const result = extractMetadata("<html><body><p>Hello</p></body></html>", "https://acme.example.com/");
    expect(result.title).toBeNull();
    expect(result.description).toBeNull();
    expect(result.canonicalUrl).toBeNull();
    expect(result.industry).toBeNull();
    expect(result.publicEmail).toBeNull();
    expect(result.publicPhone).toBeNull();
    expect(result.address).toBeNull();
    expect(result.socialUrls).toEqual([]);
  });

  it("ranks same-host contact pages and ignores external hosts", () => {
    const candidates = discoverContactPages(html, "https://acme.example.com/");
    expect(candidates[0]).toMatchObject({ kind: "contact" });
    expect(candidates.every((candidate) => new URL(candidate.url).hostname === "acme.example.com")).toBe(true);
  });
});

describe("website fetch service", () => {
  const robotsText = "User-agent: *\nDisallow: /private\nSitemap: https://acme.example.com/sitemap.xml";

  function mockFetcher() {
    return async (url) => {
      if (url === "https://acme.example.com/robots.txt") {
        return { body: robotsText, finalUrl: url, status: 200 };
      }
      if (url === "https://acme.example.com/sitemap.xml") {
        return { body: "<urlset></urlset>", finalUrl: url, status: 200 };
      }
      if (url === "https://acme.example.com/") {
        return {
          body: `
            <html lang="en"><head><title>Acme Dental</title>
            <meta name="description" content="A dental clinic" /></head>
            <body><a href="/contact">Contact</a></body></html>`,
          finalUrl: url,
          status: 200,
        };
      }
      if (url === "https://acme.example.com/contact") {
        return {
          body: `<html><body><a href="mailto:frontdesk@acme.example.com">Email</a></body></html>`,
          finalUrl: url,
          status: 200,
        };
      }
      throw Object.assign(new Error("Unexpected URL"), { code: "UPSTREAM_STATUS" });
    };
  }

  it("collects website intelligence, robots and sitemap availability", async () => {
    const result = await collectWebsiteIntelligence("https://acme.example.com/", { fetcher: mockFetcher() });
    expect(result.httpStatus).toBe(200);
    expect(result.metadata.title).toBe("Acme Dental");
    expect(result.robots.status).toBe("ALLOWED");
    expect(result.sitemapAvailable).toBe(true);
  });

  it("respects robots disallow rules", async () => {
    const robots = parseRobots(robotsText);
    expect(isPathAllowed("https://acme.example.com/private/page", robots)).toBe(false);
    expect(isPathAllowed("https://acme.example.com/contact", robots)).toBe(true);
  });

  it("fetches at most one contact page and uses its public details", async () => {
    const intelligence = await collectWebsiteIntelligence("https://acme.example.com/", { fetcher: mockFetcher() });
    const provider = new publicContactProvider.PublicContactProvider({ fetcher: mockFetcher() });
    const contact = await provider.collect({
      baseUrl: intelligence.finalUrl,
      html: intelligence.html,
      robots: intelligence.robots,
    });

    expect(contact.contactPageAvailable).toBe(true);
    expect(contact.contactPageUrl).toBe("https://acme.example.com/contact");
    expect(contact.publicEmail).toBe("frontdesk@acme.example.com");
  });
});

describe("hardened fetch with local test servers", () => {
  it("blocks redirects to internal addresses", async () => {
    let hits = 0;
    const { server, port } = await startServer((req, res) => {
      hits += 1;
      res.writeHead(302, { location: `http://127.0.0.1:${port}/secret` });
      res.end();
    });
    setAddressResolverForTests(publicTestResolver);

    try {
      await expect(
        fetchHtml(`http://public.test:${port}/`, { timeoutMs: 1000 }),
      ).rejects.toMatchObject({ code: "BLOCKED_ADDRESS" });
      expect(hits).toBe(1);
    } finally {
      await stopServer(server);
    }
  });

  it("blocks DNS result sets containing a private address (rebinding guard)", () => {
    expect(() =>
      assertPublicAddresses([
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ]),
    ).toThrow(expect.objectContaining({ code: "BLOCKED_ADDRESS" }));

    expect(() => assertPublicAddresses([])).toThrow(expect.objectContaining({ code: "DNS_LOOKUP_FAILED" }));
  });

  it("enforces the redirect limit", async () => {
    const { server, port } = await startServer((req, res) => {
      res.writeHead(302, { location: "/again" });
      res.end();
    });
    setAddressResolverForTests(publicTestResolver);

    try {
      await expect(
        fetchHtml(`http://public.test:${port}/`, { timeoutMs: 1000, maxRedirects: 1 }),
      ).rejects.toMatchObject({ code: "TOO_MANY_REDIRECTS" });
    } finally {
      await stopServer(server);
    }
  });

  it("times out slow responses", async () => {
    const { server, port } = await startServer((req, res) => {
      setTimeout(() => {
        res.writeHead(200, { "content-type": "text/html" });
        res.end("<html></html>");
      }, 300);
    });
    setAddressResolverForTests(publicTestResolver);

    try {
      await expect(
        fetchHtml(`http://public.test:${port}/`, { timeoutMs: 50 }),
      ).rejects.toMatchObject({ code: "TIMEOUT" });
    } finally {
      await stopServer(server);
    }
  });

  it("rejects oversized and unsupported responses", async () => {
    const oversized = await startServer((req, res) => {
      res.writeHead(200, { "content-type": "text/html", "content-length": "5000" });
      res.end("x".repeat(5000));
    });
    const unsupported = await startServer((req, res) => {
      res.writeHead(200, { "content-type": "image/png" });
      res.end("png");
    });
    setAddressResolverForTests(publicTestResolver);

    try {
      await expect(
        fetchHtml(`http://public.test:${oversized.port}/`, { maxBytes: 100 }),
      ).rejects.toMatchObject({ code: "BODY_TOO_LARGE" });
      await expect(
        fetchHtml(`http://public.test:${unsupported.port}/`),
      ).rejects.toMatchObject({ code: "UNSUPPORTED_CONTENT_TYPE" });
    } finally {
      await stopServer(oversized.server);
      await stopServer(unsupported.server);
    }
  });

  it("keeps private-address denial independent of hostname spelling", () => {
    expect(isPrivateIp("::ffff:7f00:1")).toBe(true);
    expect(isPrivateIp("2002:7f00:1::1")).toBe(true);
  });
});
