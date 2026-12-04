const request = require("supertest");
const app = require("../app");
const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");

require("dotenv").config();
process.env.NODE_ENV = "test";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function agent() { return request.agent(app); }

async function getCsrf(ag) {
  const res = await ag.get("/api/v1/auth/csrf");
  return res.body.data.csrfToken;
}

async function registerVerifyLogin(email, password = "StrongPassword123!") {
  const ag = agent();
  const csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({
    firstName: "Test", lastName: "User", email, password, acceptTerms: true,
  });
  const vtoken = reg.body.data.verificationToken;
  const agv = agent();
  const csrfv = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrfv).send({ token: vtoken });
  const ag2 = agent();
  const csrf2 = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf2).send({ email, password });
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, email };
}

describe("organizations", () => {
  afterEach(async () => {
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

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it("creates organization and owner membership", async () => {
    const john = await registerVerifyLogin("john@example.com");
    const csrf = await getCsrf(john.agent);
    const res = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "ABC Technologies" });
    expect(res.status).toBe(201);
    expect(res.body.data.organization.name).toBe("ABC Technologies");
    const list = await john.agent.get("/api/v1/organizations").set("Authorization", `Bearer ${john.accessToken}`);
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBe(1);
  });

  it("tenant isolation: other user cannot access org", async () => {
    const john = await registerVerifyLogin("john2@example.com");
    const sarah = await registerVerifyLogin("sarah2@example.com");
    const csrf = await getCsrf(john.agent);
    const res = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgX" });
    const orgId = res.body.data.organization.id;
    const get = await sarah.agent.get(`/api/v1/organizations/${orgId}`).set("Authorization", `Bearer ${sarah.accessToken}`);
    expect(get.status).toBe(403);
  });

  it("invitation flow and acceptance", async () => {
    const john = await registerVerifyLogin("john3@example.com");
    const sarah = await registerVerifyLogin("sarah3@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgY" });
    const orgId = orgRes.body.data.organization.id;

    const csrf2 = await getCsrf(john.agent);
    const invRes = await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "sarah3@example.com", role: "MANAGER" });
    expect(invRes.status).toBe(201);
    const token = invRes.body.data.invitationToken;
    expect(token).toBeTruthy();

    // Sarah accepts
    const invGet = await sarah.agent.get(`/api/v1/invitations/${token}`);
    expect(invGet.status).toBe(200);
    const csrf3 = await getCsrf(sarah.agent);
    const accept = await sarah.agent.post(`/api/v1/invitations/${token}/accept`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${sarah.accessToken}`).send({});
    expect(accept.status).toBe(200);

    // Sarah can now access org
    const get = await sarah.agent.get(`/api/v1/organizations/${orgId}`).set("Authorization", `Bearer ${sarah.accessToken}`);
    expect(get.status).toBe(200);

    // John changes Sarah's role
    const members = await john.agent.get(`/api/v1/organizations/${orgId}/members`).set("Authorization", `Bearer ${john.accessToken}`);
    const sarahMembership = members.body.data.find((m) => m.userId === sarah.userId);
    const csrf4 = await getCsrf(john.agent);
    const change = await john.agent.patch(`/api/v1/organizations/${orgId}/members/${sarahMembership.id}`).set("X-CSRF-Token", csrf4).set("Authorization", `Bearer ${john.accessToken}`).send({ role: "MEMBER" });
    expect(change.status).toBe(200);

    // Remove Sarah
    const csrf5 = await getCsrf(john.agent);
    const remove = await john.agent.delete(`/api/v1/organizations/${orgId}/members/${sarahMembership.id}`).set("X-CSRF-Token", csrf5).set("Authorization", `Bearer ${john.accessToken}`);
    expect(remove.status).toBe(200);

    // Sarah loses access
    const get2 = await sarah.agent.get(`/api/v1/organizations/${orgId}`).set("Authorization", `Bearer ${sarah.accessToken}`);
    expect(get2.status).toBe(403);
  });

  it("prevents duplicate pending invitation", async () => {
    const john = await registerVerifyLogin("john4@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgZ" });
    const orgId = orgRes.body.data.organization.id;
    const csrf2 = await getCsrf(john.agent);
    await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "x@example.com", role: "MEMBER" });
    const csrf3 = await getCsrf(john.agent);
    const dup = await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "x@example.com", role: "MEMBER" });
    expect(dup.status).toBe(409);
  });

  it("prevents removing last owner", async () => {
    const john = await registerVerifyLogin("john5@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgOwner" });
    const orgId = orgRes.body.data.organization.id;
    const members = await john.agent.get(`/api/v1/organizations/${orgId}/members`).set("Authorization", `Bearer ${john.accessToken}`);
    const ownerMembership = members.body.data.find((m) => m.role === "OWNER");
    const csrf2 = await getCsrf(john.agent);
    const remove = await john.agent.delete(`/api/v1/organizations/${orgId}/members/${ownerMembership.id}`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`);
    expect(remove.status).toBe(400);
  });

  it("prevents privilege escalation (member cannot promote self)", async () => {
    const john = await registerVerifyLogin("john6@example.com");
    const sarah = await registerVerifyLogin("sarah6@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgPerm" });
    const orgId = orgRes.body.data.organization.id;
    // invite sarah as member
    const csrf2 = await getCsrf(john.agent);
    const invRes = await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "sarah6@example.com", role: "MEMBER" });
    const token = invRes.body.data.invitationToken;
    const csrf3 = await getCsrf(sarah.agent);
    await sarah.agent.post(`/api/v1/invitations/${token}/accept`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${sarah.accessToken}`).send({});
    const members = await john.agent.get(`/api/v1/organizations/${orgId}/members`).set("Authorization", `Bearer ${john.accessToken}`);
    const sarahMembership = members.body.data.find((m) => m.userId === sarah.userId);
    // sarah tries to promote herself
    const csrf4 = await getCsrf(sarah.agent);
    const change = await sarah.agent.patch(`/api/v1/organizations/${orgId}/members/${sarahMembership.id}`).set("X-CSRF-Token", csrf4).set("Authorization", `Bearer ${sarah.accessToken}`).send({ role: "ADMIN" });
    expect(change.status).toBe(403);
  });

  it("transfers ownership", async () => {
    const john = await registerVerifyLogin("john7@example.com");
    const sarah = await registerVerifyLogin("sarah7@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgTransfer" });
    const orgId = orgRes.body.data.organization.id;
    const csrf2 = await getCsrf(john.agent);
    const invRes = await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "sarah7@example.com", role: "ADMIN" });
    const token = invRes.body.data.invitationToken;
    const csrf3 = await getCsrf(sarah.agent);
    await sarah.agent.post(`/api/v1/invitations/${token}/accept`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${sarah.accessToken}`).send({});
    const members = await john.agent.get(`/api/v1/organizations/${orgId}/members`).set("Authorization", `Bearer ${john.accessToken}`);
    const sarahMembership = members.body.data.find((m) => m.userId === sarah.userId);
    const csrf4 = await getCsrf(john.agent);
    const transfer = await john.agent.post(`/api/v1/organizations/${orgId}/transfer-ownership`).set("X-CSRF-Token", csrf4).set("Authorization", `Bearer ${john.accessToken}`).send({ membershipId: sarahMembership.id });
    expect(transfer.status).toBe(200);
    const members2 = await john.agent.get(`/api/v1/organizations/${orgId}/members`).set("Authorization", `Bearer ${john.accessToken}`);
    const newOwner = members2.body.data.find((m) => m.userId === sarah.userId);
    expect(newOwner.role).toBe("OWNER");
  });

  it("viewer cannot update org settings", async () => {
    const john = await registerVerifyLogin("john8@example.com");
    const sarah = await registerVerifyLogin("sarah8@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgViewer" });
    const orgId = orgRes.body.data.organization.id;
    const csrf2 = await getCsrf(john.agent);
    const invRes = await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "sarah8@example.com", role: "VIEWER" });
    const token = invRes.body.data.invitationToken;
    const csrf3 = await getCsrf(sarah.agent);
    await sarah.agent.post(`/api/v1/invitations/${token}/accept`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${sarah.accessToken}`).send({});
    const csrf4 = await getCsrf(sarah.agent);
    const upd = await sarah.agent.patch(`/api/v1/organizations/${orgId}/settings`).set("X-CSRF-Token", csrf4).set("Authorization", `Bearer ${sarah.accessToken}`).send({ defaultLeadStatus: "X" });
    expect(upd.status).toBe(403);
  });

  it("decline invitation", async () => {
    const john = await registerVerifyLogin("john9@example.com");
    const sarah = await registerVerifyLogin("sarah9@example.com");
    const csrf = await getCsrf(john.agent);
    const orgRes = await john.agent.post("/api/v1/organizations").set("X-CSRF-Token", csrf).set("Authorization", `Bearer ${john.accessToken}`).send({ name: "OrgDecline" });
    const orgId = orgRes.body.data.organization.id;
    const csrf2 = await getCsrf(john.agent);
    const invRes = await john.agent.post(`/api/v1/organizations/${orgId}/invitations`).set("X-CSRF-Token", csrf2).set("Authorization", `Bearer ${john.accessToken}`).send({ email: "sarah9@example.com", role: "MEMBER" });
    const token = invRes.body.data.invitationToken;
    const csrf3 = await getCsrf(sarah.agent);
    const dec = await sarah.agent.post(`/api/v1/invitations/${token}/decline`).set("X-CSRF-Token", csrf3).set("Authorization", `Bearer ${sarah.accessToken}`).send({});
    expect(dec.status).toBe(200);
  });
});
