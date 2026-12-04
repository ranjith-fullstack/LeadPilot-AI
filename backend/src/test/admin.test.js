const request = require("supertest");
const app = require("../app");
const prisma = require("../lib/prisma");
const mfa = require("../services/mfa.service");
require("dotenv").config();

process.env.NODE_ENV = "test";
process.env.HEALTH_SKIP_EXTERNAL = "true";
process.env.SUPER_ADMIN_EMAILS = "superadmin-module23@example.com";

const SUPER_EMAIL = "superadmin-module23@example.com";
const PASSWORD = "StrongPassword123!";

function agent() {
  return request.agent(app);
}
async function getCsrf(ag) {
  const res = await ag.get("/api/v1/auth/csrf");
  return res.body.data.csrfToken;
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });
async function post(ag, token, path, body, headers = {}) {
  const csrf = await getCsrf(ag);
  return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).set(headers).send(body || {});
}
async function put(ag, token, path, body, headers = {}) {
  const csrf = await getCsrf(ag);
  return ag.put(path).set("X-CSRF-Token", csrf).set(auth(token)).set(headers).send(body || {});
}
async function patch(ag, token, path, body, headers = {}) {
  const csrf = await getCsrf(ag);
  return ag.patch(path).set("X-CSRF-Token", csrf).set(auth(token)).set(headers).send(body || {});
}
async function del(ag, token, path, headers = {}) {
  const csrf = await getCsrf(ag);
  return ag.delete(path).set("X-CSRF-Token", csrf).set(auth(token)).set(headers);
}
async function get(ag, token, path, headers = {}) {
  return ag.get(path).set(auth(token)).set(headers);
}
function orgHeader(id) {
  return { "x-organization-id": id };
}
function uniqueSuffix() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function registerVerifyLogin(email, password = PASSWORD) {
  const ag = agent();
  let csrf = await getCsrf(ag);
  const reg = await ag
    .post("/api/v1/auth/register")
    .set("X-CSRF-Token", csrf)
    .send({ firstName: "Test", lastName: "User", email, password, acceptTerms: true });
  const vtoken = reg.body.data.verificationToken;
  const agv = agent();
  csrf = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrf).send({ token: vtoken });
  const ag2 = agent();
  csrf = await getCsrf(ag2);
  const login = await ag2
    .post("/api/v1/auth/login")
    .set("X-CSRF-Token", csrf)
    .send({ email, password });
  return {
    agent: ag2,
    accessToken: login.body.data.accessToken,
    userId: login.body.data.user.id,
    email,
    user: login.body.data.user,
  };
}

async function createOrgViaApi(user, name) {
  const res = await post(user.agent, user.accessToken, "/api/v1/organizations", { name });
  return res.body.data.organization;
}

async function addMember(owner, orgId, user, role) {
  const invite = await post(
    owner.agent,
    owner.accessToken,
    "/api/organization/invitations",
    { email: user.email, role },
    orgHeader(orgId),
  );
  const token = invite.body.data.invitationToken;
  await post(user.agent, user.accessToken, `/api/v1/invitations/${token}/accept`, {});
  const members = await get(owner.agent, owner.accessToken, "/api/organization/members", orgHeader(orgId));
  return members.body.data.find((member) => member.user.id === user.userId);
}

