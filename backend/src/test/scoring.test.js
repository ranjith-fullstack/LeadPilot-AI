const request = require("supertest");
const app = require("../app");
require("dotenv").config();
process.env.NODE_ENV = "test";

const { setFetchForTests, resetOllamaForTests } = require("../modules/scoring/providers/ollama.provider");

function agent() {
  return request.agent(app);
}

async function getCsrf(ag) {
  const r = await ag.get("/api/v1/auth/csrf");
  return r.body.data.csrfToken;
}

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

async function postJson(ag, token, path, body) {
  const csrf = await getCsrf(ag);
  return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {});
}

async function getJson(ag, token, path) {
  return ag.get(path).set(auth(token));
}

async function createLead(ag, token, orgId, payload) {
  const csrf = await getCsrf(ag);
  const response = await ag
    .post("/api/v1/leads")
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({ organizationId: orgId, companyName: "Acme Scoring", ...payload });
  return response.body.data.lead;
}

let owner;
let otherOwner;
let lead;

beforeEach(async () => {
  setFetchForTests(async () => {
    throw new Error("ollama unavailable");
  });
  owner = await registerVerifyLogin("scoring-owner@example.com");
  otherOwner = await registerVerifyLogin("scoring-other@example.com");
  lead = await createLead(owner.agent, owner.accessToken, owner.orgId, {
    industry: "SaaS",
    companySize: "51-200",
    email: "buyer@acme.com",
    website: "https://acme.com",
    country: "United States",
  });
  await postJson(owner.agent, owner.accessToken, `/api/v1/scoring/leads/${lead.id}/score`, {
    organizationId: owner.orgId,
    useAi: false,
  });
});

afterAll(() => {
  resetOllamaForTests();
});

