const request = require("supertest");
const app = require("../app");
const prisma = require("../lib/prisma");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() { return request.agent(app); }
async function getCsrf(ag) { const res = await ag.get("/api/v1/auth/csrf"); return res.body.data.csrfToken; }
const auth = (t) => ({ Authorization: `Bearer ${t}` });
async function postJson(ag, token, path, body) { const csrf = await getCsrf(ag); return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {}); }
async function putJson(ag, token, path, body) { const csrf = await getCsrf(ag); return ag.put(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {}); }
async function getJson(ag, token, path) { return ag.get(path).set(auth(token)); }

async function registerVerifyLogin(email) {
  const ag = agent();
  let csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({ firstName: "Bill", lastName: "Owner", email, password: "StrongPassword123!", acceptTerms: true });
  const vtoken = reg.body.data.verificationToken;
  const agv = agent();
  csrf = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrf).send({ token: vtoken });
  const ag2 = agent();
  csrf = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf).send({ email, password: "StrongPassword123!" });
  const csrf2 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf2).set(auth(login.body.data.accessToken)).send({ name: "Billing Org" });
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, orgId: org.body.data.organization.id, email };
}

function uniqueSuffix() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function createTestPlan({ monthlyPrice = 10, maxLeads = 5, maxCampaigns = 5, features = ["workflow_automation", "ai_lead_scoring"] } = {}) {
  const code = `TEST_${uniqueSuffix()}`.toUpperCase();
  return prisma.subscriptionPlan.create({
    data: {
      code,
      name: `Test ${code.slice(-5)}`,
      description: "Test plan",
      monthlyPrice,
      annualPrice: monthlyPrice * 10,
      trialDays: 7,
      maxUsers: 5,
      maxLeads,
      maxCampaigns,
      maxAiGenerations: 10,
      maxApiRequests: 100,
      maxWorkflowExecutions: 10,
      maxEmailDeliveries: 100,
      maxStorageMb: 100,
      sortOrder: 90,
      isActive: true,
      isPublic: true,
      features: { create: features.map((key, i) => ({ key, label: key, included: true, sortOrder: i })) },
    },
    include: { features: true },
  });
}

