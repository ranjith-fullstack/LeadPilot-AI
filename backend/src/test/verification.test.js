const request = require("supertest");
const crypto = require("crypto");
const app = require("../app");

require("dotenv").config();
process.env.NODE_ENV = "test";

const { PrismaClient } = require("@prisma/client");
const { PrismaPg } = require("@prisma/adapter-pg");
const { Pool } = require("pg");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const {
  setDnsResolverForTests,
  setDisposableDomainsForTests,
  setRuntimeOptionsForTests,
  resetRuntimeOptionsForTests,
  recoverStaleJobs,
  processNextQueuedJobs,
  runVerificationJob,
} = require("../modules/verification/verification.service");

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
    userId: login.body.data.user.id,
    orgId: org.body.data.organization.id,
  };
}

async function postJson(ag, token, path, body) {
  const csrf = await getCsrf(ag);
  return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {});
}

async function createLead(ag, token, orgId, payload) {
  const csrf = await getCsrf(ag);
  const response = await ag
    .post("/api/v1/leads")
    .set("X-CSRF-Token", csrf)
    .set(auth(token))
    .send({ organizationId: orgId, companyName: "Acme Verification", ...payload });
  return response.body.data.lead;
}

async function verifyLead(ag, token, orgId, leadId) {
  return postJson(ag, token, `/api/v1/leads/${leadId}/verify-email`, { organizationId: orgId });
}

async function bulkVerify(ag, token, orgId, leadIds) {
  return postJson(ag, token, "/api/v1/verification/bulk", { organizationId: orgId, leadIds });
}

