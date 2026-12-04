const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const prisma = require("../../lib/prisma");
const { isAtLeast } = require("../../services/permission.service");
const service = require("./invoices.service");

async function resolveOrg(req, res, { write = false } = {}) {
  const organizationId = req.query?.organizationId || req.body?.organizationId;
  if (!organizationId) { fail(res, 400, "organizationId required"); return null; }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) { fail(res, 403, "Access denied"); return null; }
  if (write && !isAtLeast(membership.role, "MEMBER")) { fail(res, 403, "Insufficient permissions"); return null; }
  return organizationId;
}
function failFromError(res, fallback, error) { return fail(res, error.status || fallback, error.message || "Invoice request failed", error.code ? { code: error.code } : null); }

const create = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return created(res, { invoice: await service.createInvoice({ organizationId, userId: req.userId, body: req.body }) }); } catch (e) { return failFromError(res, 400, e); } });
const list = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { items: await service.listInvoices({ organizationId, query: req.query }) }); } catch (e) { return failFromError(res, 400, e); } });
const get = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { invoice: await service.getInvoice({ organizationId, id: req.params.id }) }); } catch (e) { return failFromError(res, 404, e); } });
const update = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return ok(res, { invoice: await service.updateInvoice({ organizationId, userId: req.userId, id: req.params.id, body: req.body }) }); } catch (e) { return failFromError(res, 400, e); } });
const approve = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return ok(res, { invoice: await service.approveInvoice({ organizationId, userId: req.userId, id: req.params.id }) }); } catch (e) { return failFromError(res, 400, e); } });
const issue = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return ok(res, { invoice: await service.issueInvoice({ organizationId, userId: req.userId, id: req.params.id }) }); } catch (e) { return failFromError(res, 400, e); } });
const exportPdf = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { const pdf = await service.exportPdf({ organizationId, userId: req.userId, id: req.params.id }); res.setHeader("Content-Type", "application/pdf"); res.setHeader("Content-Disposition", `attachment; filename="invoice-${req.params.id}.pdf"`); return res.status(200).send(pdf); } catch (e) { return failFromError(res, 400, e); } });
const addPayment = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return created(res, await service.recordPayment({ organizationId, userId: req.userId, id: req.params.id, body: req.body })); } catch (e) { return failFromError(res, 400, e); } });
const getPayments = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { items: await service.getInvoicePayments({ organizationId, id: req.params.id }) }); } catch (e) { return failFromError(res, 400, e); } });
const overdue = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { items: await service.listOverdue({ organizationId }) }); } catch (e) { return failFromError(res, 400, e); } });
const activities = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { items: await service.getActivities({ organizationId, id: req.params.id }) }); } catch (e) { return failFromError(res, 400, e); } });

const listPayments = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { items: await service.listPayments({ organizationId, query: req.query }) }); } catch (e) { return failFromError(res, 400, e); } });
const refund = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return ok(res, await service.refundPayment({ organizationId, userId: req.userId, id: req.params.id, body: req.body })); } catch (e) { return failFromError(res, 400, e); } });
const webhook = asyncHandler(async (req, res) => {
  try {
    const organizationId = req.query?.organizationId || req.body?.organizationId || req.headers["x-organization-id"];
    if (!organizationId) return fail(res, 400, "organizationId required");
    const rawBody = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(req.body || {});
    const signature = req.headers["x-razorpay-signature"] || req.headers["x-webhook-signature"] || req.body?.signature;
    const result = await service.handleWebhook({ organizationId, provider: req.params.provider, rawBody, signature, payload: req.body, idempotencyKey: req.headers["x-idempotency-key"] || req.body?.idempotencyKey });
    return ok(res, result);
  } catch (e) { return failFromError(res, 400, e); }
});
const listProviderConfigs = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res); if (!organizationId) return; try { return ok(res, { items: await service.listProviderConfigs({ organizationId }) }); } catch (e) { return failFromError(res, 400, e); } });
const saveProviderConfig = asyncHandler(async (req, res) => { const organizationId = await resolveOrg(req, res, { write: true }); if (!organizationId) return; try { return ok(res, { config: await service.saveProviderConfig({ organizationId, userId: req.userId, body: req.body }) }); } catch (e) { return failFromError(res, 400, e); } });

module.exports = { create, list, get, update, approve, issue, exportPdf, addPayment, getPayments, overdue, activities, listPayments, refund, webhook, listProviderConfigs, saveProviderConfig };