describe("SaaS Billing - Module 22", () => {
  let owner;
  beforeEach(async () => { owner = await registerVerifyLogin(`billing-${uniqueSuffix()}@example.com`); });

  it("lists the seeded plan catalogue", async () => {
    const res = await agent().get("/api/billing/plans");
    expect(res.status).toBe(200);
    const codes = res.body.data.plans.map((p) => p.code);
    expect(codes).toEqual(expect.arrayContaining(["FREE", "STARTER", "PROFESSIONAL", "BUSINESS"]));
    const starter = res.body.data.plans.find((p) => p.code === "STARTER");
    expect(typeof starter.monthlyPrice).toBe("number");
    expect(starter.limits.leads).toBeGreaterThan(0);
    expect(Array.isArray(starter.features)).toBe(true);
  });

  it("starts a trial and auto-provisions a subscription", async () => {
    const sub = await getJson(owner.agent, owner.accessToken, `/api/billing/subscription?organizationId=${owner.orgId}`);
    expect(sub.status).toBe(200);
    expect(sub.body.data.subscription.plan.code).toBe("FREE");
    expect(sub.body.data.subscription.status).toBe("TRIAL");

    const trial = await postJson(owner.agent, owner.accessToken, "/api/billing/trial", { organizationId: owner.orgId, planCode: "STARTER" });
    expect(trial.status).toBe(201);
    expect(trial.body.data.subscription.status).toBe("TRIAL");
    expect(trial.body.data.subscription.plan.code).toBe("STARTER");
    expect(trial.body.data.subscription.trialEndsAt).toBeTruthy();
  });

  it("requires explicit confirmation before a paid subscription", async () => {
    const denied = await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "STARTER" });
    expect(denied.status).toBe(400);
    expect(denied.body.errors.code).toBe("CONFIRMATION_REQUIRED");

    const ok = await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", {
      organizationId: owner.orgId,
      planCode: "STARTER",
      confirm: true,
      simulatePayment: true,
      idempotencyKey: `sub-${uniqueSuffix()}`,
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.subscription.status).toBe("ACTIVE");
    expect(ok.body.data.invoice.status).toBe("PAID");
    expect(ok.body.data.payment.status).toBe("SUCCEEDED");
  });

  it("upgrades immediately and schedules downgrades for period end", async () => {
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "PROFESSIONAL", confirm: true });

    const up = await postJson(owner.agent, owner.accessToken, "/api/billing/upgrade", { organizationId: owner.orgId, planCode: "BUSINESS", confirm: true });
    expect(up.status).toBe(200);
    expect(up.body.data.changed).toBe(true);
    expect(up.body.data.subscription.plan.code).toBe("BUSINESS");

    const down = await postJson(owner.agent, owner.accessToken, "/api/billing/downgrade", { organizationId: owner.orgId, planCode: "STARTER" });
    expect(down.status).toBe(200);
    expect(down.body.data.scheduled).toBe(true);
    expect(down.body.data.subscription.pendingPlan.planCode).toBe("STARTER");
    expect(down.body.data.subscription.cancelAtPeriodEnd).toBe(false);
  });

  it("cancels at period end and reactivates", async () => {
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "STARTER", confirm: true });

    const cancelled = await postJson(owner.agent, owner.accessToken, "/api/billing/cancel", { organizationId: owner.orgId, reason: "Too expensive" });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.subscription.cancelAtPeriodEnd).toBe(true);

    const reactivated = await postJson(owner.agent, owner.accessToken, "/api/billing/reactivate", { organizationId: owner.orgId });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.data.subscription.cancelAtPeriodEnd).toBe(false);
    expect(reactivated.body.data.subscription.status).toBe("ACTIVE");
  });

  it("renews and extends the billing period", async () => {
    const start = await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "STARTER", confirm: true });
    const before = new Date(start.body.data.subscription.currentPeriodEnd).getTime();

    const renewed = await postJson(owner.agent, owner.accessToken, "/api/billing/renew", { organizationId: owner.orgId, simulatePayment: true });
    expect(renewed.status).toBe(200);
    const after = new Date(renewed.body.data.subscription.currentPeriodEnd).getTime();
    expect(after).toBeGreaterThan(before);
    expect(renewed.body.data.invoice.status).toBe("PAID");
  });

  it("marks payment failures past due and suspends after the grace period", async () => {
    const service = require("../modules/billing/billing.service");
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "STARTER", confirm: true });

    await service.markPastDue({ organizationId: owner.orgId, reason: "Card declined" });
    let sub = await getJson(owner.agent, owner.accessToken, `/api/billing/subscription?organizationId=${owner.orgId}`);
    expect(sub.body.data.subscription.status).toBe("PAST_DUE");

    await prisma.organizationSubscription.update({ where: { organizationId: owner.orgId }, data: { pastDueAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } });
    sub = await getJson(owner.agent, owner.accessToken, `/api/billing/subscription?organizationId=${owner.orgId}`);
    expect(sub.body.data.subscription.status).toBe("SUSPENDED");
  });

  it("enforces usage limits and never goes negative", async () => {
    const plan = await createTestPlan({ maxLeads: 2 });
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: plan.code, confirm: true });

    let rec = await postJson(owner.agent, owner.accessToken, "/api/billing/usage", { organizationId: owner.orgId, metric: "leads", quantity: 1 });
    expect(rec.status).toBe(201);
    expect(rec.body.data.quantity).toBe(1);
    rec = await postJson(owner.agent, owner.accessToken, "/api/billing/usage", { organizationId: owner.orgId, metric: "leads", quantity: 1 });
    expect(rec.body.data.quantity).toBe(2);

    const blocked = await postJson(owner.agent, owner.accessToken, "/api/billing/usage", { organizationId: owner.orgId, metric: "leads", quantity: 1 });
    expect(blocked.status).toBe(429);
    expect(blocked.body.errors.code).toBe("USAGE_LIMIT_REACHED");

    rec = await postJson(owner.agent, owner.accessToken, "/api/billing/usage", { organizationId: owner.orgId, metric: "leads", quantity: -5 });
    expect(rec.status).toBe(201);
    expect(rec.body.data.quantity).toBe(0);

    const usage = await getJson(owner.agent, owner.accessToken, `/api/billing/usage?organizationId=${owner.orgId}`);
    const leads = usage.body.data.metrics.find((m) => m.metric === "leads");
    expect(leads.used).toBe(0);
    expect(leads.limit).toBe(2);
    expect(leads.remaining).toBe(2);
  });

  it("keeps usage correct under concurrent increments", async () => {
    const plan = await createTestPlan({ maxLeads: 5 });
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: plan.code, confirm: true });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        postJson(owner.agent, owner.accessToken, "/api/billing/usage", { organizationId: owner.orgId, metric: "leads", quantity: 1 }),
      ),
    );
    const successes = results.filter((r) => r.status === 201).length;
    expect(successes).toBeLessThanOrEqual(5);

    const counter = await prisma.usageCounter.findFirst({ where: { organizationId: owner.orgId, metric: "leads" } });
    expect(counter.quantity).toBe(successes);
    expect(counter.quantity).toBeGreaterThanOrEqual(0);
  });

  it("exposes feature entitlements and blocks them when inactive", async () => {
    const plan = await createTestPlan({ features: ["workflow_automation"] });
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: plan.code, confirm: true });

    let ent = await getJson(owner.agent, owner.accessToken, `/api/billing/entitlements?organizationId=${owner.orgId}`);
    expect(ent.status).toBe(200);
    expect(ent.body.data.usable).toBe(true);
    expect(ent.body.data.features).toContain("workflow_automation");
    expect(ent.body.data.checks.canUseWorkflowAutomation).toBe(true);

    await postJson(owner.agent, owner.accessToken, "/api/billing/cancel", { organizationId: owner.orgId, immediate: true });
    ent = await getJson(owner.agent, owner.accessToken, `/api/billing/entitlements?organizationId=${owner.orgId}`);
    expect(ent.body.data.usable).toBe(false);
    expect(ent.body.data.checks.canInviteTeamMember).toBe(false);
  });

  it("lets an admin edit plan prices and limits", async () => {
    const plan = await createTestPlan({ maxLeads: 5, monthlyPrice: 10 });
    const res = await putJson(owner.agent, owner.accessToken, `/api/billing/plans/${plan.id}`, {
      organizationId: owner.orgId,
      monthlyPrice: 15,
      maxLeads: 42,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.plan.monthlyPrice).toBe(15);
    expect(res.body.data.plan.limits.leads).toBe(42);
  });

  it("rejects unauthorized access and cross-organization reads", async () => {
    const anon = await agent().get("/api/billing/subscription");
    expect(anon.status).toBe(401);

    const other = await registerVerifyLogin(`billing-other-${uniqueSuffix()}@example.com`);
    const res = await getJson(other.agent, other.accessToken, `/api/billing/subscription?organizationId=${owner.orgId}`);
    expect(res.status).toBe(403);
  });

  it("verifies webhook signatures and prevents duplicate processing", async () => {
    process.env.BILLING_WEBHOOK_SECRET = "test_webhook_secret";
    const crypto = require("crypto");
    const subscribed = await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "STARTER", confirm: true });
    const invoiceId = subscribed.body.data.invoice.id;

    const body = {
      eventId: `evt_${uniqueSuffix()}`,
      type: "payment_succeeded",
      organizationId: owner.orgId,
      invoiceId,
      amount: 29,
      currency: "USD",
    };
    const raw = JSON.stringify(body);
    const signature = crypto.createHmac("sha256", "test_webhook_secret").update(raw).digest("hex");

    const first = await agent().post("/api/billing/webhooks/manual").set("Content-Type", "application/json").set("X-Billing-Signature", signature).send(raw);
    expect(first.status).toBe(200);
    expect(first.body.data.received).toBe(true);

    const second = await agent().post("/api/billing/webhooks/manual").set("Content-Type", "application/json").set("X-Billing-Signature", signature).send(raw);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicate).toBe(true);

    const eventCount = await prisma.subscriptionEvent.count({ where: { organizationId: owner.orgId, idempotencyKey: `webhook:manual:${body.eventId}` } });
    expect(eventCount).toBe(1);

    const badsig = await agent().post("/api/billing/webhooks/manual").set("Content-Type", "application/json").set("X-Billing-Signature", "bad").send(JSON.stringify({ ...body, eventId: `bad_${uniqueSuffix()}` }));
    expect(badsig.status).toBe(401);
  });

  it("returns the billing dashboard with usage, invoices and upgrades", async () => {
    await postJson(owner.agent, owner.accessToken, "/api/billing/subscribe", { organizationId: owner.orgId, planCode: "STARTER", confirm: true });
    const dash = await getJson(owner.agent, owner.accessToken, `/api/billing/dashboard?organizationId=${owner.orgId}`);
    expect(dash.status).toBe(200);
    expect(dash.body.data.subscription.plan.code).toBe("STARTER");
    expect(Array.isArray(dash.body.data.usage)).toBe(true);
    expect(dash.body.data.usage.length).toBeGreaterThan(0);
    expect(dash.body.data.invoices.length).toBeGreaterThan(0);
    expect(dash.body.data.availableUpgrades.some((p) => p.code === "PROFESSIONAL")).toBe(true);
    expect(dash.body.data.renewalDate).toBeTruthy();
  });
});
