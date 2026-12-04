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

async function createLead(ag, token, orgId) {
  const csrf = await getCsrf(ag);
  const response = await ag
    .post("/api/v1/leads")
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({ organizationId: orgId, companyName: "Acme Email", industry: "SaaS", email: "buyer@acme.com" });
  return response.body.data.lead;
}

let owner;
let lead;

beforeEach(async () => {
  setFetchForTests(async () => {
    throw new Error("ollama unavailable");
  });
  owner = await registerVerifyLogin("aiemail-owner@example.com");
  lead = await createLead(owner.agent, owner.accessToken, owner.orgId);
});

afterEach(() => {
  resetOllamaForTests();
});

describe("ai email auth and validation", () => {
  it("requires authentication", async () => {
    const response = await agent().get(`/api/v1/ai-email/drafts?organizationId=${owner.orgId}`);
    expect(response.status).toBe(401);
  });

  it("rejects missing organization", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/generate", {});
    expect(response.status).toBe(400);
  });

  it("rejects empty bulk lead list", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/generate-bulk", {
      organizationId: owner.orgId,
      leadIds: [],
    });
    expect(response.status).toBe(400);
  });
});

describe("generation", () => {
  it("generates three rule-based variations", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/generate", {
      organizationId: owner.orgId,
      leadId: lead.id,
      useAi: true,
    });
    expect(response.status).toBe(201);
    expect(response.body.data.variations).toHaveLength(3);
    expect(response.body.data.method).toBe("RULE_BASED");
    expect(response.body.data.aiAvailable).toBe(false);
    expect(response.body.data.drafts).toHaveLength(3);
  });

  it("updates a draft", async () => {
    const generated = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/generate", {
      organizationId: owner.orgId,
      leadId: lead.id,
      useAi: false,
    });
    const draftId = generated.body.data.drafts[0].id;
    const csrf = await getCsrf(owner.agent);
    const response = await owner.agent
      .put(`/api/v1/ai-email/drafts/${draftId}?organizationId=${owner.orgId}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken))
      .send({ organizationId: owner.orgId, subject: "Updated subject", body: "Updated body with enough characters to pass validation." });
    expect(response.status).toBe(200);
    expect(response.body.data.draft.subject).toBe("Updated subject");
  });

  it("deletes a draft", async () => {
    const generated = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/generate", {
      organizationId: owner.orgId,
      leadId: lead.id,
      useAi: false,
    });
    const draftId = generated.body.data.drafts[0].id;
    const csrf = await getCsrf(owner.agent);
    const response = await owner.agent
      .delete(`/api/v1/ai-email/drafts/${draftId}?organizationId=${owner.orgId}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken));
    expect(response.status).toBe(200);
    expect(response.body.data.deleted).toBe(true);
  });

  it("creates and lists templates", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/templates", {
      organizationId: owner.orgId,
      name: "Intro template",
      subject: "Hello",
      body: "This is a template body with enough content.",
    });
    expect(response.status).toBe(201);
    const list = await getJson(owner.agent, owner.accessToken, `/api/v1/ai-email/templates?organizationId=${owner.orgId}`);
    expect(list.status).toBe(200);
    expect(list.body.data.items.length).toBeGreaterThan(0);
  });

  it("gets and updates settings", async () => {
    const get = await getJson(owner.agent, owner.accessToken, `/api/v1/ai-email/settings?organizationId=${owner.orgId}`);
    expect(get.status).toBe(200);
    const csrf = await getCsrf(owner.agent);
    const update = await owner.agent
      .put(`/api/v1/ai-email/settings?organizationId=${owner.orgId}`)
      .set("X-CSRF-Token", csrf)
      .set(auth(owner.accessToken))
      .send({ organizationId: owner.orgId, defaultTone: "FRIENDLY", senderIdentity: "Jane" });
    expect(update.status).toBe(200);
    expect(update.body.data.settings.defaultTone).toBe("FRIENDLY");
  });

  it("generates bulk emails", async () => {
    const lead2 = await createLead(owner.agent, owner.accessToken, owner.orgId);
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/ai-email/generate-bulk", {
      organizationId: owner.orgId,
      leadIds: [lead.id, lead2.id],
      useAi: false,
    });
    expect(response.status).toBe(200);
    expect(response.body.data.generated).toBe(2);
    expect(response.body.data.failed).toBe(0);
  });
});
