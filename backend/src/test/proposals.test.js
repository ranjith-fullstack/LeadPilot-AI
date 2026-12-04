const request = require("supertest");
const crypto = require("crypto");
const app = require("../app");
const prisma = require("../lib/prisma");
const ollama = require("../modules/scoring/providers/ollama.provider");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() { return request.agent(app); }
async function getCsrf(ag) { const res = await ag.get("/api/v1/auth/csrf"); return res.body.data.csrfToken; }
const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function registerVerifyLogin(email) {
  const ag = agent();
  let csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({ firstName: "T", lastName: "U", email, password: "StrongPassword123!", acceptTerms: true });
  const vtoken = reg.body.data.verificationToken;
  const agv = agent();
  csrf = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrf).send({ token: vtoken });
  const ag2 = agent();
  csrf = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf).send({ email, password: "StrongPassword123!" });
  const csrf2 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf2).set(auth(login.body.data.accessToken)).send({ name: "Proposal Org" });
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, orgId: org.body.data.organization.id };
}

async function postJson(ag, token, path, body) {
  const csrf = await getCsrf(ag);
  return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {});
}
async function putJson(ag, token, path, body) {
  const csrf = await getCsrf(ag);
  return ag.put(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {});
}

function fakeResponse(payload) { return { ok: true, status: 200, json: async () => payload }; }

let owner;
beforeEach(async () => {
  ollama.setOllamaOptionsForTests({ baseUrl: "http://127.0.0.1:1", timeoutMs: 250 });
  owner = await registerVerifyLogin("proposal-owner@example.com");
});
afterEach(() => { ollama.resetOllamaForTests(); });

async function createProposal(overrides = {}) {
  const res = await postJson(owner.agent, owner.accessToken, "/api/v1/proposals", {
    organizationId: owner.orgId,
    title: "Website Redesign Proposal",
    type: "WEBSITE_REDESIGN",
    customerName: "Jane Buyer",
    customerCompany: "Acme Corp",
    customerEmail: "jane@acme.example",
    projectDescription: "Redesign company website",
    currency: "USD",
    items: [
      { name: "Design", quantity: 2, unit: "day", unitPrice: 500, discountPercent: 10, taxPercent: 20 },
      { name: "Development", quantity: 1, unit: "project", unitPrice: 1000, discountPercent: 0, taxPercent: 20 },
    ],
    ...overrides,
  });
  return res;
}

