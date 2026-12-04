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

async function createLead(ag, token, orgId) {
  const csrf = await getCsrf(ag);
  const response = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set(auth(token)).send({ organizationId: orgId, companyName: "Campaign Lead", email: "lead@example.com" });
  return response.body.data.lead;
}

let owner;
let lead;
let campaignId;

beforeEach(async () => {
  owner = await registerVerifyLogin("campaign-owner@example.com");
  lead = await createLead(owner.agent, owner.accessToken, owner.orgId);
});

describe("campaign management", () => {
  it("creates a campaign", async () => {
    const response = await postJson(owner.agent, owner.accessToken, "/api/v1/campaigns", {
      organizationId: owner.orgId,
      name: "Test campaign",
      type: "GENERAL_B2B",
    });
    expect(response.status).toBe(201);
    campaignId = response.body.data.campaign.id;
    expect(response.body.data.campaign.status).toBe("DRAFT");
  });

  it("adds and detects duplicate recipients", async () => {
    const created = await postJson(owner.agent, owner.accessToken, "/api/v1/campaigns", {
      organizationId: owner.orgId,
      name: "Recipient campaign",
    });
    const id = created.body.data.campaign.id;
    const first = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/recipients`, {
      organizationId: owner.orgId,
      leadIds: [lead.id],
    });
    expect(first.status).toBe(200);
    expect(first.body.data.created).toBe(1);
    const second = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/recipients`, {
      organizationId: owner.orgId,
      leadIds: [lead.id],
    });
    expect(second.status).toBe(200);
    expect(second.body.data.created).toBe(0);
    expect(second.body.data.skipped.some((item) => item.reason === "duplicate")).toBe(true);
  });

  it("approves, schedules, pauses, resumes and cancels", async () => {
    const created = await postJson(owner.agent, owner.accessToken, "/api/v1/campaigns", {
      organizationId: owner.orgId,
      name: "Lifecycle campaign",
    });
    const id = created.body.data.campaign.id;
    await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/recipients`, {
      organizationId: owner.orgId,
      leadIds: [lead.id],
    });
    const approve = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/approve`, {
      organizationId: owner.orgId,
    });
    expect(approve.status).toBe(200);
    expect(approve.body.data.campaign.status).toBe("APPROVED");

    const schedule = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/schedule`, {
      organizationId: owner.orgId,
      startDate: "2026-12-10",
      startTime: "09:00",
      timezone: "UTC",
    });
    expect(schedule.status).toBe(200);
    expect(schedule.body.data.campaign.status).toBe("SCHEDULED");

    const pause = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/pause`, { organizationId: owner.orgId });
    expect(pause.status).toBe(200);
    expect(pause.body.data.campaign.status).toBe("PAUSED");

    const resume = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/resume`, { organizationId: owner.orgId });
    expect(resume.status).toBe(200);
    expect(resume.body.data.campaign.status).toBe("SCHEDULED");

    const cancel = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/cancel`, { organizationId: owner.orgId });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.campaign.status).toBe("CANCELLED");
  });

  it("previews recipients", async () => {
    const created = await postJson(owner.agent, owner.accessToken, "/api/v1/campaigns", {
      organizationId: owner.orgId,
      name: "Preview campaign",
    });
    const id = created.body.data.campaign.id;
    await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/recipients`, {
      organizationId: owner.orgId,
      leadIds: [lead.id],
    });
    const response = await postJson(owner.agent, owner.accessToken, `/api/v1/campaigns/${id}/preview`, { organizationId: owner.orgId });
    expect(response.status).toBe(200);
    expect(response.body.data.recipientCount).toBe(1);
  });
});