async function waitForJob(ag, token, orgId, jobId, { attempts = 100, expectStatus = null } = {}) {
  for (let i = 0; i < attempts; i += 1) {
    const response = await ag
      .get(`/api/v1/verification/jobs/${jobId}?organizationId=${orgId}`)
      .set(auth(token));
    const job = response.body.data && response.body.data.job;
    if (job && expectStatus && job.status === expectStatus) return job;
    if (job && !expectStatus && ["COMPLETED", "PARTIALLY_COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
      return job;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for verification job ${jobId}`);
}

async function getJson(ag, token, path) {
  const response = await ag.get(path).set(auth(token));
  return response;
}

let dnsCalls = 0;
let dnsBehaviour = new Map();

function installDns() {
  dnsBehaviour = new Map([
    ["mx.test", { records: [{ exchange: "mx1.mx.test", priority: 10 }] }],
    ["mailinator.com", { records: [{ exchange: "mx.mailinator.com", priority: 5 }] }],
    ["nomx.test", { error: { code: "ENOTFOUND", message: "domain not found" } }],
    ["tempfail.test", { error: { code: "ESERVFAIL", message: "temporary failure" } }],
  ]);
  dnsCalls = 0;
  setDnsResolverForTests({
    resolveMx: async (domain) => {
      dnsCalls += 1;
      const entry = dnsBehaviour.get(domain);
      if (!entry) throw Object.assign(new Error("not found"), { code: "ENOTFOUND" });
      if (entry.error) throw Object.assign(new Error(entry.error.message), { code: entry.error.code });
      return entry.records;
    },
  });
}

beforeEach(() => {
  delete process.env.VERIFICATION_IN_PROCESS_WORKER;
  installDns();
  setDisposableDomainsForTests(["mailinator.com"]);
  setRuntimeOptionsForTests({ dnsTimeoutMs: 500, dnsRetries: 0, batchSize: 2, concurrency: 2 });
});

afterEach(async () => {
  setDnsResolverForTests(null);
  setDisposableDomainsForTests(null);
  resetRuntimeOptionsForTests();
  delete process.env.VERIFICATION_IN_PROCESS_WORKER;
});

async function setupUser() {
  return registerVerifyLogin(`verification-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`);
}

describe("single-lead email verification", () => {
  it("reports syntax and MX without claiming mailbox existence", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "john@mx.test" });

    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    expect(started.status).toBe(201);
    const job = await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);
    expect(job.status).toBe("COMPLETED");
    expect(job.processedRecords).toBe(1);
    expect(job.validSyntaxCount).toBe(1);
    expect(job.mxCount).toBe(1);

    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    expect(history.status).toBe(200);
    expect(history.body.data.items).toHaveLength(1);
    const record = history.body.data.items[0];
    expect(record.email).toBe("john@mx.test");
    expect(record.normalizedEmail).toBe("john@mx.test");
    expect(record.syntaxValid).toBe(true);
    expect(record.domainValid).toBe(true);
    expect(record.hasMxRecords).toBe(true);
    expect(record.isDisposable).toBe(false);
    expect(record.isRoleBased).toBe(false);
    expect(record.mailboxExistence).toBe("UNKNOWN");
    expect(record.status).toBe("DOMAIN_HAS_MX");
    expect(record.confidence).toBe("TECHNICAL_ONLY");
    expect(record.explanation).toMatch(/do not prove|does not prove/i);
    expect(history.body.data.mailboxExistence).toBe("UNKNOWN");
  });

  it("reports invalid syntax independently and performs no DNS lookup", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "valid@mx.test" });
    await prisma.lead.update({ where: { id: lead.id }, data: { email: "not-an-email" } });

    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    const job = await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);
    expect(job.status).toBe("COMPLETED");
    expect(job.invalidCount).toBe(1);
    expect(job.validSyntaxCount).toBe(0);
    expect(job.mxCount).toBe(0);
    expect(dnsCalls).toBe(0);

    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    const record = history.body.data.items[0];
    expect(record.syntaxValid).toBe(false);
    expect(record.status).toBe("INVALID_SYNTAX");
    expect(record.hasMxRecords).toBe(false);
  });

  it("normalizes mixed case and surrounding whitespace", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "mixed@mx.test" });
    await prisma.lead.update({ where: { id: lead.id }, data: { email: "  Mixed.Case@MX.TEST  " } });

    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    const record = history.body.data.items[0];
    expect(record.normalizedEmail).toBe("mixed.case@mx.test");
    expect(record.email).toBe("  Mixed.Case@MX.TEST  ");
    expect(record.status).toBe("DOMAIN_HAS_MX");
  });

  it("marks disposable domains while keeping the MX result visible", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mailinator.com" });
    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    const record = history.body.data.items[0];
    expect(record.isDisposable).toBe(true);
    expect(record.hasMxRecords).toBe(true);
    expect(record.status).toBe("DISPOSABLE");
  });

  it("detects role-based addresses without treating them as invalid", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "sales@mx.test" });
    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    const record = history.body.data.items[0];
    expect(record.isRoleBased).toBe(true);
    expect(record.rolePattern).toBe("sales");
    expect(record.status).toBe("ROLE_BASED");
    expect(record.explanation).toMatch(/role-based/i);
  });

  it("reports no MX records and temporary DNS failure distinctly", async () => {
    const user = await setupUser();
    const noMx = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@nomx.test" });
    const temp = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@tempfail.test" });

    const job1 = await verifyLead(user.agent, user.accessToken, user.orgId, noMx.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, job1.body.data.jobId);
    const job2 = await verifyLead(user.agent, user.accessToken, user.orgId, temp.id);
    const finished = await waitForJob(user.agent, user.accessToken, user.orgId, job2.body.data.jobId);

    expect(finished.unknownCount).toBe(1);
    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${temp.id}/verifications?organizationId=${user.orgId}`,
    );
    expect(history.body.data.items[0].status).toBe("DNS_TEMPORARY_FAILURE");
    expect(history.body.data.items[0].dnsErrorCode).toBe("ESERVFAIL");

    const noMxHistory = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${noMx.id}/verifications?organizationId=${user.orgId}`,
    );
    expect(noMxHistory.body.data.items[0].status).toBe("NO_MX_RECORDS");
  });

  it("rejects a lead without an email address", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, {});
    const response = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    expect(response.status).toBe(400);
    expect(response.body.errors).toMatchObject({ code: "LEAD_HAS_NO_EMAIL" });
  });

  it("supports status filtering in history", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "valid@mx.test" });
    let started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    await prisma.lead.update({ where: { id: lead.id }, data: { email: "bad" } });
    started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    const filtered = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}&status=INVALID_SYNTAX`,
    );
    expect(filtered.body.data.total).toBe(1);
    expect(filtered.body.data.items.every((item) => item.status === "INVALID_SYNTAX")).toBe(true);

    const all = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    expect(all.body.data.total).toBe(2);
  });
});

