const request = require("supertest");
const app = require("../app");

require("dotenv").config();
process.env.NODE_ENV = "test";

const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const enrichmentService = require("../modules/enrichment/enrichment.service");

function agent() { return request.agent(app); }
async function getCsrf(ag) { const r = await ag.get("/api/v1/auth/csrf"); return r.body.data.csrfToken; }
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function registerVerifyLogin(email) {
  const ag = agent();
  const csrf = await getCsrf(ag);
  const reg = await ag
    .post("/api/v1/auth/register")
    .set("X-CSRF-Token", csrf)
    .send({ firstName: "T", lastName: "U", email, password: "StrongPassword123!", acceptTerms: true });
  const vtoken = reg.body.data.verificationToken;

  const agv = agent();
  const csrfv = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrfv).send({ token: vtoken });

  const ag2 = agent();
  const csrf2 = await getCsrf(ag2);
  const login = await ag2
    .post("/api/v1/auth/login")
    .set("X-CSRF-Token", csrf2)
    .send({ email, password: "StrongPassword123!" });

  const csrf3 = await getCsrf(ag2);
  const org = await ag2
    .post("/api/v1/organizations")
    .set("X-CSRF-Token", csrf3)
    .set(auth(login.body.data.accessToken))
    .send({ name: "Org" });

  return {
    agent: ag2,
    accessToken: login.body.data.accessToken,
    userId: login.body.data.user.id,
    orgId: org.body.data.organization.id,
  };
}

async function createLead(ag, token, orgId, payload) {
  const csrf = await getCsrf(ag);
  return ag
    .post("/api/v1/leads")
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({ organizationId: orgId, companyName: "Acme Dental", ...payload });
}

async function startEnrichment(ag, token, orgId, leadId, body) {
  const csrf = await getCsrf(ag);
  return ag
    .post(`/api/v1/leads/${leadId}/enrichment`)
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({ organizationId: orgId, ...body });
}