describe("Proposals", () => {
  it("creates a proposal and calculates pricing on backend", async () => {
    const res = await createProposal();
    expect(res.status).toBe(201);
    const p = res.body.data.proposal;
    expect(p.proposalNumber).toMatch(/^PROP-\d{4}-/);
    expect(p.status).toBe("DRAFT");
    // Design: 2*500=1000, discount 10%=100, taxable 900, tax 20%=180, total 1080
    // Dev: 1000, tax 20%=200, total 1200. Grand 2280
    expect(Number(p.subtotal)).toBe(2000);
    expect(Number(p.discountTotal)).toBe(100);
    expect(Number(p.taxTotal)).toBe(380);
    expect(Number(p.grandTotal)).toBe(2280);
  });

  it("ignores frontend totals and recalculates on update", async () => {
    const created = await createProposal();
    const id = created.body.data.proposal.id;
    const res = await putJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}`, {
      organizationId: owner.orgId,
      title: "Updated",
      subtotal: 99999,
      grandTotal: 1,
      items: [{ name: "Service", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 10 }],
    });
    expect(res.status).toBe(200);
    expect(Number(res.body.data.proposal.subtotal)).toBe(100);
    expect(Number(res.body.data.proposal.taxTotal)).toBe(10);
    expect(Number(res.body.data.proposal.grandTotal)).toBe(110);
  });

  it("handles discount and tax calculations safely", async () => {
    const res = await createProposal({
      items: [{ name: "Precision", quantity: 3, unitPrice: 19.99, discountPercent: 12.5, taxPercent: 7.25 }],
    });
    expect(res.status).toBe(201);
    const item = res.body.data.proposal.items[0];
    expect(Number(item.lineSubtotal)).toBe(59.97);
    expect(Number(item.lineDiscount)).toBe(7.5);
    expect(Number(item.lineTax)).toBe(3.8);
    expect(Number(item.lineTotal)).toBe(56.27);
  });

  it("generates AI draft when Ollama returns valid JSON", async () => {
    ollama.setOllamaOptionsForTests({ baseUrl: "http://ollama.test", timeoutMs: 1000 });
    ollama.setFetchForTests(async (url) => {
      if (String(url).includes("/api/tags")) return fakeResponse({ models: [] });
      return fakeResponse({ response: JSON.stringify({
        executiveSummary: "A clear redesign plan.",
        requirements: ["Modern UI"],
        solution: "Phased redesign.",
        scope: ["Design", "Build"],
        deliverables: ["Figma", "Code"],
        technicalArchitecture: "React frontend.",
        milestones: [{ name: "Discovery", description: "Confirm goals", target: "Week 1" }],
        timeline: [{ phase: "Phase 1", duration: "2 weeks", details: "Design" }],
        pricingExplanation: "Based on quotation.",
        expectedOutcomes: ["Better conversion"],
        assumptions: ["Client provides assets"],
        exclusions: ["No copywriting"],
        termsAndConditions: ["50% upfront"],
        missingDetails: ["Final brand guidelines [To be confirmed]"]
      }) });
    });
    const created = await createProposal();
    const id = created.body.data.proposal.id;
    const res = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/generate-ai`, { organizationId: owner.orgId, prompt: "Focus on redesign" });
    expect(res.status).toBe(200);
    expect(res.body.data.aiAvailable).toBe(true);
    expect(res.body.data.proposal.sections.find((s) => s.key === "executive_summary")?.content).toContain("redesign plan");
    expect(res.body.data.missingDetails[0]).toMatch(/To be confirmed/);
  });

  it("falls back when AI is unavailable", async () => {
    const created = await createProposal({ requirements: null, projectDescription: "" });
    const id = created.body.data.proposal.id;
    const res = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/generate-ai`, { organizationId: owner.orgId });
    expect(res.status).toBe(200);
    expect(res.body.data.aiAvailable).toBe(false);
    expect(res.body.data.provider).toBe("FALLBACK");
    expect(res.body.data.missingDetails.length).toBeGreaterThan(0);
  });

  it("requires approval before sharing and supports revocation/expiry", async () => {
    const created = await createProposal();
    const id = created.body.data.proposal.id;
    const shareBefore = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/share`, { organizationId: owner.orgId });
    expect(shareBefore.status).toBe(409);

    const approved = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/approve`, { organizationId: owner.orgId });
    expect(approved.status).toBe(200);
    expect(approved.body.data.proposal.status).toBe("APPROVED");

    const shared = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/share`, { organizationId: owner.orgId, expiresInDays: 7 });
    expect(shared.status).toBe(200);
    expect(shared.body.data.share.token).toBeTruthy();
    const token = shared.body.data.share.token;

    const publicView = await request(app).get(`/api/v1/proposals/public/${token}`);
    expect(publicView.status).toBe(200);
    expect(publicView.body.data.proposal.id).toBe(id);

    const revoked = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/revoke-link`, { organizationId: owner.orgId });
    expect(revoked.status).toBe(200);
    const afterRevoke = await request(app).get(`/api/v1/proposals/public/${token}`);
    expect(afterRevoke.status).toBe(410);

    const shared2 = await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/share`, { organizationId: owner.orgId, expiresInDays: 7 });
    const token2 = shared2.body.data.share.token;
    const hash = crypto.createHash("sha256").update(token2).digest("hex");
    await prisma.proposalShareLink.update({ where: { tokenHash: hash }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await request(app).get(`/api/v1/proposals/public/${token2}`);
    expect(expired.status).toBe(410);
  });

  it("exports a PDF", async () => {
    const created = await createProposal();
    const id = created.body.data.proposal.id;
    const csrf = await getCsrf(owner.agent);
    const res = await owner.agent.post(`/api/v1/proposals/${id}/export-pdf?organizationId=${owner.orgId}`).set("X-CSRF-Token", csrf).set(auth(owner.accessToken)).send({ organizationId: owner.orgId });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/pdf/);
    expect(res.body.length).toBeGreaterThan(1000);
  });

  it("enforces tenant isolation and unauthorized access", async () => {
    const created = await createProposal();
    const id = created.body.data.proposal.id;

    const unauth = await request(app).get(`/api/v1/proposals/${id}?organizationId=${owner.orgId}`);
    expect(unauth.status).toBe(401);

    const other = await registerVerifyLogin("proposal-other@example.com");
    const cross = await other.agent.get(`/api/v1/proposals/${id}?organizationId=${other.orgId}`).set(auth(other.accessToken));
    expect(cross.status).toBe(404);

    const crossUpdate = await putJson(other.agent, other.accessToken, `/api/v1/proposals/${id}`, { organizationId: other.orgId, title: "Hacked" });
    expect(crossUpdate.status).toBe(404);
  });

  it("lists proposals and records activities", async () => {
    const created = await createProposal();
    const id = created.body.data.proposal.id;
    await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${id}/approve`, { organizationId: owner.orgId });
    const list = await owner.agent.get(`/api/v1/proposals?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(list.status).toBe(200);
    expect(list.body.data.items.length).toBe(1);
    const activities = await owner.agent.get(`/api/v1/proposals/${id}/activities?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(activities.status).toBe(200);
    expect(activities.body.data.items.some((a) => a.type === "CREATED")).toBe(true);
    expect(activities.body.data.items.some((a) => a.type === "APPROVED")).toBe(true);
  });
});
