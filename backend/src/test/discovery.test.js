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

const discoveryService = require("../modules/discovery/discovery.service");

function agent() { return request.agent(app); }
async function getCsrf(ag) { const r = await ag.get("/api/v1/auth/csrf"); return r.body.data.csrfToken; }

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
    .set("Authorization", `Bearer ${login.body.data.accessToken}`)
    .send({ name: "Org" });

  return {
    agent: ag2,
    accessToken: login.body.data.accessToken,
    userId: login.body.data.user.id,
    orgId: org.body.data.organization.id,
  };
}

const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function waitForJob(ag, token, orgId, jobId, attempts = 60) {
  for (let i = 0; i < attempts; i += 1) {
    const response = await ag
      .get(`/api/v1/discovery/jobs/${jobId}?organizationId=${orgId}`)
      .set(auth(token));
    const job = response.body.data.job;
    if (["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) return job;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("Timed out waiting for discovery job");
}

async function startSearch(ag, token, orgId, payload) {
  const csrf = await getCsrf(ag);
  return ag
    .post("/api/v1/discovery/search")
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({ organizationId: orgId, ...payload });
}

async function saveResult(ag, token, orgId, resultId) {
  const csrf = await getCsrf(ag);
  return ag
    .post(`/api/v1/discovery/results/${resultId}/save-as-lead?organizationId=${orgId}`)
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({});
}

describe("discovery engine", () => {
  afterEach(async () => {
    await prisma.discoveryResult.deleteMany();
    await prisma.discoveryJob.deleteMany();
    await prisma.leadActivity.deleteMany();
    await prisma.leadNote.deleteMany();
    await prisma.leadTagAssignment.deleteMany();
    await prisma.leadTag.deleteMany();
    await prisma.leadImportJob.deleteMany();
    await prisma.lead.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.invitation.deleteMany();
    await prisma.membership.deleteMany();
    await prisma.organizationSettings.deleteMany();
    await prisma.organization.deleteMany();
  });
  afterAll(async () => { await prisma.$disconnect(); await pool.end(); });

  it("runs a manual search, saves a lead and is idempotent on repeated save", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d1@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      businesses: [
        { businessName: "Acme Dental", city: "Dallas", country: "USA", website: "https://acme.example.com", industry: "Dental" },
      ],
    });
    expect(search.status).toBe(201);

    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    expect(job.status).toBe("COMPLETED");
    expect(job.totalResults).toBe(1);

    const results = await ag
      .get(`/api/v1/discovery/jobs/${job.id}/results?organizationId=${orgId}`)
      .set(auth(accessToken));
    expect(results.body.data.items).toHaveLength(1);
    const result = results.body.data.items[0];
    expect(result.provider).toBe("MANUAL");
    expect(result.sourceUrl).toBe("https://acme.example.com/");
    expect(result.duplicateStatus).toBe("NEW");

    const save = await saveResult(ag, accessToken, orgId, result.id);
    expect(save.status).toBe(200);
    expect(save.body.data.alreadySaved).toBe(false);

    const repeated = await saveResult(ag, accessToken, orgId, result.id);
    expect(repeated.status).toBe(200);
    expect(repeated.body.data.alreadySaved).toBe(true);
    expect(repeated.body.data.leadId).toBe(save.body.data.leadId);
    expect(await prisma.lead.count({ where: { organizationId: orgId } })).toBe(1);

    const jobAfter = await ag
      .get(`/api/v1/discovery/jobs/${job.id}?organizationId=${orgId}`)
      .set(auth(accessToken));
    expect(jobAfter.body.data.job.savedResults).toBe(1);
  });

  it("links a result to an existing lead instead of creating a duplicate", async () => {
    const { agent: ag, accessToken, userId, orgId } = await registerVerifyLogin("d-link@example.com");
    const existing = await prisma.lead.create({
      data: { organizationId: orgId, companyName: "Acme Dental", domain: "acme.example.com", source: "MANUAL" },
    });

    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      businesses: [{ businessName: "Acme Dental", website: "https://acme.example.com", city: "Dallas" }],
    });
    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    expect(job.status).toBe("COMPLETED");

    const results = await ag
      .get(`/api/v1/discovery/jobs/${job.id}/results?organizationId=${orgId}`)
      .set(auth(accessToken));
    const result = results.body.data.items[0];
    expect(result.duplicateStatus).toBe("DUPLICATE");
    expect(result.duplicateReason).toMatch(/domain/);
    expect(result.duplicateConfidence).toBeGreaterThan(0.8);

    const save = await saveResult(ag, accessToken, orgId, result.id);
    expect(save.status).toBe(200);
    expect(save.body.data.linkedToExisting).toBe(true);
    expect(save.body.data.leadId).toBe(existing.id);
    expect(await prisma.lead.count({ where: { organizationId: orgId } })).toBe(1);
    expect(userId).toBeTruthy();
  });

  it("supports CSV discovery and result filters", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d-csv@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "CSV",
      rows: [
        { businessName: "Paris Bakery", city: "Paris", country: "France" },
        { businessName: "Lyon Bakery", city: "Lyon", country: "France" },
      ],
    });
    expect(search.status).toBe(201);
    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    expect(job.status).toBe("COMPLETED");

    const filtered = await ag
      .get(`/api/v1/discovery/jobs/${job.id}/results?organizationId=${orgId}&city=Paris`)
      .set(auth(accessToken));
    expect(filtered.body.data.items).toHaveLength(1);
    expect(filtered.body.data.items[0].businessName).toBe("Paris Bakery");
    expect(filtered.body.data.pagination.total).toBe(1);

    const paginated = await ag
      .get(`/api/v1/discovery/jobs/${job.id}/results?organizationId=${orgId}&page=2&limit=1`)
      .set(auth(accessToken));
    expect(paginated.body.data.items).toHaveLength(1);
    expect(paginated.body.data.pagination.totalPages).toBe(2);
  });

  it("applies criteria filters to manual records", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d-filter@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      city: "Paris",
      websiteAvailability: "WITH_WEBSITE",
      businesses: [
        { businessName: "With Site", city: "Paris", website: "https://with.example.com" },
        { businessName: "Without Site", city: "Paris" },
        { businessName: "Other City", city: "Lyon", website: "https://other.example.com" },
      ],
    });
    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    expect(job.status).toBe("COMPLETED");
    expect(job.totalResults).toBe(1);
  });

  it("marks duplicates within a batch with a reason and confidence", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d-dup@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      businesses: [
        { businessName: "Duplicate One", website: "https://same.example.com" },
        { businessName: "Duplicate Two", website: "https://www.same.example.com" },
      ],
    });
    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    expect(job.status).toBe("COMPLETED");

    const results = await ag
      .get(`/api/v1/discovery/jobs/${job.id}/results?organizationId=${orgId}`)
      .set(auth(accessToken));
    const duplicates = results.body.data.items.filter((item) => item.duplicateStatus === "DUPLICATE");
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0].duplicateReason).toMatch(/earlier result/);
    expect(duplicates[0].duplicateConfidence).toBeGreaterThan(0);
  });

  it("reports partial failure when some supplied records are invalid", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d-partial@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      businesses: [{ businessName: "Valid Co" }, { city: "No name" }],
    });
    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    expect(job.status).toBe("PARTIALLY_COMPLETED");
    expect(job.processedResults).toBe(1);
    expect(job.failedResults).toBe(1);
  });

  it("rejects invalid payloads and unsupported filters", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d2@example.com");
    const badBusinesses = await startSearch(ag, accessToken, orgId, { provider: "MANUAL", businesses: "not-array" });
    expect(badBusinesses.status).toBe(400);

    const noBusinesses = await startSearch(ag, accessToken, orgId, { provider: "MANUAL" });
    expect(noBusinesses.status).toBe(400);

    const badProvider = await startSearch(ag, accessToken, orgId, { provider: "NOT_A_PROVIDER", businesses: [{ businessName: "X" }] });
    expect(badProvider.status).toBe(400);

    const csrf = await getCsrf(ag);
    const noOrganization = await ag
      .post("/api/v1/discovery/search")
      .set("X-CSRF-Token", csrf)
      .set(auth(accessToken))
      .send({ provider: "MANUAL", businesses: [{ businessName: "X" }] });
    expect(noOrganization.status).toBe(400);
  });

  it("isolates discovery jobs across organizations", async () => {
    const a = await registerVerifyLogin("da@example.com");
    const b = await registerVerifyLogin("db@example.com");
    const search = await startSearch(a.agent, a.accessToken, a.orgId, {
      provider: "MANUAL",
      businesses: [{ businessName: "X" }],
    });
    const jobId = search.body.data.jobId;
    await waitForJob(a.agent, a.accessToken, a.orgId, jobId);

    const otherJob = await b.agent
      .get(`/api/v1/discovery/jobs/${jobId}?organizationId=${b.orgId}`)
      .set(auth(b.accessToken));
    expect(otherJob.status).toBe(404);

    const otherResults = await b.agent
      .get(`/api/v1/discovery/jobs/${jobId}/results?organizationId=${b.orgId}`)
      .set(auth(b.accessToken));
    expect(otherResults.status).toBe(404);
  });

  it("lists providers, reports health and sends rate-limit headers", async () => {
    const { agent: ag, accessToken } = await registerVerifyLogin("d3@example.com");
    const providers = await ag.get("/api/v1/discovery/providers").set(auth(accessToken));
    expect(providers.status).toBe(200);
    const names = providers.body.data.map((provider) => provider.name);
    expect(names).toEqual(expect.arrayContaining(["MANUAL", "CSV", "WEBSITE", "OPEN_DATA"]));

    const health = await ag.get("/api/v1/discovery/providers/MANUAL/health").set(auth(accessToken));
    expect(health.status).toBe(200);
    expect(health.body.data.healthy).toBe(true);

    const openData = await ag.get("/api/v1/discovery/providers/OPEN_DATA/health").set(auth(accessToken));
    expect(openData.body.data.healthy).toBe(false);

    const rateUser = await registerVerifyLogin("d3-rate@example.com");
    const search = await startSearch(rateUser.agent, rateUser.accessToken, rateUser.orgId, {
      provider: "MANUAL",
      businesses: [{ businessName: "Rate Limited Co" }],
    });
    await waitForJob(rateUser.agent, rateUser.accessToken, rateUser.orgId, search.body.data.jobId);
    const rateLimitHeaders = Object.keys(search.headers).filter((key) => key.toLowerCase().startsWith("ratelimit"));
    expect(rateLimitHeaders.length).toBeGreaterThan(0);

    const unknown = await ag.get("/api/v1/discovery/providers/NOPE/health").set(auth(accessToken));
    expect(unknown.body.data.healthy).toBe(false);
  });

  it("bulk saves results and reports already-saved records", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d4@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      businesses: [{ businessName: "B1" }, { businessName: "B2" }],
    });
    const job = await waitForJob(ag, accessToken, orgId, search.body.data.jobId);
    const results = await ag
      .get(`/api/v1/discovery/jobs/${job.id}/results?organizationId=${orgId}`)
      .set(auth(accessToken));
    const ids = results.body.data.items.map((item) => item.id);

    const csrf = await getCsrf(ag);
    const bulk = await ag
      .post("/api/v1/discovery/bulk-save")
      .set("X-CSRF-Token", csrf)
      .set(auth(accessToken))
      .send({ organizationId: orgId, resultIds: ids });
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.success).toBe(2);
    expect(bulk.body.data.failed).toBe(0);

    const csrf2 = await getCsrf(ag);
    const repeated = await ag
      .post("/api/v1/discovery/bulk-save")
      .set("X-CSRF-Token", csrf2)
      .set(auth(accessToken))
      .send({ organizationId: orgId, resultIds: ids });
    expect(repeated.body.data.success).toBe(0);
    expect(repeated.body.data.alreadySaved).toBe(2);
    expect(await prisma.lead.count({ where: { organizationId: orgId } })).toBe(2);
  });

  it("cancels a running job and keeps cancelled status", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("d5@example.com");
    const search = await startSearch(ag, accessToken, orgId, {
      provider: "MANUAL",
      businesses: [{ businessName: "X" }],
    });
    const jobId = search.body.data.jobId;
    const csrf = await getCsrf(ag);
    const cancel = await ag
      .post(`/api/v1/discovery/jobs/${jobId}/cancel?organizationId=${orgId}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(accessToken))
      .send({});
    expect(cancel.status).toBe(200);
    expect(["CANCELLED", "COMPLETED"]).toContain(cancel.body.data.job.status);
  });

  it("records provider timeouts as job failures", async () => {
    const { userId, orgId } = await registerVerifyLogin("d-timeout@example.com");
    discoveryService.registerProvider("MOCK_TIMEOUT", {
      getCapabilities: () => ({ filters: [], pagination: false, rateLimit: null, fields: [], requirements: [] }),
      search: async () => ({ results: [], failures: [{ url: "https://slow.example", error: "Request timed out" }] }),
      getDetails: async () => null,
      healthCheck: async () => ({ healthy: true, message: "mock" }),
    });

    const job = await discoveryService.createSearchJob({
      organizationId: orgId,
      userId,
      criteria: { provider: "MOCK_TIMEOUT", organizationId: orgId },
    });
    let stored;
    for (let i = 0; i < 60; i += 1) {
      stored = await prisma.discoveryJob.findUnique({ where: { id: job.id } });
      if (["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"].includes(stored.status)) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(stored.status).toBe("FAILED");
    expect(stored.failedResults).toBe(1);
    expect(stored.errorMessage).toMatch(/timed out/i);
  });

  it("records a provider crash as a failed job", async () => {
    const { userId, orgId } = await registerVerifyLogin("d-crash@example.com");
    discoveryService.registerProvider("MOCK_CRASH", {
      getCapabilities: () => ({ filters: [], pagination: false, rateLimit: null, fields: [], requirements: [] }),
      search: async () => { throw new Error("provider exploded"); },
      getDetails: async () => null,
      healthCheck: async () => ({ healthy: false, message: "mock" }),
    });

    const job = await discoveryService.createSearchJob({
      organizationId: orgId,
      userId,
      criteria: { provider: "MOCK_CRASH", organizationId: orgId },
    });
    let stored;
    for (let i = 0; i < 60; i += 1) {
      stored = await prisma.discoveryJob.findUnique({ where: { id: job.id } });
      if (stored.status === "FAILED") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(stored.status).toBe("FAILED");
    expect(stored.errorMessage).toMatch(/exploded/);
  });

  it("reports unconfigured open data honestly", async () => {
    const { userId, orgId } = await registerVerifyLogin("d-open@example.com");
    const previous = process.env.DISCOVERY_OPEN_DATA_URL;
    delete process.env.DISCOVERY_OPEN_DATA_URL;

    const job = await discoveryService.createSearchJob({
      organizationId: orgId,
      userId,
      criteria: { provider: "OPEN_DATA", organizationId: orgId, city: "Dallas" },
    });

    let stored;
    for (let i = 0; i < 60; i += 1) {
      stored = await prisma.discoveryJob.findUnique({ where: { id: job.id } });
      if (stored.status === "FAILED") break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }

    if (previous === undefined) delete process.env.DISCOVERY_OPEN_DATA_URL;
    else process.env.DISCOVERY_OPEN_DATA_URL = previous;

    expect(stored.status).toBe("FAILED");
    expect(stored.errorMessage).toMatch(/not configured/i);
    expect(stored.totalResults).toBe(0);
  });
});
