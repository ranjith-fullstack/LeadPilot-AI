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

function agent() { return request.agent(app); }
async function getCsrf(ag) { const r = await ag.get("/api/v1/auth/csrf"); return r.body.data.csrfToken; }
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
  // create org
  const csrf3 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${login.body.data.accessToken}`).send({ name: "Org" });
  const orgId = org.body.data.organization.id;
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, orgId };
}

describe("leads", () => {
  afterEach(async () => {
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
    await prisma.session.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.emailVerificationToken.deleteMany();
    await prisma.user.deleteMany();
  });
  afterAll(async () => { await prisma.$disconnect(); await pool.end(); });

  it("creates and lists leads", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l1@example.com");
    const csrf = await getCsrf(ag);
    const create = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "Acme", email: "a@acme.com", status: "NEW" });
    expect(create.status).toBe(201);
    const leadId = create.body.data.lead.id;
    const list = await ag.get(`/api/v1/leads?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.items.length).toBe(1);
    // get
    const get = await ag.get(`/api/v1/leads/${leadId}?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(get.status).toBe(200);
    // update
    const csrf2 = await getCsrf(ag);
    const upd = await ag.patch(`/api/v1/leads/${leadId}`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, status: "CONTACTED" });
    expect(upd.status).toBe(200);
    expect(upd.body.data.lead.status).toBe("CONTACTED");
  });

  it("soft delete and restore", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l2@example.com");
    const csrf = await getCsrf(ag);
    const create = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "Beta" });
    const leadId = create.body.data.lead.id;
    const csrf2 = await getCsrf(ag);
    const del = await ag.delete(`/api/v1/leads/${leadId}?organizationId=${orgId}`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${accessToken}`);
    expect(del.status).toBe(200);
    const list = await ag.get(`/api/v1/leads?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(list.body.data.items.length).toBe(0);
    const csrf3 = await getCsrf(ag);
    const rest = await ag.post(`/api/v1/leads/${leadId}/restore?organizationId=${orgId}`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${accessToken}`);
    expect(rest.status).toBe(200);
    const list2 = await ag.get(`/api/v1/leads?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(list2.body.data.items.length).toBe(1);
  });

  it("notes CRUD", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l3@example.com");
    const csrf = await getCsrf(ag);
    const create = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "Gamma" });
    const leadId = create.body.data.lead.id;
    const csrf2 = await getCsrf(ag);
    const note = await ag.post(`/api/v1/leads/${leadId}/notes?organizationId=${orgId}`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${accessToken}`).send({ content: "Hello" });
    expect(note.status).toBe(201);
    const list = await ag.get(`/api/v1/leads/${leadId}/notes?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(list.body.data.length).toBe(1);
    const csrf3 = await getCsrf(ag);
    const del = await ag.delete(`/api/v1/leads/${leadId}/notes/${note.body.data.note.id}?organizationId=${orgId}`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${accessToken}`);
    expect(del.status).toBe(200);
  });

  it("tags CRUD and assignment", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l4@example.com");
    const csrf = await getCsrf(ag);
    const tag = await ag.post("/api/v1/leads/tags?organizationId=" + orgId).set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ name: "Hot" });
    expect(tag.status).toBe(201);
    const tagId = tag.body.data.tag.id;
    const create = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "Delta" });
    const leadId = create.body.data.lead.id;
    const csrf2 = await getCsrf(ag);
    const assign = await ag.post(`/api/v1/leads/${leadId}/tags/${tagId}?organizationId=${orgId}`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${accessToken}`);
    expect(assign.status).toBe(200);
    const listTags = await ag.get(`/api/v1/leads/tags?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(listTags.body.data.length).toBe(1);
  });

  it("duplicate detection", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l5@example.com");
    const csrf = await getCsrf(ag);
    await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "DupCo", email: "dup@dup.com", city: "Dallas" });
    const dup = await ag.get(`/api/v1/leads/duplicates?organizationId=${orgId}&email=dup@dup.com&companyName=DupCo&city=Dallas`).set("Authorization", `Bearer ${accessToken}`);
    expect(dup.status).toBe(200);
    expect(dup.body.data.length).toBeGreaterThan(0);
  });

  it("bulk status", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l6@example.com");
    const csrf = await getCsrf(ag);
    const c1 = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "E1" });
    const c2 = await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "E2" });
    const csrf2 = await getCsrf(ag);
    const bulk = await ag.post("/api/v1/leads/bulk/status").set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, leadIds: [c1.body.data.lead.id, c2.body.data.lead.id], status: "QUALIFIED" });
    expect(bulk.status).toBe(200);
    expect(bulk.body.data.success).toBe(2);
  });

  it("import preview and commit", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l7@example.com");
    const csrf = await getCsrf(ag);
    const preview = await ag.post("/api/v1/leads/import/preview").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, rows: [{ companyName: "ImportCo", email: "i@import.com" }, { companyName: "" }] });
    expect(preview.status).toBe(200);
    expect(preview.body.data.validRows).toBe(1);
    expect(preview.body.data.invalidRows).toBe(1);
    const csrf2 = await getCsrf(ag);
    const commit = await ag.post("/api/v1/leads/import/commit").set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, rows: [{ companyName: "ImportCo", email: "i@import.com" }] });
    expect(commit.status).toBe(200);
    expect(commit.body.data.successfulRows).toBe(1);
  });

  it("export csv", async () => {
    const { agent: ag, accessToken, orgId } = await registerVerifyLogin("l8@example.com");
    const csrf = await getCsrf(ag);
    await ag.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${accessToken}`).send({ organizationId: orgId, companyName: "ExportCo" });
    const res = await ag.get(`/api/v1/leads/export?organizationId=${orgId}`).set("Authorization", `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.text).toContain("ExportCo");
  });

  it("cross-tenant isolation", async () => {
    const a = await registerVerifyLogin("la@example.com");
    const b = await registerVerifyLogin("lb@example.com");
    const csrf = await getCsrf(a.agent);
    const create = await a.agent.post("/api/v1/leads").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${a.accessToken}`).send({ organizationId: a.orgId, companyName: "SecretCo" });
    const leadId = create.body.data.lead.id;
    const get = await b.agent.get(`/api/v1/leads/${leadId}`).set("Authorization", `Bearer ${b.accessToken}`);
    expect(get.status).toBe(403);
  });
});
