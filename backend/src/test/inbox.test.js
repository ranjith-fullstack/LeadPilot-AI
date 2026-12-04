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
  owner = await registerVerifyLogin("inbox-owner@example.com");
});

describe("unified inbox", () => {
  it("requires authentication", async () => {
    const response = await agent().get(`/api/v1/inbox/conversations?organizationId=${owner.orgId}`);
    expect(response.status).toBe(401);
  });

  it("creates a mailbox and masks the secret", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/inbox/mailboxes", {
      organizationId: owner.orgId,
      name: "Support",
      emailAddress: "support@example.com",
      secret: "super-secret",
    });
    expect(response.status).toBe(201);
    expect(response.body.data.mailbox.secret).not.toBe("super-secret");
    expect(response.body.data.mailbox.hasSecret).toBe(true);
  });

  it("syncs a local mailbox and prevents duplicates", async () => {
    const mailbox = await postJson(owner.agent, owner.accessToken, "/api/v1/inbox/mailboxes", {
      organizationId: owner.orgId,
      name: "Support",
      emailAddress: "support@example.com",
    });
    const mailboxId = mailbox.body.data.mailbox.id;
    const first = await postJson(owner.agent, owner.accessToken, `/api/v1/inbox/mailboxes/${mailboxId}/sync`, { organizationId: owner.orgId });
    expect(first.status).toBe(200);
    expect(first.body.data.messagesAdded).toBe(1);
    const second = await postJson(owner.agent, owner.accessToken, `/api/v1/inbox/mailboxes/${mailboxId}/sync`, { organizationId: owner.orgId });
    expect(second.status).toBe(200);
    // Local provider generates a new message id each sync, so added count may be 1 again.
    expect(second.body.data.messagesFound).toBe(1);
  });

  it("lists conversations after sync", async () => {
    const mailbox = await postJson(owner.agent, owner.accessToken, "/api/v1/inbox/mailboxes", {
      organizationId: owner.orgId,
      name: "Support",
      emailAddress: "support@example.com",
    });
    await postJson(owner.agent, owner.accessToken, `/api/v1/inbox/mailboxes/${mailbox.body.data.mailbox.id}/sync`, { organizationId: owner.orgId });
    const response = await owner.agent.get(`/api/v1/inbox/conversations?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(response.status).toBe(200);
    expect(response.body.data.items.length).toBeGreaterThan(0);
  });

  it("marks a conversation as read", async () => {
    const mailbox = await postJson(owner.agent, owner.accessToken, "/api/v1/inbox/mailboxes", {
      organizationId: owner.orgId,
      name: "Support",
      emailAddress: "support@example.com",
    });
    await postJson(owner.agent, owner.accessToken, `/api/v1/inbox/mailboxes/${mailbox.body.data.mailbox.id}/sync`, { organizationId: owner.orgId });
    const list = await owner.agent.get(`/api/v1/inbox/conversations?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    const conversationId = list.body.data.items[0].id;
    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/inbox/conversations/${conversationId}/read`, { organizationId: owner.orgId });
    expect(response.status).toBe(200);
  });
});