describe("bulk verification jobs", () => {
  it("processes a batch, deduplicates lead ids and reports counters", async () => {
    const user = await setupUser();
    const lead1 = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    const lead2 = await createLead(user.agent, user.accessToken, user.orgId, { email: "info@mx.test" });
    const lead3 = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@nomx.test" });
    const lead4 = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });

    const response = await bulkVerify(user.agent, user.accessToken, user.orgId, [
      lead1.id,
      lead1.id,
      lead2.id,
      lead3.id,
      lead4.id,
    ]);
    expect(response.status).toBe(201);
    const job = await waitForJob(user.agent, user.accessToken, user.orgId, response.body.data.jobId);

    expect(job.status).toBe("COMPLETED");
    expect(job.totalRecords).toBe(4);
    expect(job.processedRecords).toBe(4);
    expect(job.validSyntaxCount).toBe(4);
    expect(job.mxCount).toBe(3);
    expect(job.invalidCount).toBe(1);
    expect(job.unknownCount).toBe(0);
    expect(job.failedCount).toBe(0);
    // user@mx.test, info@mx.test, user@nomx.test => mx.test is looked up twice,
    // not three times, because duplicate addresses share one DNS lookup.
    expect(dnsCalls).toBe(3);

    const detail = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/verification/jobs/${job.id}?organizationId=${user.orgId}`,
    );
    expect(detail.body.data.items).toHaveLength(4);
    expect(detail.body.data.items[0].lead).toBeTruthy();
  });

  it("rejects a batch larger than the documented limit", async () => {
    const user = await setupUser();
    const leadIds = Array.from({ length: 201 }, () => crypto.randomUUID());
    const response = await bulkVerify(user.agent, user.accessToken, user.orgId, leadIds);
    expect(response.status).toBe(400);
    expect(response.body.message).toBe("Validation failed");
    expect(response.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ path: "body.leadIds" })]),
    );
  });

  it("counts leads without email as failed without blocking the rest", async () => {
    const user = await setupUser();
    const withEmail = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    const withoutEmail = await createLead(user.agent, user.accessToken, user.orgId, {});

    const response = await bulkVerify(user.agent, user.accessToken, user.orgId, [withEmail.id, withoutEmail.id]);
    const job = await waitForJob(user.agent, user.accessToken, user.orgId, response.body.data.jobId);

    expect(job.status).toBe("PARTIALLY_COMPLETED");
    expect(job.processedRecords).toBe(2);
    expect(job.failedCount).toBe(1);
    expect(job.errorSummary.errors[0]).toMatchObject({ code: "NO_EMAIL" });
  });

  it("preserves a failed lead when another lead in the same batch succeeds", async () => {
    const user = await setupUser();
    const okLead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    const failedLead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@nomx.test" });

    const response = await bulkVerify(user.agent, user.accessToken, user.orgId, [okLead.id, failedLead.id]);
    const job = await waitForJob(user.agent, user.accessToken, user.orgId, response.body.data.jobId);
    expect(job.status).toBe("COMPLETED");
    expect(job.validSyntaxCount).toBe(2);
    expect(job.mxCount).toBe(1);
    expect(job.invalidCount).toBe(1);
    expect(job.failedCount).toBe(0);
  });

  it("retries inconclusive results with a new job", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@tempfail.test" });
    const first = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    const firstJob = await waitForJob(user.agent, user.accessToken, user.orgId, first.body.data.jobId);
    expect(firstJob.unknownCount).toBe(1);

    dnsBehaviour.set("tempfail.test", { records: [{ exchange: "mx.tempfail.test", priority: 1 }] });

    const retry = await postJson(
      user.agent,
      user.accessToken,
      `/api/v1/verification/jobs/${firstJob.id}/retry?organizationId=${user.orgId}`,
      {},
    );
    expect(retry.status).toBe(201);
    expect(retry.body.data.sourceJobId).toBe(firstJob.id);
    expect(retry.body.data.jobId).not.toBe(firstJob.id);

    const retried = await waitForJob(user.agent, user.accessToken, user.orgId, retry.body.data.jobId);
    expect(retried.status).toBe("COMPLETED");
    expect(retried.mxCount).toBe(1);

    const history = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${user.orgId}`,
    );
    expect(history.body.data.items[0].status).toBe("DOMAIN_HAS_MX");
    expect(history.body.data.total).toBe(2);
  });

  it("cancels a queued job", async () => {
    process.env.VERIFICATION_IN_PROCESS_WORKER = "false";
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    const jobId = started.body.data.jobId;

    const cancel = await postJson(
      user.agent,
      user.accessToken,
      `/api/v1/verification/jobs/${jobId}/cancel?organizationId=${user.orgId}`,
      {},
    );
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.cancelled).toBe(true);
    expect(cancel.body.data.job.status).toBe("CANCELLED");
  });

  it("recovers a stale RUNNING job as FAILED after a worker crash", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    const stale = await prisma.verificationJob.create({
      data: {
        organizationId: user.orgId,
        createdById: user.userId,
        status: "RUNNING",
        leadIds: [lead.id],
        totalRecords: 1,
        startedAt: new Date(Date.now() - 60_000),
      },
    });

    const recovered = await recoverStaleJobs({ olderThanMs: 1000 });
    expect(recovered).toBeGreaterThanOrEqual(1);

    const updated = await prisma.verificationJob.findUnique({ where: { id: stale.id } });
    expect(updated.status).toBe("FAILED");
    expect(updated.completedAt).toBeTruthy();
    expect(updated.errorMessage).toMatch(/worker stopped/i);
  });

  it("lets the standalone worker process a queued job exactly once", async () => {
    process.env.VERIFICATION_IN_PROCESS_WORKER = "false";
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    const started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    const jobId = started.body.data.jobId;

    // The HTTP request only queued the job; the worker entry point picks it up.
    const queuedBefore = await prisma.verificationJob.findUnique({ where: { id: jobId } });
    expect(queuedBefore.status).toBe("QUEUED");
    expect(queuedBefore.processedRecords).toBe(0);

    const attempted = await processNextQueuedJobs({ take: 5 });
    expect(attempted).toBeGreaterThanOrEqual(1);

    const done = await waitForJob(user.agent, user.accessToken, user.orgId, jobId, {
      expectStatus: "COMPLETED",
    });
    expect(done.processedRecords).toBe(1);

    // A second claim must be a no-op, so the same job cannot execute twice.
    const duplicate = await runVerificationJob(jobId, user.orgId);
    expect(duplicate).toBeNull();

    const again = await prisma.verificationJob.findUnique({ where: { id: jobId } });
    expect(again.processedRecords).toBe(1);

    const rows = await prisma.emailVerification.count({
      where: { verificationJobId: jobId },
    });
    expect(rows).toBe(1);
  });
});

