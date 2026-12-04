const request = require("supertest");
const app = require("../app");
const prisma = require("../lib/prisma");
const workflowService = require("../modules/workflows/workflows.service");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() {
  return request.agent(app);
}

async function getCsrf(ag) {
  const response = await ag.get("/api/v1/auth/csrf");
  return response.body.data.csrfToken;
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
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf2).send({ email, password: "StrongPassword123!" });
  const csrf3 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf3).set(auth(login.body.data.accessToken)).send({ name: "Org" });
  return { agent: ag2, accessToken: login.body.data.accessToken, orgId: org.body.data.organization.id };
}

async function postJson(ag, token, path, body) {
  const csrf = await getCsrf(ag);
  return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {});
}

async function putWorkflow(ag, token, workflowId, orgId, body) {
  const csrf = await getCsrf(ag);
  return ag.put(`/api/v1/workflows/${workflowId}`).set("X-CSRF-Token", csrf).set(auth(token)).send({ organizationId: orgId, ...body });
}

async function createWorkflow(owner, name, extra = {}) {
  const response = await postJson(owner.agent, owner.accessToken, "/api/v1/workflows", {
    organizationId: owner.orgId,
    name,
    ...extra,
  });
  expect(response.status).toBe(201);
  return response.body.data.workflow.id;
}

function linearNodes(nodes, connections) {
  return { nodes, connections };
}

async function saveAndPublish(owner, workflowId, definition) {
  const update = await putWorkflow(owner.agent, owner.accessToken, workflowId, owner.orgId, definition);
  expect(update.status).toBe(200);
  const validate = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/validate`, { organizationId: owner.orgId });
  expect(validate.status).toBe(200);
  expect(validate.body.data.valid).toBe(true);
  const publish = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/publish`, { organizationId: owner.orgId });
  expect(publish.status).toBe(200);
  expect(publish.body.data.workflow.status).toBe("PUBLISHED");
}

const TRIGGER = { id: "trigger-1", type: "trigger", label: "Trigger", position: { x: 0, y: 0 }, config: { triggerType: "manual" } };
const END = { id: "end-1", type: "end", label: "End", position: { x: 400, y: 0 } };

let owner;

beforeEach(async () => {
  owner = await registerVerifyLogin("workflow-owner@example.com");
});

