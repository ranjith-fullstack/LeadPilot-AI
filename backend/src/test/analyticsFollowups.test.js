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

async function getJson(ag, token, path) {
  return ag.get(path).set(auth(token));
}

let owner;

beforeEach(async () => {
  owner = await registerVerifyLogin("analytics-owner@example.com");
});

describe("analytics and follow-ups", () => {
  it("returns analytics overview", async () => {
    const response = await getJson(owner.agent, owner.accessToken, `/api/v1/analytics/overview?organizationId=${owner.orgId}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveProperty("deliveryRate");
  });

  it("creates and deletes a follow-up rule", async () => {
    const create = await postJson(owner.agent, owner.accessToken, "/api/v1/followups/rules", {
      organizationId: owner.orgId,
      name: "Test rule",
      delayDays: 2,
    });
    expect(create.status).toBe(201);
    const ruleId = create.body.data.rule.id;
    const csrf = await getCsrf(owner.agent);
    const remove = await owner.agent
      .delete(`/api/v1/followups/rules/${ruleId}?organizationId=${owner.orgId}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken));
    expect(remove.status).toBe(200);
  });

  it("records lead engagement", async () => {
    const csrf = await getCsrf(owner.agent);
    const lead = await owner.agent
      .post("/api/v1/leads")
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken))
      .send({ organizationId: owner.orgId, companyName: "Engagement Lead", email: "lead@example.com" });
    const leadId = lead.body.data.lead.id;
    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/leads/${leadId}/engagement`, {
      organizationId: owner.orgId,
      type: "MANUAL_REPLY",
    });
    expect(response.status).toBe(201);
  });
});