describe("verification summary and tenant isolation", () => {
  it("counts only the latest result per lead and separates every metric", async () => {
    const user = await setupUser();
    const lead = await createLead(user.agent, user.accessToken, user.orgId, { email: "user@mx.test" });
    let started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    await prisma.lead.update({ where: { id: lead.id }, data: { email: "bad" } });
    started = await verifyLead(user.agent, user.accessToken, user.orgId, lead.id);
    await waitForJob(user.agent, user.accessToken, user.orgId, started.body.data.jobId);

    const summary = await getJson(
      user.agent,
      user.accessToken,
      `/api/v1/verification/summary?organizationId=${user.orgId}`,
    );
    expect(summary.status).toBe(200);
    expect(summary.body.data.totalChecked).toBe(1);
    expect(summary.body.data.syntaxValidCount).toBe(0);
    expect(summary.body.data.mxCount).toBe(0);
    expect(summary.body.data.invalidCount).toBe(1);
    expect(summary.body.data.unknownCount).toBe(0);
    expect(summary.body.data.leadsWithEmail).toBe(1);
    expect(summary.body.data.mailboxExistence).toBe("UNKNOWN");
    expect(summary.body.data.disposableList).toMatchObject({
      license: "CC0-1.0",
      available: true,
    });
    expect(summary.body.data.statusBreakdown.INVALID_SYNTAX).toBe(1);
  });

  it("enforces organization scope for jobs, leads and verifications", async () => {
    const owner = await setupUser();
    const lead = await createLead(owner.agent, owner.accessToken, owner.orgId, { email: "user@mx.test" });
    const started = await verifyLead(owner.agent, owner.accessToken, owner.orgId, lead.id);
    const jobId = started.body.data.jobId;
    await waitForJob(owner.agent, owner.accessToken, owner.orgId, jobId);

    const other = await setupUser();

    const crossLead = await verifyLead(other.agent, other.accessToken, other.orgId, lead.id);
    expect(crossLead.status).toBe(404);

    const crossHistory = await getJson(
      other.agent,
      other.accessToken,
      `/api/v1/leads/${lead.id}/verifications?organizationId=${other.orgId}`,
    );
    expect(crossHistory.status).toBe(404);

    const crossJob = await getJson(
      other.agent,
      other.accessToken,
      `/api/v1/verification/jobs/${jobId}?organizationId=${other.orgId}`,
    );
    expect(crossJob.status).toBe(404);

    const foreignOrgQuery = await getJson(
      other.agent,
      other.accessToken,
      `/api/v1/verification/jobs/${jobId}?organizationId=${owner.orgId}`,
    );
    expect(foreignOrgQuery.status).toBe(403);
  });

  it("authenticates every verification endpoint", async () => {
    const response = await request(app).get(
      "/api/v1/verification/summary?organizationId=00000000-0000-0000-0000-000000000000",
    );
    expect(response.status).toBe(401);
  });
});
