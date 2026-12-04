const request = require("supertest");
const app = require("../app");
const prisma = require("../lib/prisma");
require("dotenv").config();
process.env.NODE_ENV = "test";

function agent() { return request.agent(app); }
async function getCsrf(ag) { const res = await ag.get("/api/v1/auth/csrf"); return res.body.data.csrfToken; }
const auth = (t) => ({ Authorization: `Bearer ${t}` });
async function postJson(ag, token, path, body) { const csrf = await getCsrf(ag); return ag.post(path).set("X-CSRF-Token", csrf).set(auth(token)).send(body || {}); }

async function registerVerifyLogin(email) {
  const ag = agent(); let csrf = await getCsrf(ag);
  const reg = await ag.post("/api/v1/auth/register").set("X-CSRF-Token", csrf).send({ firstName: "T", lastName: "U", email, password: "StrongPassword123!", acceptTerms: true });
  const vtoken = reg.body.data.verificationToken; const agv = agent(); csrf = await getCsrf(agv);
  await agv.post("/api/v1/auth/verify-email").set("X-CSRF-Token", csrf).send({ token: vtoken });
  const ag2 = agent(); csrf = await getCsrf(ag2);
  const login = await ag2.post("/api/v1/auth/login").set("X-CSRF-Token", csrf).send({ email, password: "StrongPassword123!" });
  const csrf2 = await getCsrf(ag2);
  const org = await ag2.post("/api/v1/organizations").set("X-CSRF-Token", csrf2).set(auth(login.body.data.accessToken)).send({ name: "Portal Org" });
  return { agent: ag2, accessToken: login.body.data.accessToken, userId: login.body.data.user.id, orgId: org.body.data.organization.id };
}

