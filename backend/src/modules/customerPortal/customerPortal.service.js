const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../../lib/prisma");
const { authConfig } = require("../../config/auth.config");
const { sendEmail } = require("../../services/email.service");

function err(message, status = 400, code = null) { const e = new Error(message); e.status = status; if (code) e.code = code; return e; }
function hashToken(raw) { return crypto.createHash("sha256").update(String(raw)).digest("hex"); }
function safeAccount(a) { return { id: a.id, organizationId: a.organizationId, leadId: a.leadId, email: a.email, name: a.name, company: a.company, phone: a.phone, billingAddress: a.billingAddress, notificationPrefs: a.notificationPrefs || {}, status: a.status, emailVerifiedAt: a.emailVerifiedAt, lastLoginAt: a.lastLoginAt }; }

function createAccessToken(account) {
  return jwt.sign({ sub: account.id, orgId: account.organizationId, email: account.email, type: "customer_portal" }, authConfig.jwtSecret, { expiresIn: authConfig.jwtAccessExpires });
}
async function createSession(account, req) {
  const rawRefresh = crypto.randomBytes(48).toString("hex");
  const session = await prisma.customerSession.create({
    data: { organizationId: account.organizationId, customerAccountId: account.id, refreshTokenHash: hashToken(rawRefresh), userAgent: req.headers["user-agent"] || null, ipAddress: req.ip || null, expiresAt: new Date(Date.now() + authConfig.refreshTokenExpiresMs) },
  });
  return { rawRefresh, sessionId: session.id };
}

async function inviteCustomer({ organizationId, invitedByUserId, email, name, leadId }) {
  const normalized = String(email).trim().toLowerCase();
  let account = await prisma.customerAccount.findUnique({ where: { organizationId_email: { organizationId, email: normalized } } });
  if (!account) {
    account = await prisma.customerAccount.create({ data: { organizationId, leadId: leadId || null, email: normalized, name: name || null, status: "INVITED", invitedAt: new Date() } });
  } else if (leadId && !account.leadId) {
    account = await prisma.customerAccount.update({ where: { id: account.id }, data: { leadId } });
  }
  const raw = crypto.randomBytes(32).toString("hex");
  await prisma.customerInvitation.create({ data: { organizationId, customerAccountId: account.id, invitedByUserId: invitedByUserId || null, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) } });
  const url = `${authConfig.frontendUrl}/portal/activate?token=${raw}`;
  await sendEmail({ to: normalized, subject: "Your LeadPilot customer portal invitation", text: `Activate your account: ${url}`, html: `<p>You have been invited to the LeadPilot customer portal.</p><p><a href="${url}">Activate your account</a></p>` }).catch(() => {});
  return { account: safeAccount(account), invitationToken: raw };
}

async function activate({ token, password, name, phone, company }) {
  const record = await prisma.customerInvitation.findUnique({ where: { tokenHash: hashToken(token) }, include: { customerAccount: true } });
  if (!record || record.revokedAt || record.acceptedAt) throw err("Invitation invalid or already used", 400, "INVITATION_INVALID");
  if (new Date(record.expiresAt).getTime() < Date.now()) throw err("Invitation expired", 400, "INVITATION_EXPIRED");
  if (!password || String(password).length < 8) throw err("Password must be at least 8 characters", 400, "WEAK_PASSWORD");
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await prisma.$transaction(async (tx) => {
    const account = await tx.customerAccount.update({ where: { id: record.customerAccountId }, data: { passwordHash, name: name || record.customerAccount.name, phone: phone || record.customerAccount.phone, company: company || record.customerAccount.company, status: "ACTIVE", activatedAt: new Date(), emailVerifiedAt: new Date() } });
    await tx.customerInvitation.update({ where: { id: record.id }, data: { acceptedAt: new Date() } });
    return account;
  });
  return { account: safeAccount(result) };
}

async function login({ email, password, req }) {
  const normalized = String(email).trim().toLowerCase();
  const account = await prisma.customerAccount.findUnique({ where: { organizationId_email: { organizationId: req.body.organizationId, email: normalized } } }).catch(() => null);
  // Allow login by email across org if orgId provided; but we need organizationId. Require it.
  let acct = account;
  if (!acct && req.body.organizationId) acct = await prisma.customerAccount.findUnique({ where: { organizationId_email: { organizationId: req.body.organizationId, email: normalized } } });
  if (!acct) {
    // fallback: find by email if unique? no, unique per org. Try to find first active.
    acct = await prisma.customerAccount.findFirst({ where: { email: normalized, status: { in: ["ACTIVE","INVITED"] } } });
  }
  if (!acct || !acct.passwordHash) throw err("Invalid credentials", 401, "INVALID_CREDENTIALS");
  if (acct.status === "SUSPENDED" || acct.status === "DISABLED") throw err("Account disabled", 403, "ACCOUNT_DISABLED");
  const ok = await bcrypt.compare(password, acct.passwordHash);
  if (!ok) throw err("Invalid credentials", 401, "INVALID_CREDENTIALS");
  const accessToken = createAccessToken(acct);
  const { rawRefresh, sessionId } = await createSession(acct, req);
  const updated = await prisma.customerAccount.update({ where: { id: acct.id }, data: { lastLoginAt: new Date(), status: "ACTIVE" } });
  return { accessToken, refreshToken: rawRefresh, sessionId, account: safeAccount(updated) };
}

