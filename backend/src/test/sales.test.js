const request = require("supertest");
const app = require("../app");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() { return request.agent(app); }
async function getCsrf(ag) { const r = await ag.get("/api/v1/auth/csrf"); return r.body.data.csrfToken; }
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function registerVerifyLogin(email) {
  const ag = agent();
  const csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({ firstName: "T", lastName: "U", email, password: "StrongPassword123!", acceptTerms: true });
  const vtoken = reg.body.data.verificationToken;
  const agv = agent();
  const csrfv = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrfv).send({ token: vtoken });
  const ag2 = agent();
  const csrf2 = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf2).send({ email, password: "StrongPassword123!" });
  const csrf3 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf3).set(auth(login.body.data.accessToken)).send({ name: "Org" });
  return { agent: ag2, accessToken: login.body.data.accessToken, orgId: org.body.data.organization.id };
}

async function postJson(ag, token, path, body) {
  const csrf = await getCsrf(ag);
  return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {});
}

let owner;

beforeEach(async () => {
  owner = await registerVerifyLogin("sales-owner@example.com");
});

describe("sales pipeline", () => {
  it("creates default pipeline", async () => {
    const response = await owner.agent.get(`/api/v1/pipelines?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(response.status).toBe(200);
    expect(response.body.data.items.length).toBeGreaterThan(0);
  });

  it("creates and moves a deal", async () => {
    const pipelines = await owner.agent.get(`/api/v1/pipelines?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    const pipeline = pipelines.body.data.items[0];
    const stage = pipeline.stages[0];
    const nextStage = pipeline.stages[1];
    const dealResponse = await postJson(owner.agent, owner.accessToken, "/api/v1/deals", {
      organizationId: owner.orgId,
      pipelineId: pipeline.id,
      stageId: stage.id,
      name: "Test deal",
      value: 1000,
    });
    expect(dealResponse.status).toBe(201);
    const dealId = dealResponse.body.data.deal.id;
    const move = await postJson(owner.agent, owner.accessToken, `/api/v1/deals/${dealId}/move`, {
      organizationId: owner.orgId,
      stageId: nextStage.id,
    });
    expect(move.status).toBe(200);
    expect(move.body.data.deal.stageId).toBe(nextStage.id);
    const activities = await owner.agent.get(`/api/v1/deals/${dealId}/activities?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(activities.status).toBe(200);
    expect(activities.body.data.items.length).toBeGreaterThan(0);
  });

  it("creates tasks and analytics", async () => {
    const pipelines = await owner.agent.get(`/api/v1/pipelines?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    const pipeline = pipelines.body.data.items[0];
    const stage = pipeline.stages[0];
    const dealResponse = await postJson(owner.agent, owner.accessToken, "/api/v1/deals", {
      organizationId: owner.orgId,
      pipelineId: pipeline.id,
      stageId: stage.id,
      name: "Analytics deal",
      value: 500,
    });
    const dealId = dealResponse.body.data.deal.id;
    const task = await postJson(owner.agent, owner.accessToken, "/api/v1/tasks", {
      organizationId: owner.orgId,
      dealId,
      title: "Follow up",
      type: "FOLLOW_UP",
    });
    expect(task.status).toBe(201);
    const analytics = await owner.agent.get(`/api/v1/sales/analytics?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.totalDeals).toBeGreaterThan(0);
  });
});
