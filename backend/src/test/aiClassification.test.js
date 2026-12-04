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
let messageId;

beforeEach(async () => {
  owner = await registerVerifyLogin("aiclass-owner@example.com");
  const mailbox = await postJson(owner.agent, owner.accessToken, "/api/v1/inbox/mailboxes", {
    organizationId: owner.orgId,
    name: "Support",
    emailAddress: "support@example.com",
  });
  await postJson(owner.agent, owner.accessToken, `/api/v1/inbox/mailboxes/${mailbox.body.data.mailbox.id}/sync`, { organizationId: owner.orgId });
  const conversations = await owner.agent.get(`/api/v1/inbox/conversations?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
  messageId = conversations.body.data.items[0].messages[0].id;
});

describe("ai reply classification", () => {
  it("classifies a message with rule-based fallback", async () => {
    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/ai-classification/messages/${messageId}`, { organizationId: owner.orgId, useAi: false });
    expect(response.status).toBe(201);
    expect(response.body.data.classification.category).toBeTruthy();
    expect(response.body.data.method).toBe("RULE_BASED");
  });

  it("prevents duplicate classification", async () => {
    await postJson(owner.agent, owner.accessToken, `/api/v1/ai-classification/messages/${messageId}`, { organizationId: owner.orgId, useAi: false });
    const second = await postJson(owner.agent, owner.accessToken, `/api/v1/ai-classification/messages/${messageId}`, { organizationId: owner.orgId, useAi: false });
    expect(second.status).toBe(201);
    expect(second.body.data.duplicate).toBe(true);
  });

  it("returns classification statistics", async () => {
    await postJson(owner.agent, owner.accessToken, `/api/v1/ai-classification/messages/${messageId}`, { organizationId: owner.orgId, useAi: false });
    const response = await owner.agent.get(`/api/v1/ai-classification/statistics?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(response.status).toBe(200);
    expect(response.body.data.total).toBeGreaterThan(0);
  });
});
