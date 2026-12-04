const WebsiteProvider = require("../modules/discovery/providers/websiteProvider");

describe("website discovery provider", () => {
  it("extracts business details from a user-supplied public page", async () => {
    const provider = new WebsiteProvider({
      fetchPage: async () => ({
        html: `
          <html>
            <head>
              <title>Acme &amp; Sons Dental</title>
              <meta name="description" content="Family dental clinic" />
            </head>
            <body>
              <a href="mailto:hello@acme.example.com?subject=Hi">Email us</a>
              <a href="tel:+1 (555) 010-0200">Call us</a>
            </body>
          </html>
        `,
        finalUrl: "https://www.acme.example.com/",
        status: 200,
      }),
    });

    const output = await provider.search({ urls: ["https://acme.example.com"] });
    expect(output.failures).toHaveLength(0);
    expect(output.results).toHaveLength(1);
    expect(output.results[0]).toMatchObject({
      businessName: "Acme & Sons Dental",
      domain: "acme.example.com",
      publicEmail: "hello@acme.example.com",
      publicPhone: "+1 (555) 010-0200",
      sourceUrl: "https://www.acme.example.com/",
    });
  });

  it("records timeouts as failures instead of inventing records", async () => {
    const provider = new WebsiteProvider({
      fetchPage: async () => {
        throw Object.assign(new Error("Request timed out"), { code: "TIMEOUT" });
      },
    });

    const output = await provider.search({ urls: ["https://slow.example.com"] });
    expect(output.results).toHaveLength(0);
    expect(output.failures).toEqual([{ url: "https://slow.example.com", error: "Request timed out" }]);
  });

  it("does not claim an unhealthy source and explains its requirements", async () => {
    const provider = new WebsiteProvider();
    await expect(provider.healthCheck()).resolves.toMatchObject({ healthy: true });
    expect(provider.getCapabilities().requirements.join(" ")).toMatch(/private, loopback and link-local/i);
  });
});
