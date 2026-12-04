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
  owner = await registerVerifyLogin("emaildelivery-owner@example.com");
});

describe("email delivery", () => {
  it("requires authentication", async () => {
    const response = await agent().get(`/api/v1/email/jobs?organizationId=${owner.orgId}`);
    expect(response.status).toBe(401);
  });

  it("creates local simulated jobs", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/email/queue", {
      organizationId: owner.orgId,
      recipients: [{ email: "person@example.com" }],
      subject: "Hello",
      textBody: "Body",
    });
    expect(response.status).toBe(201);
    expect(response.body.data.queued).toBe(1);

    const { processDueJobs } = require("../modules/emailDelivery/emailDelivery.service");
    const results = await processDueJobs({ limit: 10 });
    expect(results.length).toBeGreaterThan(0);

    const list = await owner.agent.get(`/api/v1/email/jobs?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(list.status).toBe(200);
    const job = list.body.data.items[0];
    expect(job.status).toBe("SENT");
    expect(job.providerMessageId).toBeTruthy();
  });

  it("suppresses suppressed recipients", async () => {
    await postJson(owner.agent, owner.accessToken, "/api/v1/email/suppression", {
      organizationId: owner.orgId,
      email: "blocked@example.com",
      reason: "MANUAL",
    });
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/email/queue", {
      organizationId: owner.orgId,
      recipients: [{ email: "blocked@example.com" }],
      subject: "Hello",
      textBody: "Body",
    });
    expect(response.status).toBe(201);
    expect(response.body.data.suppressed).toBe(1);
  });

  it("masks provider secrets", async () => {
    const create = await postJson(owner.agent, owner.accessToken, "/api/v1/email/providers", {
      organizationId: owner.orgId,
      name: "SMTP",
      type: "SMTP",
      secret: "super-secret-value",
    });
    expect(create.status).toBe(201);
    expect(create.body.data.provider.secret).not.toBe("super-secret-value");
    const list = await owner.agent.get(`/api/v1/email/providers?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.providers[0].secret).not.toBe("super-secret-value");
    expect(list.body.data.providers[0].hasSecret).toBe(true);
  });

  it("prevents duplicate webhooks", async () => {
    const eventId = `evt-dup-${Date.now()}`;
    const payload = { eventId, messageId: null, event: "delivered" };
    const first = await owner.agent.post("/api/v1/email/webhooks/local").send(payload);
    expect(first.status).toBe(200);
    const second = await owner.agent.post("/api/v1/email/webhooks/local").send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);
  });

  it("rejects invalid webhook signatures when secret is configured", async () => {
    const previous = process.env.EMAIL_WEBHOOK_SECRET;
    process.env.EMAIL_WEBHOOK_SECRET = "test-secret";
    try {
      const response = await owner.agent
        .post("/api/v1/email/webhooks/local")
        .set("X-Webhook-Signature", "bad")
        .send({ eventId: `evt-sig-${Date.now()}`, event: "delivered" });
      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe("INVALID_SIGNATURE");
    } finally {
      process.env.EMAIL_WEBHOOK_SECRET = previous;
    }
  });

  it("creates unsubscribe records", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/email/unsubscribe", {
      organizationId: owner.orgId,
      email: "person@example.com",
      reason: "user_request",
    });
    expect(response.status).toBe(201);
    expect(response.body.data.unsubscribe.token).toBeTruthy();
  });

  it("retries failed jobs", async () => {
    const create = await postJson(owner.agent, owner.accessToken, "/api/v1/email/providers", {
      organizationId: owner.orgId,
      name: "Bad SMTP",
      type: "SMTP",
      host: "127.0.0.1",
      port: 1,
    });
    const providerId = create.body.data.provider.id;
    const queued = await postJson(owner.agent, owner.accessToken, "/api/v1/email/queue", {
      organizationId: owner.orgId,
      providerConfigId: providerId,
      recipients: [{ email: "person@example.com" }],
      subject: "Hello",
      textBody: "Body",
    });
    expect(queued.status).toBe(201);
    const { processDueJobs } = require("../modules/emailDelivery/emailDelivery.service");
    await processDueJobs({ limit: 10 });
    const list = await owner.agent.get(`/api/v1/email/jobs?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    const jobWithError = list.body.data.items.find((item) => item.lastError);
    expect(jobWithError).toBeTruthy();
    const retry = await postJson(owner.agent, owner.accessToken, `/api/v1/email/jobs/${jobWithError.id}/retry`, { organizationId: owner.orgId });
    expect(retry.status).toBe(200);
    expect(retry.body.data.job.status).toBe("QUEUED");
  });
});