async function logout({ accountId, sessionId }) {
  if (sessionId) await prisma.customerSession.updateMany({ where: { id: sessionId, customerAccountId: accountId, revokedAt: null }, data: { revokedAt: new Date() } });
  return { ok: true };
}

async function forgotPassword({ email, organizationId }) {
  const normalized = String(email).trim().toLowerCase();
  const where = organizationId ? { organizationId_email: { organizationId, email: normalized } } : null;
  const account = where ? await prisma.customerAccount.findUnique({ where }).catch(() => null) : await prisma.customerAccount.findFirst({ where: { email: normalized } });
  if (!account) return { ok: true };
  const raw = crypto.randomBytes(32).toString("hex");
  await prisma.customerPasswordResetToken.create({ data: { customerAccountId: account.id, tokenHash: hashToken(raw), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } });
  const url = `${authConfig.frontendUrl}/portal/reset-password?token=${raw}`;
  await sendEmail({ to: normalized, subject: "Reset your portal password", text: `Reset password: ${url}`, html: `<p><a href="${url}">Reset your password</a></p>` }).catch(() => {});
  return { ok: true };
}

async function resetPassword({ token, password }) {
  const record = await prisma.customerPasswordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt) throw err("Reset token invalid", 400, "RESET_INVALID");
  if (new Date(record.expiresAt).getTime() < Date.now()) throw err("Reset token expired", 400, "RESET_EXPIRED");
  if (!password || String(password).length < 8) throw err("Password must be at least 8 characters", 400, "WEAK_PASSWORD");
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.$transaction(async (tx) => {
    await tx.customerAccount.update({ where: { id: record.customerAccountId }, data: { passwordHash } });
    await tx.customerPasswordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  });
  return { ok: true };
}

function customerScope(account) {
  const ors = [{ customerEmail: account.email }];
  if (account.leadId) ors.push({ leadId: account.leadId });
  return { organizationId: account.organizationId, OR: ors };
}