describe("scoring auth and validation", () => {
  it("requires authentication", async () => {
    const response = await agent().get(`/api/v1/scoring/leads/${lead.id}?organizationId=${owner.orgId}`);
    expect(response.status).toBe(401);
  });

  it("returns 404 for an invalid lead id", async () => {
    const response = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/00000000-0000-0000-0000-000000000000?organizationId=${owner.orgId}`,
    );
    expect(response.status).toBe(404);
  });

  it("enforces cross-tenant isolation", async () => {
    const response = await getJson(
      otherOwner.agent,
      otherOwner.accessToken,
      `/api/v1/scoring/leads/${lead.id}?organizationId=${otherOwner.orgId}`,
    );
    expect([403, 404]).toContain(response.status);
  });
});

describe("single lead scoring", () => {
  it("scores a lead and returns a valid result", async () => {
    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/scoring/leads/${lead.id}/score`, {
      organizationId: owner.orgId,
      useAi: true,
    });
    expect([200, 201]).toContain(response.status);
    const score = response.body.data.score;
    expect(score.totalScore).toBeGreaterThanOrEqual(0);
    expect(score.totalScore).toBeLessThanOrEqual(100);
    expect(score.category).toBeTruthy();
    expect(score.factors.length).toBe(10);
    expect(score.aiAvailable).toBe(false);
    expect(score.scoringMethod).toBe("RULE_BASED");
    expect(score.analysis.source).toBe("RULE_BASED");
  });

  it("returns the latest score", async () => {
    const response = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/${lead.id}?organizationId=${owner.orgId}`,
    );
    expect(response.status).toBe(200);
    expect(response.body.data.found).toBe(true);
    expect(response.body.data.score.factors.length).toBe(10);
  });

  it("deduplicates an identical scoring request", async () => {
    const before = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/${lead.id}?organizationId=${owner.orgId}`,
    );
    const runsBefore = before.body.data.score
      ? await getJson(owner.agent, owner.accessToken, `/api/v1/scoring/leads/${lead.id}/history?organizationId=${owner.orgId}`)
      : null;
    const beforeCount = runsBefore ? runsBefore.body.data.pagination.total : 0;

    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/scoring/leads/${lead.id}/score`, {
      organizationId: owner.orgId,
      useAi: false,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.deduplicated).toBe(true);

    const after = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/${lead.id}/history?organizationId=${owner.orgId}`,
    );
    expect(after.body.data.pagination.total).toBe(beforeCount);
  });

  it("forces a rescore and creates a new run", async () => {
    const before = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/${lead.id}/history?organizationId=${owner.orgId}`,
    );
    const beforeCount = before.body.data.pagination.total;

    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/scoring/leads/${lead.id}/score`, {
      organizationId: owner.orgId,
      force: true,
      useAi: false,
    });
    expect([200, 201]).toContain(response.status);
    expect(response.body.data.deduplicated).toBe(false);

    const after = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/${lead.id}/history?organizationId=${owner.orgId}`,
    );
    expect(after.body.data.pagination.total).toBe(beforeCount + 1);
  });

  it("marks a score outdated when a lead field changes", async () => {
    const csrf = await getCsrf(owner.agent);
    await owner.agent
      .patch(`/api/v1/leads/${lead.id}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken))
      .send({ organizationId: owner.orgId, industry: "Finance" });

    const response = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads/${lead.id}?organizationId=${owner.orgId}`,
    );
    expect(response.body.data.score.isOutdated).toBe(true);
  });
});

describe("bulk scoring", () => {
  it("scores multiple leads", async () => {
    const lead2 = await createLead(owner.agent, owner.accessToken, owner.orgId, {
      companyName: "Beta",
      industry: "Healthcare",
    });
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/scoring/bulk", {
      organizationId: owner.orgId,
      leadIds: [lead.id, lead2.id],
      useAi: false,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.total).toBe(2);
    expect(response.body.data.scored + response.body.data.deduplicated).toBeGreaterThanOrEqual(1);
  });
});

describe("configuration", () => {
  it("reads configuration for any member", async () => {
    const response = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/configuration?organizationId=${owner.orgId}`,
    );
    expect(response.status).toBe(200);
    expect(response.body.data.configuration.weights.industryRelevance).toBe(15);
  });

  it("rejects invalid weights", async () => {
    const csrf = await getCsrf(owner.agent);
    const response = await owner.agent
      .put("/api/v1/scoring/configuration")
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken))
      .send({
        organizationId: owner.orgId,
        weights: { ...require("../modules/scoring/scoring.constants").DEFAULT_WEIGHTS, industryRelevance: 20 },
      });
    expect(response.status).toBe(400);
  });

  it("updates configuration via PUT as admin", async () => {
    const constants = require("../modules/scoring/scoring.constants");
    const weights = { ...constants.DEFAULT_WEIGHTS, industryRelevance: 20, websiteQuality: 5 };
    const csrf = await getCsrf(owner.agent);
    const response = await owner.agent
      .put("/api/v1/scoring/configuration")
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken))
      .send({ organizationId: owner.orgId, weights, autoRescore: false, preferAi: false });
    expect(response.status).toBe(200);
    expect(response.body.data.configuration.weights.industryRelevance).toBe(20);
    expect(response.body.data.configuration.autoRescore).toBe(false);
  });
});

describe("statistics and ranking", () => {
  it("returns statistics with category counts", async () => {
    const response = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/statistics?organizationId=${owner.orgId}`,
    );
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.totalLeads).toBeGreaterThan(0);
    expect(data.scoredLeads).toBeGreaterThan(0);
    expect(data.averageScore).not.toBeNull();
    expect(data.distribution).toHaveLength(5);
  });

  it("lists ranked scores", async () => {
    const response = await getJson(
      owner.agent,
      owner.accessToken,
      `/api/v1/scoring/leads?organizationId=${owner.orgId}&limit=10`,
    );
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data.items)).toBe(true);
    expect(response.body.data.items.length).toBeGreaterThan(0);
  });
});