describe("visual workflows", () => {
  it("creates, validates, persists nodes and publishes a workflow", async () => {
    const workflowId = await createWorkflow(owner, "Test workflow");
    const definition = linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]);
    await saveAndPublish(owner, workflowId, definition);

    const get = await owner.agent.get(`/api/v1/workflows/${workflowId}?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(get.status).toBe(200);
    expect(get.body.data.workflow.nodes).toHaveLength(2);
    expect(get.body.data.workflow.connections).toHaveLength(1);

    const versions = await owner.agent.get(`/api/v1/workflows/${workflowId}/versions?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(versions.status).toBe(200);
    expect(versions.body.data.versions.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects workflows with cycles", async () => {
    const workflowId = await createWorkflow(owner, "Cycle workflow");
    const update = await putWorkflow(owner.agent, owner.accessToken, workflowId, owner.orgId, {
      nodes: [
        { id: "a", type: "trigger", label: "A", position: { x: 0, y: 0 } },
        { id: "b", type: "end", label: "B", position: { x: 200, y: 0 } },
      ],
      connections: [{ source: "a", target: "b" }, { source: "b", target: "a" }],
    });
    expect(update.status).toBe(200);
    const validate = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/validate`, { organizationId: owner.orgId });
    expect(validate.status).toBe(200);
    expect(validate.body.data.valid).toBe(false);
    expect(validate.body.data.errors.join(" ")).toMatch(/cycle/i);
  });

  it("invalidates unsafe webhook URLs and incomplete configs", async () => {
    const workflowId = await createWorkflow(owner, "Unsafe workflow");
    await putWorkflow(owner.agent, owner.accessToken, workflowId, owner.orgId, {
      nodes: [
        TRIGGER,
        { id: "hook", type: "webhook", label: "SSRF", position: { x: 200, y: 0 }, config: { url: "http://127.0.0.1/admin" } },
        { id: "email", type: "send_email", label: "Email", position: { x: 300, y: 0 }, config: {} },
        END,
      ],
      connections: [{ source: "trigger-1", target: "hook" }, { source: "hook", target: "email" }, { source: "email", target: "end-1" }],
    });
    const validate = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/validate`, { organizationId: owner.orgId });
    expect(validate.body.data.valid).toBe(false);
    expect(validate.body.data.errors.join(" ")).toMatch(/unsafe URL/);
    expect(validate.body.data.errors.join(" ")).toMatch(/recipient/);
  });

  it("follows the true and false branches of a condition", async () => {
    const workflowId = await createWorkflow(owner, "Branching workflow");
    const definition = linearNodes(
      [
        TRIGGER,
        { id: "condition", type: "condition", label: "Hot?", position: { x: 200, y: 0 }, config: { mode: "AND", conditions: [{ field: "leadScore", operator: "greater_than", value: 50 }] } },
        { id: "hot", type: "end", label: "Hot path", position: { x: 420, y: -80 } },
        { id: "cold", type: "end", label: "Cold path", position: { x: 420, y: 80 } },
      ],
      [
        { source: "trigger-1", target: "condition" },
        { source: "condition", target: "hot", condition: { branch: "true" } },
        { source: "condition", target: "cold", condition: { branch: "false" } },
      ],
    );
    await saveAndPublish(owner, workflowId, definition);

    const hot = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: { leadScore: 90 } });
    expect(hot.status).toBe(200);
    const hotLabels = hot.body.data.execution.steps.map((step) => step.node.label);
    expect(hotLabels).toContain("Hot path");
    expect(hotLabels).not.toContain("Cold path");

    const cold = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: { leadScore: 10 } });
    expect(cold.status).toBe(200);
    const coldLabels = cold.body.data.execution.steps.map((step) => step.node.label);
    expect(coldLabels).toContain("Cold path");
    expect(coldLabels).not.toContain("Hot path");
  });

  it("dispatches matching trigger events to published workflows", async () => {
    const workflowId = await createWorkflow(owner, "Event workflow");
    await saveAndPublish(owner, workflowId, linearNodes(
      [{ ...TRIGGER, config: { triggerType: "lead_created" } }, END],
      [{ source: "trigger-1", target: "end-1" }],
    ));

    const first = await postJson(owner.agent, owner.accessToken, "/api/v1/workflows/events", {
      organizationId: owner.orgId,
      triggerType: "lead_created",
      payload: { leadId: "lead-1" },
      idempotencyKey: `event-${Date.now()}`,
    });
    expect(first.status).toBe(200);
    expect(first.body.data.triggered).toBe(1);
    expect(first.body.data.executions[0].status).toBe("COMPLETED");

    const ignored = await postJson(owner.agent, owner.accessToken, "/api/v1/workflows/events", {
      organizationId: owner.orgId,
      triggerType: "campaign_completed",
      payload: {},
    });
    expect(ignored.status).toBe(200);
    expect(ignored.body.data.triggered).toBe(0);
  });

  it("honours delay nodes", async () => {
    const workflowId = await createWorkflow(owner, "Delayed workflow");
    await saveAndPublish(owner, workflowId, linearNodes(
      [TRIGGER, { id: "delay", type: "delay", label: "Wait", position: { x: 200, y: 0 }, config: { seconds: 1 } }, END],
      [{ source: "trigger-1", target: "delay" }, { source: "delay", target: "end-1" }],
    ));
    const started = Date.now();
    const test = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(test.status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(800);
    expect(test.body.data.execution.steps.find((step) => step.node.label === "Wait").output.delayed).toBe(1);
  });

  it("retries transient failures according to the retry policy", async () => {
    let attempts = 0;
    const result = await workflowService.retryOperation(
      async (attempt) => {
        attempts = attempt;
        if (attempt < 3) throw new Error("transient");
        return "ok";
      },
      { maxAttempts: 3, retryDelayMs: 1 },
    );
    expect(result).toBe("ok");
    expect(attempts).toBe(3);
    await expect(workflowService.retryOperation(async () => { throw new Error("always"); }, { maxAttempts: 2, retryDelayMs: 1 })).rejects.toThrow("always");
  });

  it("deduplicates events with an idempotency key", async () => {
    const workflowId = await createWorkflow(owner, "Idempotent workflow");
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));

    const idempotencyKey = `evt-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const first = await workflowService.executeWorkflow({ organizationId: owner.orgId, workflowId, triggerType: "EVENT", idempotencyKey });
    const second = await workflowService.executeWorkflow({ organizationId: owner.orgId, workflowId, triggerType: "EVENT", idempotencyKey });
    expect(second.id).toBe(first.id);
    const count = await prisma.workflowExecution.count({ where: { workflowId } });
    expect(count).toBe(1);
  });

  it("isolates workflows and executions between tenants", async () => {
    const workflowId = await createWorkflow(owner, "Private workflow");
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));

    const intruder = await registerVerifyLogin("workflow-intruder@example.com");
    const get = await intruder.agent.get(`/api/v1/workflows/${workflowId}?organizationId=${intruder.orgId}`).set(auth(intruder.accessToken));
    expect(get.status).toBe(404);

    const list = await intruder.agent.get(`/api/v1/workflows?organizationId=${intruder.orgId}`).set(auth(intruder.accessToken));
    expect(list.body.data.items).toHaveLength(0);

    await expect(
      workflowService.executeWorkflow({ organizationId: intruder.orgId, workflowId, test: true }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("versions published workflows and restores earlier versions", async () => {
    const workflowId = await createWorkflow(owner, "Versioned workflow");
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));

    const update = await putWorkflow(owner.agent, owner.accessToken, workflowId, owner.orgId, {
      nodes: [TRIGGER, { ...END, label: "End v2" }],
      connections: [{ source: "trigger-1", target: "end-1" }],
    });
    expect(update.status).toBe(200);
    await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/publish`, { organizationId: owner.orgId });

    const versions = await owner.agent.get(`/api/v1/workflows/${workflowId}/versions?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(versions.body.data.versions.length).toBeGreaterThanOrEqual(2);
    const firstVersion = Math.min(...versions.body.data.versions.map((item) => item.version));

    const restore = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/versions/${firstVersion}/restore?organizationId=${owner.orgId}`, {});
    expect(restore.status).toBe(200);
    expect(restore.body.data.workflow.nodes).toHaveLength(2);
  });

  it("requires human approval before external email by default", async () => {
    const workflowId = await createWorkflow(owner, "Approval workflow");
    await saveAndPublish(owner, workflowId, linearNodes(
      [TRIGGER, { id: "email", type: "send_email", label: "Email", position: { x: 200, y: 0 }, config: { to: "prospect@example.com", subject: "Hello", body: "Hi" } }, END],
      [{ source: "trigger-1", target: "email" }, { source: "email", target: "end-1" }],
    ));

    const test = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(test.status).toBe(200);
    const emailStep = test.body.data.execution.steps.find((step) => step.node.label === "Email");
    expect(emailStep.output.awaitingApproval).toBe(true);

    const approvals = await prisma.workflowApproval.findMany({ where: { workflowId, status: "PENDING" } });
    expect(approvals.length).toBeGreaterThanOrEqual(1);
    expect(approvals[0].notes).toContain("SEND_EMAIL");
  });

  it("skips suppressed and unsubscribed recipients", async () => {
    await prisma.emailSuppression.create({ data: { organizationId: owner.orgId, email: "blocked@example.com", reason: "UNSUBSCRIBE", source: "test" } });
    const workflowId = await createWorkflow(owner, "Suppression workflow");
    await saveAndPublish(owner, workflowId, linearNodes(
      [TRIGGER, { id: "email", type: "send_email", label: "Email", position: { x: 200, y: 0 }, config: { to: "blocked@example.com", subject: "Hello", body: "Hi", requiresApproval: false } }, END],
      [{ source: "trigger-1", target: "email" }, { source: "email", target: "end-1" }],
    ));

    const test = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(test.status).toBe(200);
    const emailStep = test.body.data.execution.steps.find((step) => step.node.label === "Email");
    expect(emailStep.output.suppressed).toBe(true);
  });

  it("cancels pending and running executions", async () => {
    const workflowId = await createWorkflow(owner, "Cancellable workflow");
    const execution = await prisma.workflowExecution.create({
      data: { organizationId: owner.orgId, workflowId, version: 1, status: "RUNNING", triggerType: "TEST", startedAt: new Date() },
    });
    const cancel = await postJson(owner.agent, owner.accessToken, `/api/v1/workflow-executions/${execution.id}/cancel?organizationId=${owner.orgId}`, { organizationId: owner.orgId });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.execution.status).toBe("CANCELLED");

    const detail = await owner.agent.get(`/api/v1/workflow-executions/${execution.id}?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(detail.status).toBe(200);
    expect(detail.body.data.execution.status).toBe("CANCELLED");
  });

  it("protects against infinite loops even when a cycle bypasses validation", async () => {
    const workflowId = await createWorkflow(owner, "Loop workflow", { maxDepth: 10 });
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));

    const workflow = await prisma.workflow.findUnique({ where: { id: workflowId }, include: { nodes: true } });
    const endNode = workflow.nodes.find((node) => node.type === "end");
    const triggerNode = workflow.nodes.find((node) => node.type === "trigger");
    await prisma.workflowConnection.create({
      data: { organizationId: owner.orgId, workflowId, fromNodeId: endNode.id, toNodeId: triggerNode.id },
    });

    const test = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(test.status).toBe(200);
    expect(test.body.data.execution.status).toBe("COMPLETED");
    expect(test.body.data.execution.depth).toBeLessThanOrEqual(10);
  });

  it("enforces the execution limit", async () => {
    const workflowId = await createWorkflow(owner, "Limited workflow", { executionLimit: 1 });
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));

    const first = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(first.status).toBe(200);
    const second = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(second.status).toBe(400);
    expect(second.body.message).toMatch(/execution limit/i);
  });

  it("pauses, resumes and duplicates workflows", async () => {
    const workflowId = await createWorkflow(owner, "Lifecycle workflow");
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));

    const pause = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/pause`, { organizationId: owner.orgId });
    expect(pause.status).toBe(200);
    expect(pause.body.data.workflow.status).toBe("PAUSED");

    const resume = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/resume`, { organizationId: owner.orgId });
    expect(resume.status).toBe(200);
    expect(resume.body.data.workflow.status).toBe("PUBLISHED");

    const duplicate = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/duplicate`, { organizationId: owner.orgId });
    expect(duplicate.status).toBe(201);
    expect(duplicate.body.data.workflow.status).toBe("DRAFT");
    expect(duplicate.body.data.workflow.nodes).toHaveLength(2);
    expect(duplicate.body.data.workflow.connections).toHaveLength(1);
  });

  it("blocks execution when the workflow kill switch is on", async () => {
    const workflowId = await createWorkflow(owner, "Killed workflow");
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));
    await putWorkflow(owner.agent, owner.accessToken, workflowId, owner.orgId, { killSwitch: true });

    const test = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(test.status).toBe(400);
    expect(test.body.message).toMatch(/kill switch/i);
  });

  it("tests a published workflow end to end", async () => {
    const workflowId = await createWorkflow(owner, "Executable workflow");
    await saveAndPublish(owner, workflowId, linearNodes([TRIGGER, END], [{ source: "trigger-1", target: "end-1" }]));
    const test = await postJson(owner.agent, owner.accessToken, `/api/v1/workflows/${workflowId}/test`, { organizationId: owner.orgId, payload: {} });
    expect(test.status).toBe(200);
    expect(test.body.data.execution.status).toBe("COMPLETED");
    expect(test.body.data.execution.steps.length).toBeGreaterThanOrEqual(2);
  });
});
