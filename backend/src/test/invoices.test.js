const request = require("supertest");
const crypto = require("crypto");
const app = require("../app");
const prisma = require("../lib/prisma");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() { return request.agent(app); }
async function getCsrf(ag) { const res = await ag.get("/api/v1/auth/csrf"); return res.body.data.csrfToken; }
const auth = (t) => ({ Authorization: `Bearer ${t}` });
async function registerVerifyLogin(email) {
  const ag = agent(); let csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({ firstName:"T", lastName:"U", email, password:"StrongPassword123!", acceptTerms:true });
  const vtoken = reg.body.data.verificationToken; const agv = agent(); csrf = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrf).send({ token: vtoken });
  const ag2 = agent(); csrf = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf).send({ email, password:"StrongPassword123!" });
  const csrf2 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf2).set(auth(login.body.data.accessToken)).send({ name:"Invoice Org" });
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, orgId: org.body.data.organization.id };
}
async function postJson(ag, token, path, body) { const csrf = await getCsrf(ag); return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {}); }
async function putJson(ag, token, path, body) { const csrf = await getCsrf(ag); return ag.put(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {}); }

let owner;
beforeEach(async () => { owner = await registerVerifyLogin("invoice-owner@example.com"); });

async function createInvoice(overrides = {}) {
  return postJson(owner.agent, owner.accessToken, "/api/v1/invoices", {
    organizationId: owner.orgId,
    customerName: "Acme Buyer",
    customerCompany: "Acme Corp",
    customerEmail: "buyer@acme.example",
    currency: "USD",
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    items: [
      { name: "Service", quantity: 2, unitPrice: 100, discountPercent: 10, taxPercent: 20 },
      { name: "Support", quantity: 1, unitPrice: 50, discountPercent: 0, taxPercent: 0 },
    ],
    ...overrides,
  });
}
async function approveAndIssue(id) {
  await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/approve`, { organizationId: owner.orgId });
  return postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/issue`, { organizationId: owner.orgId });
}