describe("Multi-tenant SaaS administration - Module 23", () => {
  it("blocks unauthenticated and non-super-admin platform access", async () => {
    const anonymous = await agent().get("/api/admin/dashboard");
    expect(anonymous.status).toBe(401);

    const normal = await registerVerifyLogin(`member-${uniqueSuffix()}@example.com`);
    const denied = await get(normal.agent, normal.accessToken, "/api/admin/dashboard");
    expect(denied.status).toBe(403);
    expect(denied.body.errors?.[0]?.code).toBe("SUPER_ADMIN_REQUIRED");
  });

  it("promotes the bootstrap super admin and returns dashboard metrics", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    expect(superAdmin.user.isSuperAdmin).toBe(true);

    const dashboard = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/dashboard");
    expect(dashboard.status).toBe(200);
    const data = dashboard.body.data;
    expect(data.organizations.total).toBeGreaterThanOrEqual(1);
    expect(data.users.total).toBeGreaterThanOrEqual(1);
    expect(typeof data.revenue.mrr).toBe("number");
    expect(typeof data.revenue.arr).toBe("number");
    expect(data.revenue.note).toMatch(/exclude test/i);
    expect(typeof data.platformErrors).toBe("number");
    expect(data.usage.leads).toBeGreaterThanOrEqual(0);
  });

  it("creates an organization for an existing owner and returns its details", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const owner = await registerVerifyLogin(`owner-${uniqueSuffix()}@example.com`);
    const name = `Acme ${uniqueSuffix()}`;

    const created = await post(superAdmin.agent, superAdmin.accessToken, "/api/admin/organizations", {
      name,
      ownerEmail: owner.email,
    });
    expect(created.status).toBe(201);
    const org = created.body.data.organization;
    expect(org.name).toBe(name);
    expect(org.owner.email).toBe(owner.email);

    const detail = await get(superAdmin.agent, superAdmin.accessToken, `/api/admin/organizations/${org.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.members).toHaveLength(1);
    expect(detail.body.data.members[0].role).toBe("OWNER");

    const list = await get(superAdmin.agent, superAdmin.accessToken, `/api/admin/organizations?search=${encodeURIComponent(name.split(" ")[0])}`);
    expect(list.status).toBe(200);
    expect(list.body.data.organizations.some((row) => row.id === org.id)).toBe(true);
    expect(list.body.data.meta.page).toBe(1);
  });

  it("suspends and reactivates an organization, blocking tenant access", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const owner = await registerVerifyLogin(`suspend-owner-${uniqueSuffix()}@example.com`);
    const created = await post(superAdmin.agent, superAdmin.accessToken, "/api/admin/organizations", {
      name: `Suspendable ${uniqueSuffix()}`,
      ownerEmail: owner.email,
    });
    const orgId = created.body.data.organization.id;

    const before = await get(owner.agent, owner.accessToken, "/api/organization/members", orgHeader(orgId));
    expect(before.status).toBe(200);

    const suspended = await post(superAdmin.agent, superAdmin.accessToken, `/api/admin/organizations/${orgId}/suspend`, { reason: "Fraud review" });
    expect(suspended.status).toBe(200);

    const blocked = await get(owner.agent, owner.accessToken, "/api/organization/members", orgHeader(orgId));
    expect(blocked.status).toBe(403);
    expect(blocked.body.errors?.[0]?.code).toBe("ORGANIZATION_SUSPENDED");

    const legacyBlocked = await get(owner.agent, owner.accessToken, `/api/v1/organizations/${orgId}/members`);
    expect(legacyBlocked.status).toBe(403);

    const reactivated = await post(superAdmin.agent, superAdmin.accessToken, `/api/admin/organizations/${orgId}/reactivate`, {});
    expect(reactivated.status).toBe(200);

    const allowed = await get(owner.agent, owner.accessToken, "/api/organization/members", orgHeader(orgId));
    expect(allowed.status).toBe(200);
  });

  it("prevents cross-tenant member access", async () => {
    const ownerA = await registerVerifyLogin(`tenant-a-${uniqueSuffix()}@example.com`);
    const ownerB = await registerVerifyLogin(`tenant-b-${uniqueSuffix()}@example.com`);
    const orgA = await createOrgViaApi(ownerA, `Tenant A ${uniqueSuffix()}`);
    const orgB = await createOrgViaApi(ownerB, `Tenant B ${uniqueSuffix()}`);

    const attempt = await get(ownerA.agent, ownerA.accessToken, "/api/organization/members", orgHeader(orgB.id));
    expect(attempt.status).toBe(403);

    const legacy = await get(ownerA.agent, ownerA.accessToken, `/api/v1/organizations/${orgB.id}/members`);
    expect(legacy.status).toBe(403);

    const own = await get(ownerA.agent, ownerA.accessToken, "/api/organization/members", orgHeader(orgA.id));
    expect(own.status).toBe(200);
  });

  it("supports invitations, role changes, deactivation, reactivation and removal", async () => {
    const owner = await registerVerifyLogin(`team-owner-${uniqueSuffix()}@example.com`);
    const invitee = await registerVerifyLogin(`team-member-${uniqueSuffix()}@example.com`);
    const org = await createOrgViaApi(owner, `Team Org ${uniqueSuffix()}`);

    const membership = await addMember(owner, org.id, invitee, "MEMBER");
    expect(membership).toBeTruthy();
    expect(membership.role).toBe("MEMBER");

    const changed = await put(
      owner.agent,
      owner.accessToken,
      `/api/organization/members/${membership.id}/role`,
      { role: "MANAGER" },
      orgHeader(org.id),
    );
    expect(changed.status).toBe(200);
    expect(changed.body.data.membership.role).toBe("MANAGER");

    const deactivated = await post(
      owner.agent,
      owner.accessToken,
      `/api/organization/members/${membership.id}/deactivate`,
      { reason: "Left company" },
      orgHeader(org.id),
    );
    expect(deactivated.status).toBe(200);

    const blocked = await get(invitee.agent, invitee.accessToken, "/api/organization/members", orgHeader(org.id));
    expect(blocked.status).toBe(403);

    const reactivated = await post(
      owner.agent,
      owner.accessToken,
      `/api/organization/members/${membership.id}/reactivate`,
      {},
      orgHeader(org.id),
    );
    expect(reactivated.status).toBe(200);

    const allowed = await get(invitee.agent, invitee.accessToken, "/api/organization/members", orgHeader(org.id));
    expect(allowed.status).toBe(200);

    const removed = await del(owner.agent, owner.accessToken, `/api/organization/members/${membership.id}`, orgHeader(org.id));
    expect(removed.status).toBe(200);
  });

  it("prevents organization admins from escalating privileges", async () => {
    const owner = await registerVerifyLogin(`esc-owner-${uniqueSuffix()}@example.com`);
    const admin = await registerVerifyLogin(`esc-admin-${uniqueSuffix()}@example.com`);
    const member = await registerVerifyLogin(`esc-member-${uniqueSuffix()}@example.com`);
    const org = await createOrgViaApi(owner, `Escalation Org ${uniqueSuffix()}`);
    const adminMembership = await addMember(owner, org.id, admin, "ADMIN");
    const memberMembership = await addMember(owner, org.id, member, "MEMBER");

    // Admin cannot modify the owner (equal/higher rank).
    const ownerMembers = await get(owner.agent, owner.accessToken, "/api/organization/members", orgHeader(org.id));
    const ownerMembership = ownerMembers.body.data.find((m) => m.role === "OWNER");
    const attackOwner = await put(
      admin.agent,
      admin.accessToken,
      `/api/organization/members/${ownerMembership.id}/role`,
      { role: "VIEWER" },
      orgHeader(org.id),
    );
    expect(attackOwner.status).toBe(403);

    // Admin cannot grant ADMIN (equal rank) to another member.
    const attackPeer = await put(
      admin.agent,
      admin.accessToken,
      `/api/organization/members/${memberMembership.id}/role`,
      { role: "ADMIN" },
      orgHeader(org.id),
    );
    expect(attackPeer.status).toBe(403);

    // Admin cannot promote themselves to OWNER.
    const selfPromote = await put(
      admin.agent,
      admin.accessToken,
      `/api/organization/members/${adminMembership.id}/role`,
      { role: "OWNER" },
      orgHeader(org.id),
    );
    expect(selfPromote.status).toBe(403);

    // A manager lacks MEMBERS_UPDATE_ROLE entirely.
    const promotion = await put(
      owner.agent,
      owner.accessToken,
      `/api/organization/members/${memberMembership.id}/role`,
      { role: "MANAGER" },
      orgHeader(org.id),
    );
    expect(promotion.status).toBe(200);
    const managerAttempt = await put(
      member.agent,
      member.accessToken,
      `/api/organization/members/${adminMembership.id}/role`,
      { role: "VIEWER" },
      orgHeader(org.id),
    );
    expect(managerAttempt.status).toBe(403);
  });

  it("blocks suspended user accounts from authenticating or using sessions", async () => {
    const user = await registerVerifyLogin(`suspended-${uniqueSuffix()}@example.com`);
    await prisma.user.update({ where: { id: user.userId }, data: { status: "SUSPENDED" } });

    const ag = agent();
    const csrf = await getCsrf(ag);
    const login = await ag.post("/api/v1/auth/login").set("X-CSRF-Token", csrf).send({ email: user.email, password: PASSWORD });
    expect(login.status).toBe(403);
    expect(login.body.errors?.[0]?.code || login.body.message).toBeTruthy();

    const denied = await get(user.agent, user.accessToken, "/api/v1/organizations");
    expect(denied.status).toBe(403);
  });

  it("lets super admins create and update plans with limits and features", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const code = `MOD23_${uniqueSuffix()}`.toUpperCase();

    const created = await post(superAdmin.agent, superAdmin.accessToken, "/api/admin/plans", {
      code,
      name: "Module 23 Plan",
      monthlyPrice: 50,
      annualPrice: 500,
      trialDays: 14,
      maxLeads: 100,
      maxUsers: 5,
      features: [
        { key: "workflow_automation", label: "Workflow automation" },
        { key: "api_access", label: "API access" },
      ],
    });
    expect(created.status).toBe(201);
    const plan = created.body.data.plan;
    expect(plan.limits.leads).toBe(100);
    expect(plan.features.map((f) => f.key)).toContain("workflow_automation");

    const updated = await put(superAdmin.agent, superAdmin.accessToken, `/api/admin/plans/${plan.id}`, {
      monthlyPrice: 60,
      maxLeads: 200,
      isActive: false,
      features: [{ key: "advanced_analytics", label: "Advanced analytics" }],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.plan.limits.leads).toBe(200);
    expect(updated.body.data.plan.isActive).toBe(false);
    expect(updated.body.data.plan.features.map((f) => f.key)).toEqual(["advanced_analytics"]);

    const adminPlans = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/plans");
    expect(adminPlans.body.data.plans.some((row) => row.id === plan.id && row.isActive === false)).toBe(true);

    const publicPlans = await agent().get("/api/billing/plans");
    expect(publicPlans.body.data.plans.some((row) => row.id === plan.id)).toBe(false);

    await put(superAdmin.agent, superAdmin.accessToken, `/api/admin/plans/${plan.id}`, { isActive: true });
  });

  it("lists users and subscriptions without exposing sensitive fields", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const owner = await registerVerifyLogin(`list-owner-${uniqueSuffix()}@example.com`);
    const created = await post(superAdmin.agent, superAdmin.accessToken, "/api/admin/organizations", {
      name: `List Org ${uniqueSuffix()}`,
      ownerEmail: owner.email,
      planCode: "FREE",
    });
    const orgId = created.body.data.organization.id;

    const users = await get(superAdmin.agent, superAdmin.accessToken, `/api/admin/users?search=${encodeURIComponent(owner.email)}`);
    expect(users.status).toBe(200);
    expect(users.body.data.users.some((u) => u.email === owner.email)).toBe(true);
    const serialized = JSON.stringify(users.body);
    expect(serialized).not.toMatch(/passwordHash|password_hash|mfaSecret|mfa_secret/);

    const subs = await get(superAdmin.agent, superAdmin.accessToken, `/api/admin/subscriptions?search=${encodeURIComponent("List Org")}`);
    expect(subs.status).toBe(200);
    expect(subs.body.data.subscriptions.some((s) => s.organization.id === orgId)).toBe(true);
    expect(JSON.stringify(subs.body)).not.toMatch(/passwordHash|mfaSecret/);

    const roles = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/roles");
    expect(roles.status).toBe(200);
    expect(roles.body.data.roles.find((r) => r.key === "OWNER").label).toBe("Organization Owner");
    expect(roles.body.data.catalog.length).toBeGreaterThan(0);
  });

  it("returns usage and system health without leaking configuration secrets", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    await prisma.platformHealthEvent.create({
      data: { component: "database", status: "ERROR", message: "Synthetic test failure" },
    });

    const usage = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/usage");
    expect(usage.status).toBe(200);
    expect(Array.isArray(usage.body.data.metrics)).toBe(true);

    const health = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/system-health");
    expect(health.status).toBe(200);
    expect(health.body.data.components.find((c) => c.key === "database")).toBeTruthy();
    expect(health.body.data.components.find((c) => c.key === "api")).toBeTruthy();
    expect(health.body.data.recentErrors.length).toBeGreaterThanOrEqual(1);

    const serialized = JSON.stringify(health.body);
    expect(serialized).not.toMatch(/DATABASE_URL|postgresql:\/\//);
    expect(serialized).not.toMatch(/JWT_SECRET|passwordHash|mfaSecret/);
  });

  it("records platform, organization and login audit history", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const owner = await registerVerifyLogin(`audit-owner-${uniqueSuffix()}@example.com`);
    const created = await post(superAdmin.agent, superAdmin.accessToken, "/api/admin/organizations", {
      name: `Audit Org ${uniqueSuffix()}`,
      ownerEmail: owner.email,
    });
    const orgId = created.body.data.organization.id;
    await post(superAdmin.agent, superAdmin.accessToken, `/api/admin/organizations/${orgId}/suspend`, { reason: "audit test" });
    await post(superAdmin.agent, superAdmin.accessToken, `/api/admin/organizations/${orgId}/reactivate`, {});

    const platform = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/audit-logs");
    expect(platform.status).toBe(200);
    const actions = platform.body.data.logs.map((log) => log.action);
    expect(actions).toEqual(expect.arrayContaining(["ORGANIZATION_CREATED", "ORGANIZATION_SUSPENDED", "ORGANIZATION_REACTIVATED"]));
    expect(JSON.stringify(platform.body)).not.toMatch(/passwordHash|mfaSecret/);

    const orgAudit = await get(
      superAdmin.agent,
      superAdmin.accessToken,
      `/api/admin/audit-logs?scope=organization&organizationId=${orgId}`,
    );
    expect(orgAudit.status).toBe(200);
    expect(orgAudit.body.data.logs.some((log) => log.action === "ORGANIZATION_CREATED_BY_PLATFORM_ADMIN")).toBe(true);

    const logins = await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/audit-logs?type=login");
    expect(logins.status).toBe(200);
    expect(logins.body.data.logs.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(logins.body)).not.toMatch(/passwordHash|mfaSecret/);
  });

  it("supports optional TOTP multi-factor authentication", async () => {
    const user = await registerVerifyLogin(`mfa-${uniqueSuffix()}@example.com`);

    const setup = await post(user.agent, user.accessToken, "/api/v1/auth/mfa/setup", {});
    expect(setup.status).toBe(200);
    const secret = setup.body.data.secret;
    expect(secret).toBeTruthy();
    expect(setup.body.data.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);

    const code = mfa.generateCode(secret);
    const enabled = await post(user.agent, user.accessToken, "/api/v1/auth/mfa/enable", { code });
    expect(enabled.status).toBe(200);

    const noCodeAgent = agent();
    let csrf = await getCsrf(noCodeAgent);
    const noCode = await noCodeAgent.post("/api/v1/auth/login").set("X-CSRF-Token", csrf).send({ email: user.email, password: PASSWORD });
    expect(noCode.status).toBe(401);
    expect(noCode.body.data?.mfaRequired).toBe(true);

    const withCodeAgent = agent();
    csrf = await getCsrf(withCodeAgent);
    const withCode = await withCodeAgent
      .post("/api/v1/auth/login")
      .set("X-CSRF-Token", csrf)
      .send({ email: user.email, password: PASSWORD, mfaCode: mfa.generateCode(secret) });
    expect(withCode.status).toBe(200);

    const disabled = await post(withCodeAgent, withCode.body.data.accessToken, "/api/v1/auth/mfa/disable", { password: PASSWORD });
    expect(disabled.status).toBe(200);
  });

  it("computes commercial MRR excluding test subscriptions", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const before = (await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/dashboard")).body.data.revenue;

    const code = `REV_${uniqueSuffix()}`.toUpperCase();
    const plan = await prisma.subscriptionPlan.create({
      data: { code, name: "Revenue Plan", monthlyPrice: 100, annualPrice: 1000, isActive: true, isPublic: true, sortOrder: 200 },
    });
    const owner = await registerVerifyLogin(`rev-owner-${uniqueSuffix()}@example.com`);
    const org = await createOrgViaApi(owner, `Revenue Org ${uniqueSuffix()}`);
    const now = new Date();
    const end = new Date(now.getTime() + 30 * 86400000);
    await prisma.organizationSubscription.create({
      data: {
        organizationId: org.id,
        planId: plan.id,
        status: "ACTIVE",
        billingInterval: "MONTHLY",
        currency: "USD",
        currentPeriodStart: now,
        currentPeriodEnd: end,
        provider: "manual",
        metadata: { test: true },
      },
    });

    const after = (await get(superAdmin.agent, superAdmin.accessToken, "/api/admin/dashboard")).body.data.revenue;
    expect(after.mrr).toBe(before.mrr); // commercial revenue excludes test subscriptions
    expect(after.estimatedMrr).toBeGreaterThanOrEqual(before.estimatedMrr + 100 - 0.01);
    expect(after.arr).toBe(Math.round(after.mrr * 12 * 100) / 100);
  });

  it("provides global search for organizations and users", async () => {
    const superAdmin = await registerVerifyLogin(SUPER_EMAIL);
    const owner = await registerVerifyLogin(`search-owner-${uniqueSuffix()}@example.com`);
    const name = `Searchable ${uniqueSuffix()}`;
    await post(superAdmin.agent, superAdmin.accessToken, "/api/admin/organizations", { name, ownerEmail: owner.email });

    const orgs = await get(superAdmin.agent, superAdmin.accessToken, `/api/admin/search?q=${encodeURIComponent("Searchable")}`);
    expect(orgs.status).toBe(200);
    expect(orgs.body.data.organizations.length).toBeGreaterThanOrEqual(1);

    const users = await get(superAdmin.agent, superAdmin.accessToken, `/api/admin/search?q=${encodeURIComponent(owner.email)}`);
    expect(users.body.data.users.some((u) => u.email === owner.email)).toBe(true);
  });

  it("returns the permission catalogue for settings pages", async () => {
    const owner = await registerVerifyLogin(`perm-owner-${uniqueSuffix()}@example.com`);
    const org = await createOrgViaApi(owner, `Permissions Org ${uniqueSuffix()}`);

    const res = await get(owner.agent, owner.accessToken, "/api/organization/permissions", orgHeader(org.id));
    expect(res.status).toBe(200);
    expect(res.body.data.currentRole).toBe("OWNER");
    expect(res.body.data.roles.find((r) => r.key === "MARKETING_MANAGER").label).toBe("Marketing Manager");
    expect(res.body.data.permissions).toEqual(expect.arrayContaining(["ORG_UPDATE", "MEMBERS_INVITE"]));
  });
});