async function createCustomerWithProposalAndInvoice(owner, email) {
  // create lead
  const leadRes = await postJson(owner.agent, owner.accessToken, "/api/v1/leads", { organizationId: owner.orgId, firstName: "Cust", lastName: "Omer", companyName: "CustCo", email, status: "NEW" });
  const lead = leadRes.body?.data?.lead || leadRes.body?.data || {};
  // create proposal
  const propRes = await postJson(owner.agent, owner.accessToken, "/api/v1/proposals", { organizationId: owner.orgId, leadId: lead.id, title: "Portal Proposal", customerName: "Cust Omer", customerEmail: email, customerCompany: "CustCo", currency: "USD", items: [{ name: "Service", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
  const proposal = propRes.body?.data?.proposal;
  await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${proposal.id}/approve`, { organizationId: owner.orgId });
  await postJson(owner.agent, owner.accessToken, `/api/v1/proposals/${proposal.id}/share`, { organizationId: owner.orgId });
  // create invoice
  const invRes = await postJson(owner.agent, owner.accessToken, "/api/v1/invoices", { organizationId: owner.orgId, leadId: lead.id, proposalId: proposal.id, customerName: "Cust Omer", customerEmail: email, customerCompany: "CustCo", currency: "USD", items: [{ name: "Service", quantity: 1, unitPrice: 100, discountPercent: 0, taxPercent: 0 }] });
  const invoice = invRes.body?.data?.invoice;
  await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${invoice.id}/approve`, { organizationId: owner.orgId });
  await postJson(owner.agent, owner.accessToken, `/api/v1/invoices/${invoice.id}/issue`, { organizationId: owner.orgId });
  // invite customer
  const inviteRes = await postJson(owner.agent, owner.accessToken, "/api/v1/customer-portal/invitations", { organizationId: owner.orgId, email, name: "Cust Omer", leadId: lead.id });
  return { lead, proposal, invoice, invitationToken: inviteRes.body?.data?.invitationToken, account: inviteRes.body?.data?.account };
}

describe("Customer Portal - Module 21", () => {
  let owner;
  beforeEach(async () => { owner = await registerVerifyLogin("portal-owner@example.com"); });

  it("invites, activates, and authenticates a customer", async () => {
    const { invitationToken } = await createCustomerWithProposalAndInvoice(owner, "customer1@example.com");
    const ag = agent(); let csrf = await getCsrf(ag);
    const activate = await ag.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: invitationToken, password: "StrongPassword123!", name: "Cust Omer" });
    expect(activate.status).toBe(200);
    expect(activate.body.data.account.email).toBe("customer1@example.com");

    const ag2 = agent(); csrf = await getCsrf(ag2);
    const login = await ag2.post("/api/customer/auth/login").set("X-CSRF-Token", csrf).send({ email: "customer1@example.com", password: "StrongPassword123!", organizationId: owner.orgId });
    expect(login.status).toBe(200);
    expect(login.body.data.accessToken).toBeTruthy();

    const me = await ag2.get("/api/customer/profile").set(auth(login.body.data.accessToken));
    expect(me.status).toBe(200);
    expect(me.body.data.account.email).toBe("customer1@example.com");
  });

  it("supports password reset", async () => {
    const { invitationToken } = await createCustomerWithProposalAndInvoice(owner, "customer-reset@example.com");
    const ag = agent(); let csrf = await getCsrf(ag);
    await ag.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: invitationToken, password: "StrongPassword123!" });

    const ag2 = agent(); csrf = await getCsrf(ag2);
    const forgot = await ag2.post("/api/customer/auth/forgot-password").set("X-CSRF-Token", csrf).send({ email: "customer-reset@example.com", organizationId: owner.orgId });
    expect(forgot.status).toBe(200);

    const tokenRow = await prisma.customerPasswordResetToken.findFirst({ where: { customerAccount: { email: "customer-reset@example.com", organizationId: owner.orgId } }, orderBy: { createdAt: "desc" } });
    expect(tokenRow).toBeTruthy();
    // We can't reverse hash; create a known token by inserting directly
    const crypto = require("crypto");
    const raw = "resettoken" + Date.now() + "abcdefghijklmnop";
    await prisma.customerPasswordResetToken.create({ data: { customerAccountId: tokenRow.customerAccountId, tokenHash: crypto.createHash("sha256").update(raw).digest("hex"), expiresAt: new Date(Date.now() + 3600000) } });
    const ag3 = agent(); csrf = await getCsrf(ag3);
    const reset = await ag3.post("/api/customer/auth/reset-password").set("X-CSRF-Token", csrf).send({ token: raw, password: "NewStrongPassword123!" });
    expect(reset.status).toBe(200);

    const ag4 = agent(); csrf = await getCsrf(ag4);
    const login = await ag4.post("/api/customer/auth/login").set("X-CSRF-Token", csrf).send({ email: "customer-reset@example.com", password: "NewStrongPassword123!", organizationId: owner.orgId });
    expect(login.status).toBe(200);
  });

  it("allows customer to view and decide on own proposals with confirmation and audit", async () => {
    const { invitationToken, proposal } = await createCustomerWithProposalAndInvoice(owner, "customer-prop@example.com");
    const ag = agent(); let csrf = await getCsrf(ag);
    await ag.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: invitationToken, password: "StrongPassword123!" });
    const ag2 = agent(); let csrf2 = await getCsrf(ag2);
    const login = await ag2.post("/api/customer/auth/login").set("X-CSRF-Token", csrf2).send({ email: "customer-prop@example.com", password: "StrongPassword123!", organizationId: owner.orgId });
    const token = login.body.data.accessToken;

    const list = await ag2.get("/api/customer/proposals").set(auth(token));
    expect(list.status).toBe(200);
    expect(list.body.data.items.some(p => p.id === proposal.id)).toBe(true);

    const noConfirm = await ag2.post(`/api/customer/proposals/${proposal.id}/accept`).set("X-CSRF-Token", csrf2).set(auth(token)).send({ comment: "ok" });
    expect(noConfirm.status).toBe(400);

    const accept = await ag2.post(`/api/customer/proposals/${proposal.id}/accept`).set("X-CSRF-Token", csrf2).set(auth(token)).send({ comment: "Looks good", confirmed: true });
    expect(accept.status).toBe(200);
    expect(accept.body.data.proposal.status).toBe("ACCEPTED");

    const detail = await ag2.get(`/api/customer/proposals/${proposal.id}`).set(auth(token));
    const activity = (detail.body.data.proposal.activities || []).find(a => a.type === "CUSTOMER_ACCEPTED");
    expect(activity).toBeTruthy();
    expect(activity.metadata.email).toBe("customer-prop@example.com");
  });

  it("allows invoice access, PDF/receipt download, and enforces payment data privacy", async () => {
    const { invitationToken, invoice } = await createCustomerWithProposalAndInvoice(owner, "customer-inv@example.com");
    const ag = agent(); let csrf = await getCsrf(ag);
    await ag.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: invitationToken, password: "StrongPassword123!" });
    const ag2 = agent(); csrf = await getCsrf(ag2);
    const login = await ag2.post("/api/customer/auth/login").set("X-CSRF-Token", csrf).send({ email: "customer-inv@example.com", password: "StrongPassword123!", organizationId: owner.orgId });
    const token = login.body.data.accessToken;

    const list = await ag2.get("/api/customer/invoices").set(auth(token));
    expect(list.status).toBe(200);
    expect(list.body.data.items.some(i => i.id === invoice.id)).toBe(true);

    const detail = await ag2.get(`/api/customer/invoices/${invoice.id}`).set(auth(token));
    expect(detail.status).toBe(200);
    expect(detail.body.data.invoice.invoiceNumber).toBeTruthy();

    const pdf = await ag2.get(`/api/customer/invoices/${invoice.id}/pdf`).set(auth(token));
    expect(pdf.status).toBe(200);
    expect(String(pdf.headers["content-type"])).toMatch(/application\/pdf/);

    const receipt = await ag2.get(`/api/customer/invoices/${invoice.id}/receipt`).set(auth(token));
    expect(receipt.status).toBe(200);

    // another customer cannot access
    const other = await createCustomerWithProposalAndInvoice(owner, "customer-other@example.com");
    const ag3 = agent(); csrf = await getCsrf(ag3);
    await ag3.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: other.invitationToken, password: "StrongPassword123!" });
    const ag4 = agent(); csrf = await getCsrf(ag4);
    const login2 = await ag4.post("/api/customer/auth/login").set("X-CSRF-Token", csrf).send({ email: "customer-other@example.com", password: "StrongPassword123!", organizationId: owner.orgId });
    const otherToken = login2.body.data.accessToken;
    const forbidden = await ag4.get(`/api/customer/invoices/${invoice.id}`).set(auth(otherToken));
    expect(forbidden.status).toBe(404);
  });

  it("enforces customer isolation and unauthorized requests", async () => {
    const { invitationToken } = await createCustomerWithProposalAndInvoice(owner, "customer-iso@example.com");
    const ag = agent(); let csrf = await getCsrf(ag);
    await ag.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: invitationToken, password: "StrongPassword123!" });
    const unauth = await agent().get("/api/customer/dashboard");
    expect(unauth.status).toBe(401);

    // other org owner cannot access customer portal endpoints as customer
    const owner2 = await registerVerifyLogin("portal-owner2@example.com");
    const bad = await owner2.agent.get("/api/customer/dashboard").set(auth(owner2.accessToken));
    expect([401, 403]).toContain(bad.status);
  });

  it("supports messages and profile updates, protects fields", async () => {
    const { invitationToken } = await createCustomerWithProposalAndInvoice(owner, "customer-msg@example.com");
    const ag = agent(); let csrf = await getCsrf(ag);
    await ag.post("/api/customer/auth/activate").set("X-CSRF-Token", csrf).send({ token: invitationToken, password: "StrongPassword123!" });
    const ag2 = agent(); let csrf2 = await getCsrf(ag2);
    const login = await ag2.post("/api/customer/auth/login").set("X-CSRF-Token", csrf2).send({ email: "customer-msg@example.com", password: "StrongPassword123!", organizationId: owner.orgId });
    const token = login.body.data.accessToken;

    const msg = await ag2.post("/api/customer/messages").set("X-CSRF-Token", csrf2).set(auth(token)).send({ subject: "Question", body: "Hello", attachments: [{ name: "file.txt", url: "https://example.com/file.txt" }] });
    expect(msg.status).toBe(201);
    const msgs = await ag2.get("/api/customer/messages").set(auth(token));
    expect(msgs.status).toBe(200);
    expect(msgs.body.data.items.length).toBeGreaterThan(0);
    expect(msgs.body.data.items[0].attachments).toBeTruthy();

    const upd = await ag2.put("/api/customer/profile").set("X-CSRF-Token", csrf2).set(auth(token)).send({ name: "New Name", company: "NewCo", phone: "123", billingAddress: "Addr", notificationPrefs: { email: false }, organizationId: "should-not-change", status: "DISABLED" });
    expect(upd.status).toBe(200);
    expect(upd.body.data.account.name).toBe("New Name");
    expect(upd.body.data.account.organizationId).toBe(owner.orgId);
    expect(upd.body.data.account.status).not.toBe("DISABLED");
  });
});