describe("Invoices and payments", () => {
  it("creates invoice with backend tax/discount calculations", async () => {
    const res = await createInvoice();
    expect(res.status).toBe(201);
    const inv = res.body.data.invoice;
    // Service: 2*100=200, disc10=20, taxable180, tax20=36, total216. Support 50. Grand 266
    expect(Number(inv.subtotal)).toBe(250);
    expect(Number(inv.discountTotal)).toBe(20);
    expect(Number(inv.taxTotal)).toBe(36);
    expect(Number(inv.grandTotal)).toBe(266);
    expect(Number(inv.outstandingAmount)).toBe(266);
    expect(inv.status).toBe("DRAFT");
  });

  it("records partial and full payments", async () => {
    const created = await createInvoice({ items: [{ name: "Flat", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
    const id = created.body.data.invoice.id;
    await approveAndIssue(id);
    const partial = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 40, method: "BANK_TRANSFER", reference: "ref-1" });
    expect(partial.status).toBe(201);
    expect(partial.body.data.invoice.status).toBe("PARTIALLY_PAID");
    expect(Number(partial.body.data.invoice.outstandingAmount)).toBe(60);
    const full = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 60, method: "CASH", reference: "ref-2" });
    expect(full.status).toBe(201);
    expect(full.body.data.invoice.status).toBe("PAID");
    expect(Number(full.body.data.invoice.outstandingAmount)).toBe(0);
  });

  it("prevents overpayment, negative amounts, duplicate transaction id and currency mismatch", async () => {
    const created = await createInvoice({ items: [{ name: "Flat", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
    const id = created.body.data.invoice.id;
    await approveAndIssue(id);
    const neg = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: -1, method: "CASH" });
    expect(neg.status).toBe(400);
    const over = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 101, method: "CASH" });
    expect(over.status).toBe(400);
    const badCurrency = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 10, currency: "EUR", method: "CASH" });
    expect(badCurrency.status).toBe(400);
    const ok = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 10, method: "BANK_TRANSFER", transactionId: "txn-1" });
    expect(ok.status).toBe(201);
    const dup = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 10, method: "BANK_TRANSFER", transactionId: "txn-1" });
    expect(dup.status).toBe(409);
  });

  it("handles refund and updates invoice balances", async () => {
    const created = await createInvoice({ items: [{ name: "Flat", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
    const id = created.body.data.invoice.id;
    await approveAndIssue(id);
    const pay = await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${id}/payments`, { organizationId: owner.orgId, amount: 100, method: "CASH" });
    const paymentId = pay.body.data.payment.id;
    const refund = await postJson(owner.agent, owner.accessToken, `/api/v1/payments/${paymentId}/refund`, { organizationId: owner.orgId, amount: 100, reason: "Customer cancelled" });
    expect(refund.status).toBe(200);
    expect(Number(refund.body.data.invoice.outstandingAmount)).toBe(100);
  });

  it("lists overdue invoices and marks overdue status", async () => {
    const created = await createInvoice({ dueDate: new Date(Date.now() - 86400000).toISOString(), items: [{ name: "Flat", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
    const id = created.body.data.invoice.id;
    await approveAndIssue(id);
    const overdue = await owner.agent.get(`/api/v1/invoices/overdue?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(overdue.status).toBe(200);
    expect(overdue.body.data.items.some((i) => i.id === id)).toBe(true);
    expect(overdue.body.data.items.find((i) => i.id === id).status).toBe("OVERDUE");
  });

  it("exports invoice PDF", async () => {
    const created = await createInvoice();
    const id = created.body.data.invoice.id;
    const csrf = await getCsrf(owner.agent);
    const res = await owner.agent.post(`/api/v1/invoices/${id}/export-pdf?organizationId=${owner.orgId}`).set("X-CSRF-Token", csrf).set(auth(owner.accessToken)).send({ organizationId: owner.orgId });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toMatch(/application\/pdf/);
    expect(res.body.length).toBeGreaterThan(1000);
  });

  it("enforces tenant isolation", async () => {
    const created = await createInvoice();
    const id = created.body.data.invoice.id;
    const other = await registerVerifyLogin("invoice-other@example.com");
    const res = await other.agent.get(`/api/v1/invoices/${id}?organizationId=${other.orgId}`).set(auth(other.accessToken));
    expect(res.status).toBe(404);
  });

  it("verifies webhook signature and is idempotent", async () => {
    const created = await createInvoice({ items: [{ name: "Flat", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
    const id = created.body.data.invoice.id;
    await approveAndIssue(id);

    const secret = "test_webhook_secret";
    await postJson(owner.agent, owner.accessToken, "/api/v1/invoices/payment-providers", { organizationId: owner.orgId, provider: "razorpay", name: "Test Razorpay", isActive: true, testMode: true, webhookSecret: secret });

    const payload = { id: "evt_1", event: "payment.captured", payload: { payment: { entity: { id: "pay_1", status: "captured", amount: 10000, currency: "USD", notes: { invoiceId: id } } } } };
    const raw = JSON.stringify(payload);
    const badSig = crypto.createHmac("sha256", "wrong").update(raw).digest("hex");
    const bad = await request(app).post(`/api/v1/payments/webhooks/razorpay?organizationId=${owner.orgId}`).set("Content-Type", "application/json").set("x-razorpay-signature", badSig).send(raw);
    expect(bad.status).toBe(401);

    const sig = crypto.createHmac("sha256", secret).update(raw).digest("hex");
    const ok = await request(app).post(`/api/v1/payments/webhooks/razorpay?organizationId=${owner.orgId}`).set("Content-Type", "application/json").set("x-razorpay-signature", sig).send(raw);
    expect(ok.status).toBe(200);
    expect(ok.body.data.duplicate).toBe(false);

    const dup = await request(app).post(`/api/v1/payments/webhooks/razorpay?organizationId=${owner.orgId}`).set("Content-Type", "application/json").set("x-razorpay-signature", sig).send(raw);
    expect(dup.status).toBe(200);
    expect(dup.body.data.duplicate).toBe(true);

    const inv = await owner.agent.get(`/api/v1/invoices/${id}?organizationId=${owner.orgId}`).set(auth(owner.accessToken));
    expect(Number(inv.body.data.invoice.amountPaid)).toBe(100);
    expect(inv.body.data.invoice.status).toBe("PAID");
  });
});