async function waitForJob(ag, token, orgId, jobId, attempts = 80) {
  for (let i = 0; i < attempts; i += 1) {
    const response = await ag
      .get(`/api/v1/enrichment/jobs/${jobId}?organizationId=${orgId}`)
      .set(auth(token));
    const job = response.body.data && response.body.data.job;
    if (job && ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) return job;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Timed out waiting for enrichment job");
}

async function decide(ag, token, orgId, recordId, action) {
  const csrf = await getCsrf(ag);
  return ag
    .post(`/api/v1/enrichment/records/${recordId}/${action}?organizationId=${orgId}`)
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({});
}

function successFetcher() {
  return async (url) => {
    if (url === "https://acme.example.com/robots.txt") {
      return { body: "User-agent: *\nAllow: /\n", finalUrl: url, status: 200 };
    }
    if (url === "https://acme.example.com/sitemap.xml") {
      return { body: "<urlset></urlset>", finalUrl: url, status: 200 };
    }
    if (url === "https://acme.example.com/") {
      return {
        status: 200,
        finalUrl: url,
        body: `
          <html lang="en-GB">
            <head>
              <title>Acme Dental</title>
              <meta name="description" content="Family dental clinic in Leeds." />
              <link rel="canonical" href="https://acme.example.com/" />
              <meta name="industry" content="Dental services" />
              <script type="application/ld+json">
                {
                  "@context": "https://schema.org",
                  "@type": "Dentist",
                  "email": "hello@acme.example.com",
                  "telephone": "+44 113 000 0000",
                  "address": {"streetAddress": "1 Main Street", "addressLocality": "Leeds", "addressCountry": "GB"},
                  "sameAs": ["https://www.linkedin.com/company/acme-dental"]
                }
              </script>
            </head>
            <body>
              <a href="/contact-us">Contact us</a>
              <a href="https://facebook.com/acmedental">Facebook</a>
            </body>
          </html>`,
      };
    }
    if (url === "https://acme.example.com/contact-us") {
      return {
        status: 200,
        finalUrl: url,
        body: `<html><body><a href="mailto:frontdesk@acme.example.com">Email</a><a href="tel:+441130000001">Call</a></body></html>`,
      };
    }
    throw Object.assign(new Error(`Unexpected URL ${url}`), { code: "UPSTREAM_STATUS" });
  };
}

function failingFetcher(code, message) {
  return async () => {
    throw Object.assign(new Error(message || code), { code });
  };
}

describe("company enrichment engine", () => {
  afterEach(async () => {
    enrichmentService.setFetcher(null);
    await prisma.enrichmentRecord.deleteMany();
    await prisma.enrichmentJob.deleteMany();
    await prisma.companyWebsiteSnapshot.deleteMany();
    await prisma.leadActivity.deleteMany();
    await prisma.leadNote.deleteMany();
    await prisma.leadTagAssignment.deleteMany();
    await prisma.leadTag.deleteMany();
    await prisma.leadImportJob.deleteMany();
    await prisma.discoveryResult.deleteMany();
    await prisma.discoveryJob.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.organizationSettings.deleteMany();
    await prisma.organization.deleteMany();
  });
  afterAll(async () => { await prisma.$disconnect(); await pool.end(); });

  it("enriches a lead, stores suggestions with provenance and never overwrites on its own", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("e1@example.com");
    const leadResponse = await createLead(ag, accessToken, orgId, {
      website: "https://acme.example.com",
      industry: "Manufacturing",
    });
    const leadId = leadResponse.body.data.lead.id;

    enrichmentService.setFetcher(successFetcher());
    const started = await startEnrichment(ag, accessToken, orgId, leadId, {
      fields: ["WEBSITE_METADATA", "COMPANY_DESCRIPTION", "PUBLIC_CONTACT"],
    });
    expect(started.status).toBe(201);
    expect(started.body.data).toMatchObject({ status: "QUEUED", leadId });

    const job = await waitForJob(ag, accessToken, orgId, started.body.data.jobId);
    expect(job.status).toBe("COMPLETED");
    expect(job.sourceUrl).toBe("https://acme.example.com/");

    const suggestions = await ag
      .get(`/api/v1/leads/${leadId}/enrichment/suggestions?organizationId=${orgId}`)
      .set(auth(accessToken));
    expect(suggestions.status).toBe(200);
    const byField = Object.fromEntries(suggestions.body.data.items.map((item) => [item.fieldName, item]));

    expect(byField.websiteTitle).toMatchObject({
      newValue: "Acme Dental",
      oldValue: null,
      sourceType: "WEBSITE_METADATA",
      verificationStatus: "PENDING",
    });
    expect(byField.metaDescription.newValue).toBe("Family dental clinic in Leeds.");
    expect(byField.industry).toMatchObject({ newValue: "Dental services", oldValue: "Manufacturing" });
    expect(byField.email).toMatchObject({ newValue: "frontdesk@acme.example.com" });
    expect(byField.phone.newValue).toContain("441130000001");
    expect(byField.contactPageUrl.newValue).toBe("https://acme.example.com/contact-us");
    expect(byField.websiteLanguage.newValue).toBe("en-GB");
    expect(byField.socialUrls.newValue).toContain("linkedin.com");
    expect(byField.socialUrls.sourceUrl).toBe("https://acme.example.com/contact-us");

    const snapshots = await ag
      .get(`/api/v1/leads/${leadId}/website-snapshot?organizationId=${orgId}`)
      .set(auth(accessToken));
    expect(snapshots.body.data.snapshot).toMatchObject({
      httpStatus: 200,
      websiteAvailable: true,
      pageTitle: "Acme Dental",
      contactPageAvailable: true,
      robotsStatus: "ALLOWED",
      sitemapAvailable: true,
    });

    // The lead itself is untouched until a reviewer decides.
    const untouched = await ag.get(`/api/v1/leads/${leadId}`).set(auth(accessToken));
    expect(untouched.body.data.lead.industry).toBe("Manufacturing");
    expect(untouched.body.data.lead.websiteTitle).toBeNull();
  });

  it("accepts, rejects and bulk-accepts suggestions with activity history", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("e2@example.com");
    const leadResponse = await createLead(ag, accessToken, orgId, {
      website: "https://acme.example.com",
      industry: "Manufacturing",
    });
    const leadId = leadResponse.body.data.lead.id;

    enrichmentService.setFetcher(successFetcher());
    const started = await startEnrichment(ag, accessToken, orgId, leadId, {
      fields: ["WEBSITE_METADATA", "COMPANY_DESCRIPTION", "PUBLIC_CONTACT"],
    });
    await waitForJob(ag, accessToken, orgId, started.body.data.jobId);

    let listed = await ag
      .get(`/api/v1/leads/${leadId}/enrichment/suggestions?organizationId=${orgId}`)
      .set(auth(accessToken));
    let byField = Object.fromEntries(listed.body.data.items.map((item) => [item.fieldName, item]));

    const accepted = await decide(ag, accessToken, orgId, byField.industry.id, "accept");
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.record.verificationStatus).toBe("ACCEPTED");
    expect(accepted.body.data.record.acceptedById).toBeTruthy();
    expect(accepted.body.data.lead.industry).toBe("Dental services");

    const repeated = await decide(ag, accessToken, orgId, byField.industry.id, "accept");
    expect(repeated.status).toBe(409);

    const rejected = await decide(ag, accessToken, orgId, byField.email.id, "reject");
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.record.verificationStatus).toBe("REJECTED");

    const leadAfterReject = await ag.get(`/api/v1/leads/${leadId}`).set(auth(accessToken));
    expect(leadAfterReject.body.data.lead.email).toBeNull();

    listed = await ag
      .get(`/api/v1/leads/${leadId}/enrichment/suggestions?organizationId=${orgId}`)
      .set(auth(accessToken));
    const pendingIds = listed.body.data.items.map((item) => item.id);
    expect(pendingIds.length).toBeGreaterThan(1);

    const csrf = await getCsrf(ag);
    const bulk = await ag
      .post(`/api/v1/enrichment/records/bulk-accept?organizationId=${orgId}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(accessToken))
      .send({ organizationId: orgId, recordIds: pendingIds });
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.accepted).toBe(pendingIds.length);
    expect(bulk.body.data.failed).toBe(0);

    const lead = await ag.get(`/api/v1/leads/${leadId}`).set(auth(accessToken));
    expect(lead.body.data.lead.websiteTitle).toBe("Acme Dental");
    expect(lead.body.data.lead.contactPageUrl).toBe("https://acme.example.com/contact-us");
    expect(lead.body.data.lead.socialUrls).toEqual(
      expect.arrayContaining(["https://www.linkedin.com/company/acme-dental", "https://facebook.com/acmedental"]),
    );

    const history = await ag
      .get(`/api/v1/leads/${leadId}/enrichment/history?organizationId=${orgId}`)
      .set(auth(accessToken));
    expect(history.status).toBe(200);
    const statuses = history.body.data.items.map((item) => item.verificationStatus);
    expect(statuses).toContain("ACCEPTED");
    expect(statuses).toContain("REJECTED");
    expect(history.body.data.populationPolicy).toBe("ALL_SUGGESTIONS_REQUIRE_MANUAL_ACCEPTANCE");

    const activity = await prisma.leadActivity.findMany({ where: { leadId, action: { startsWith: "ENRICHMENT_" } } });
    expect(activity.length).toBe(pendingIds.length + 2);
  });

  it("reports missing, invalid and private websites without touching the lead", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("e3@example.com");

    const noWebsite = await createLead(ag, accessToken, orgId, {});
    const missing = await startEnrichment(ag, accessToken, orgId, noWebsite.body.data.lead.id, {
      fields: ["WEBSITE_METADATA"],
    });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toMatch(/no company website/i);

    const lead = await createLead(ag, accessToken, orgId, { website: "https://acme.example.com" });
    const leadId = lead.body.data.lead.id;

    const privateHost = await startEnrichment(ag, accessToken, orgId, leadId, {
      fields: ["WEBSITE_METADATA"],
      website: "http://127.0.0.1:4000/",
    });
    expect(privateHost.status).toBe(400);
    expect(privateHost.body.errors).toMatchObject({ code: "BLOCKED_URL" });

    const localhost = await startEnrichment(ag, accessToken, orgId, leadId, {
      fields: ["WEBSITE_METADATA"],
      website: "http://localhost:4000/",
    });
    expect(localhost.status).toBe(400);

    const invalid = await startEnrichment(ag, accessToken, orgId, leadId, {
      fields: ["WEBSITE_METADATA"],
      website: "not a url",
    });
    expect(invalid.status).toBe(400);

    const metadata = await prisma.lead.findUnique({ where: { id: leadId } });
    expect(metadata.websiteTitle).toBeNull();
  });

  it.each([
    ["TIMEOUT", "TIMEOUT"],
    ["DNS_LOOKUP_FAILED", "DNS_FAILURE"],
    ["TOO_MANY_REDIRECTS", "REDIRECT_LIMIT"],
    ["BODY_TOO_LARGE", "RESPONSE_TOO_LARGE"],
    ["UNSUPPORTED_CONTENT_TYPE", "UNSUPPORTED_CONTENT"],
    ["CERT_HAS_EXPIRED", "TLS_ERROR"],
  ])("records a %s failure as %s and preserves the lead", async (code, expected) => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin(`e-${code.toLowerCase()}@example.com`);
    const leadResponse = await createLead(ag, accessToken, orgId, {
      website: "https://broken.example.com",
      industry: "Manufacturing",
    });
    const leadId = leadResponse.body.data.lead.id;

    enrichmentService.setFetcher(failingFetcher(code, `Failure ${code}`));
    const started = await startEnrichment(ag, accessToken, orgId, leadId, { fields: ["WEBSITE_METADATA"] });
    expect(started.status).toBe(201);

    const job = await waitForJob(ag, accessToken, orgId, started.body.data.jobId);
    expect(job.status).toBe("FAILED");
    expect(job.errorCode).toBe(expected);

    const snapshot = await prisma.companyWebsiteSnapshot.findFirst({ where: { leadId } });
    expect(snapshot.websiteAvailable).toBe(false);
    expect(snapshot.errorMessage).toBeTruthy();

    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    expect(lead.industry).toBe("Manufacturing");
    expect(lead.websiteTitle).toBeNull();
  });

  it("marks a failed contact page as partial instead of inventing details", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("e-partial@example.com");
    const leadResponse = await createLead(ag, accessToken, orgId, { website: "https://acme.example.com" });
    const leadId = leadResponse.body.data.lead.id;

    const base = successFetcher();
    enrichmentService.setFetcher(async (url) => {
      if (url === "https://acme.example.com/contact-us") {
        throw Object.assign(new Error("Contact page timed out"), { code: "TIMEOUT" });
      }
      return base(url);
    });

    const started = await startEnrichment(ag, accessToken, orgId, leadId, {
      fields: ["WEBSITE_METADATA", "PUBLIC_CONTACT"],
    });
    const job = await waitForJob(ag, accessToken, orgId, started.body.data.jobId);
    expect(job.status).toBe("PARTIALLY_COMPLETED");
    expect(job.errorCode).toBe("CONTACT_PAGE_FAILED");

    const suggestions = await prisma.enrichmentRecord.findMany({ where: { leadId } });
    const email = suggestions.find((item) => item.fieldName === "email");
    expect(email.newValue).toBe("hello@acme.example.com");
    expect(suggestions.find((item) => item.fieldName === "contactPageUrl")).toBeUndefined();
  });

  it("isolates jobs, suggestions and decisions across organizations", async () => {
    const first = await registerVerifyLogin("e4@example.com");
    const leadResponse = await createLead(first.agent, first.accessToken, first.orgId, {
      website: "https://acme.example.com",
    });
    const leadId = leadResponse.body.data.lead.id;

    enrichmentService.setFetcher(successFetcher());
    const started = await startEnrichment(first.agent, first.accessToken, first.orgId, leadId, {
      fields: ["WEBSITE_METADATA"],
    });
    await waitForJob(first.agent, first.accessToken, first.orgId, started.body.data.jobId);
    const record = await prisma.enrichmentRecord.findFirst({ where: { leadId } });

    const second = await registerVerifyLogin("e5@example.com");

    const jobRead = await second.agent
      .get(`/api/v1/enrichment/jobs/${started.body.data.jobId}?organizationId=${second.orgId}`)
      .set(auth(second.accessToken));
    expect(jobRead.status).toBe(404);

    const suggestions = await second.agent
      .get(`/api/v1/leads/${leadId}/enrichment/suggestions?organizationId=${second.orgId}`)
      .set(auth(second.accessToken));
    expect(suggestions.status).toBe(404);

    const accept = await decide(second.agent, second.accessToken, second.orgId, record.id, "accept");
    expect(accept.status).toBe(404);

    const snapshot = await second.agent
      .get(`/api/v1/leads/${leadId}/website-snapshot?organizationId=${second.orgId}`)
      .set(auth(second.accessToken));
    expect(snapshot.status).toBe(404);
  });
});