async function dashboard(account) {
  const scope = customerScope(account);
  const now = new Date();
  const [proposals, invoices, projects, messages, notifications] = await Promise.all([
    prisma.proposal.findMany({ where: { ...scope, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, proposalNumber: true, title: true, status: true, grandTotal: true, currency: true, createdAt: true, validUntil: true } }),
    prisma.invoice.findMany({ where: { ...scope, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, invoiceNumber: true, status: true, grandTotal: true, amountPaid: true, outstandingAmount: true, currency: true, dueDate: true, createdAt: true } }),
    prisma.customerProject.findMany({ where: { organizationId: account.organizationId, OR: [{ customerAccountId: account.id }, ...(account.leadId ? [{ leadId: account.leadId }] : [])] }, include: { milestones: { orderBy: { position: "asc" } } }, orderBy: { updatedAt: "desc" }, take: 10 }),
    prisma.customerMessage.findMany({ where: { organizationId: account.organizationId, customerAccountId: account.id }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.customerNotification.findMany({ where: { organizationId: account.organizationId, customerAccountId: account.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return {
    account: safeAccount(account),
    proposals: { pending: proposals.filter(p => ["SENT","VIEWED","APPROVED"].includes(p.status)), accepted: proposals.filter(p => p.status === "ACCEPTED"), recent: proposals.slice(0,5) },
    invoices: { unpaid: invoices.filter(i => ["ISSUED","PARTIALLY_PAID","OVERDUE"].includes(i.status)), paid: invoices.filter(i => i.status === "PAID"), recent: invoices.slice(0,5) },
    projects: projects.map(p => ({ ...p, milestones: p.milestones || [] })),
    recentMessages: messages,
    notifications,
    upcomingDeadlines: [
      ...proposals.filter(p => p.validUntil && new Date(p.validUntil) > now).map(p => ({ type: "proposal", id: p.id, title: p.title, date: p.validUntil })),
      ...invoices.filter(i => i.dueDate && new Date(i.dueDate) > now && Number(i.outstandingAmount) > 0).map(i => ({ type: "invoice", id: i.id, title: i.invoiceNumber, date: i.dueDate })),
      ...projects.flatMap(p => (p.milestones||[]).filter(m => m.dueDate && !m.completedAt).map(m => ({ type: "milestone", id: m.id, title: m.title, date: m.dueDate, projectId: p.id }))),
    ].sort((a,b) => new Date(a.date) - new Date(b.date)).slice(0,10),
  };
}

async function listProposals(account) {
  const scope = customerScope(account);
  return prisma.proposal.findMany({ where: { ...scope, deletedAt: null }, orderBy: { createdAt: "desc" }, include: { items: true, sections: { orderBy: { position: "asc" } } } });
}

async function getProposal(account, id) {
  const scope = customerScope(account);
  const proposal = await prisma.proposal.findFirst({ where: { ...scope, id, deletedAt: null }, include: { items: { orderBy: { position: "asc" } }, sections: { orderBy: { position: "asc" } }, activities: { where: { type: { in: ["SENT", "VIEWED", "CUSTOMER_ACCEPTED", "CUSTOMER_REJECTED", "CUSTOMER_REQUESTED_CHANGES"] } }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, type: true, title: true, detail: true, metadata: true, createdAt: true } } } });
  if (!proposal) throw err("Proposal not found", 404, "NOT_FOUND");
  return proposal;
}

async function decideProposal(account, id, decision, comment, confirmed) {
  if ((decision === "accept" || decision === "reject") && !confirmed) throw err("Confirmation is required", 400, "CONFIRMATION_REQUIRED");
  const proposal = await getProposal(account, id);
  if (!["SENT","VIEWED","APPROVED","ACCEPTED","REJECTED"].includes(proposal.status)) throw err("Proposal cannot be decided in current status", 409, "INVALID_STATUS");
  const now = new Date();
  const status = decision === "accept" ? "ACCEPTED" : decision === "reject" ? "REJECTED" : proposal.status;
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.proposal.update({ where: { id: proposal.id }, data: { status, acceptedAt: decision === "accept" ? now : proposal.acceptedAt, rejectedAt: decision === "reject" ? now : proposal.rejectedAt } });
    await tx.proposalActivity.create({ data: { organizationId: account.organizationId, proposalId: proposal.id, actorUserId: null, type: decision === "accept" ? "CUSTOMER_ACCEPTED" : decision === "reject" ? "CUSTOMER_REJECTED" : "CUSTOMER_REQUESTED_CHANGES", title: decision === "accept" ? "Customer accepted proposal" : decision === "reject" ? "Customer rejected proposal" : "Customer requested changes", detail: comment || null, metadata: { customerAccountId: account.id, email: account.email, name: account.name || null, decision, confirmed: Boolean(confirmed), at: now.toISOString() } } });
    if (decision === "request_changes" && comment) {
      await tx.customerMessage.create({ data: { organizationId: account.organizationId, customerAccountId: account.id, leadId: account.leadId || null, senderType: "CUSTOMER", subject: `Change request: ${proposal.proposalNumber}`, body: String(comment).slice(0, 10000) } }).catch(() => {});
    }
    return updated;
  });
  return result;
}

async function listInvoices(account) {
  const scope = customerScope(account);
  return prisma.invoice.findMany({ where: { ...scope, deletedAt: null }, orderBy: { createdAt: "desc" }, include: { items: { orderBy: { position: "asc" } }, payments: { orderBy: { createdAt: "desc" } } } });
}
async function getInvoice(account, id) {
  const scope = customerScope(account);
  const invoice = await prisma.invoice.findFirst({ where: { ...scope, id, deletedAt: null }, include: { items: { orderBy: { position: "asc" } }, payments: { orderBy: { createdAt: "desc" } } } });
  if (!invoice) throw err("Invoice not found", 404, "NOT_FOUND");
  return invoice;
}

async function listProjects(account) {
  return prisma.customerProject.findMany({ where: { organizationId: account.organizationId, OR: [{ customerAccountId: account.id }, ...(account.leadId ? [{ leadId: account.leadId }] : [])] }, include: { milestones: { orderBy: { position: "asc" } } }, orderBy: { updatedAt: "desc" } });
}
async function getProject(account, id) {
  const project = await prisma.customerProject.findFirst({ where: { id, organizationId: account.organizationId, OR: [{ customerAccountId: account.id }, ...(account.leadId ? [{ leadId: account.leadId }] : [])] }, include: { milestones: { orderBy: { position: "asc" } }, messages: { orderBy: { createdAt: "desc" }, take: 50 } } });
  if (!project) throw err("Project not found", 404, "NOT_FOUND");
  return project;
}

async function listMessages(account) {
  return prisma.customerMessage.findMany({ where: { organizationId: account.organizationId, customerAccountId: account.id }, orderBy: { createdAt: "desc" }, take: 100 });
}
async function createMessage(account, body) {
  return prisma.customerMessage.create({ data: { organizationId: account.organizationId, customerAccountId: account.id, leadId: account.leadId || null, projectId: body.projectId || null, senderType: "CUSTOMER", subject: body.subject || null, body: String(body.body || "").slice(0, 10000), attachments: body.attachments || null } });
}

async function getProfile(account) { return safeAccount(await prisma.customerAccount.findUnique({ where: { id: account.id } })); }
async function updateProfile(account, body) {
  const data = {};
  if (body.name !== undefined) data.name = body.name;
  if (body.phone !== undefined) data.phone = body.phone;
  if (body.company !== undefined) data.company = body.company;
  if (body.billingAddress !== undefined) data.billingAddress = body.billingAddress;
  if (body.notificationPrefs !== undefined) data.notificationPrefs = body.notificationPrefs;
  if (body.password) {
    if (String(body.password).length < 8) throw err("Password must be at least 8 characters", 400, "WEAK_PASSWORD");
    data.passwordHash = await bcrypt.hash(body.password, 12);
  }
  const updated = await prisma.customerAccount.update({ where: { id: account.id }, data });
  return safeAccount(updated);
}

async function verifyEmail({ token }) {
  const record = await prisma.customerEmailVerificationToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt) throw err("Verification token invalid", 400, "TOKEN_INVALID");
  if (new Date(record.expiresAt).getTime() < Date.now()) throw err("Verification token expired", 400, "TOKEN_EXPIRED");
  await prisma.$transaction(async (tx) => {
    await tx.customerAccount.update({ where: { id: record.customerAccountId }, data: { emailVerifiedAt: new Date(), status: "ACTIVE" } });
    await tx.customerEmailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
  });
  return { ok: true };
}

async function getInvoiceReceipt(account, id) {
  const invoice = await getInvoice(account, id);
  const org = await prisma.organization.findUnique({ where: { id: account.organizationId } });
  const PDFDocument = require("pdfkit");
  const doc = new PDFDocument({ size: "A4", margin: 50 });
  const chunks = [];
  doc.on("data", c => chunks.push(c));
  doc.font("Helvetica-Bold").fontSize(24).fillColor("#0f766e").text("Payment Receipt", 50, 50);
  doc.fillColor("#111827").font("Helvetica").fontSize(11).text(`Invoice: ${invoice.invoiceNumber}`, 50, 90);
  doc.text(`Organization: ${org?.name || ""}`);
  doc.text(`Customer: ${invoice.customerName || account.name || account.email}`);
  doc.text(`Status: ${invoice.status}`);
  doc.text(`Total: ${invoice.currency} ${Number(invoice.grandTotal).toFixed(2)}`);
  doc.text(`Paid: ${invoice.currency} ${Number(invoice.amountPaid).toFixed(2)}`);
  doc.text(`Outstanding: ${invoice.currency} ${Number(invoice.outstandingAmount).toFixed(2)}`);
  doc.moveDown();
  doc.font("Helvetica-Bold").text("Payments"); doc.font("Helvetica");
  (invoice.payments || []).forEach(p => { doc.text(`${String(p.paymentDate||p.createdAt).slice(0,10)} - ${p.currency} ${Number(p.amount).toFixed(2)} - ${p.method} - ${p.status} - ${p.reference || p.transactionId || ""}`); });
  doc.end();
  return await new Promise((resolve, reject) => { doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });
}

async function getProposalPdf(account, id) {
  const proposal = await getProposal(account, id);
  const org = await prisma.organization.findUnique({ where: { id: account.organizationId } });
  const { renderProposalPdf } = require("../proposals/pdf/proposals.pdf");
  return renderProposalPdf({ proposal, organization: org });
}
async function getInvoicePdf(account, id) {
  const invoice = await getInvoice(account, id);
  const org = await prisma.organization.findUnique({ where: { id: account.organizationId } });
  const { renderInvoicePdf } = require("../invoices/pdf/invoices.pdf");
  return renderInvoicePdf({ invoice, organization: org });
}
module.exports = { inviteCustomer, activate, login, logout, forgotPassword, resetPassword, verifyEmail, dashboard, listProposals, getProposal, decideProposal, listInvoices, getInvoice, listProjects, getProject, listMessages, createMessage, getProfile, updateProfile, getProposalPdf, getInvoicePdf, getInvoiceReceipt, safeAccount };
