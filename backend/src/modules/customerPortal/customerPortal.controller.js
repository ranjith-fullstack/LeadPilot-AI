const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const { authConfig } = require("../../config/auth.config");
const service = require("./customerPortal.service");

function setRefreshCookie(res, token) {
  res.cookie("customerRefreshToken", token, { httpOnly: true, secure: authConfig.cookieSecure, sameSite: authConfig.cookieSameSite, path: "/api/customer/auth", maxAge: authConfig.refreshTokenExpiresMs });
}
function clearRefreshCookie(res) {
  res.clearCookie("customerRefreshToken", { httpOnly: true, secure: authConfig.cookieSecure, sameSite: authConfig.cookieSameSite, path: "/api/customer/auth" });
}
function failErr(res, fallback, e) { return fail(res, e.status || fallback, e.message || "Request failed", e.code ? { code: e.code } : null); }

const activate = asyncHandler(async (req, res) => { try { return ok(res, await service.activate(req.body || {})); } catch (e) { return failErr(res, 400, e); } });
const login = asyncHandler(async (req, res) => { try { const result = await service.login({ ...req.body, req }); setRefreshCookie(res, result.refreshToken); return ok(res, { accessToken: result.accessToken, account: result.account }); } catch (e) { return failErr(res, 401, e); } });
const logout = asyncHandler(async (req, res) => { try { await service.logout({ accountId: req.customerAccountId, sessionId: req.body?.sessionId }); clearRefreshCookie(res); return ok(res, { ok: true }); } catch (e) { return failErr(res, 400, e); } });
const forgotPassword = asyncHandler(async (req, res) => { try { return ok(res, await service.forgotPassword(req.body || {})); } catch (e) { return failErr(res, 400, e); } });
const resetPassword = asyncHandler(async (req, res) => { try { return ok(res, await service.resetPassword(req.body || {})); } catch (e) { return failErr(res, 400, e); } });

const dashboard = asyncHandler(async (req, res) => { try { return ok(res, await service.dashboard(req.customer)); } catch (e) { return failErr(res, 400, e); } });
const listProposals = asyncHandler(async (req, res) => { try { return ok(res, { items: await service.listProposals(req.customer) }); } catch (e) { return failErr(res, 400, e); } });
const getProposal = asyncHandler(async (req, res) => { try { return ok(res, { proposal: await service.getProposal(req.customer, req.params.id) }); } catch (e) { return failErr(res, 404, e); } });
const acceptProposal = asyncHandler(async (req, res) => { try { return ok(res, { proposal: await service.decideProposal(req.customer, req.params.id, "accept", req.body?.comment, req.body?.confirmed === true) }); } catch (e) { return failErr(res, 400, e); } });
const rejectProposal = asyncHandler(async (req, res) => { try { return ok(res, { proposal: await service.decideProposal(req.customer, req.params.id, "reject", req.body?.comment, req.body?.confirmed === true) }); } catch (e) { return failErr(res, 400, e); } });
const requestChanges = asyncHandler(async (req, res) => { try { return ok(res, { proposal: await service.decideProposal(req.customer, req.params.id, "request_changes", req.body?.comment) }); } catch (e) { return failErr(res, 400, e); } });

const listInvoices = asyncHandler(async (req, res) => { try { return ok(res, { items: await service.listInvoices(req.customer) }); } catch (e) { return failErr(res, 400, e); } });
const getInvoice = asyncHandler(async (req, res) => { try { return ok(res, { invoice: await service.getInvoice(req.customer, req.params.id) }); } catch (e) { return failErr(res, 404, e); } });
const listProjects = asyncHandler(async (req, res) => { try { return ok(res, { items: await service.listProjects(req.customer) }); } catch (e) { return failErr(res, 400, e); } });
const getProject = asyncHandler(async (req, res) => { try { return ok(res, { project: await service.getProject(req.customer, req.params.id) }); } catch (e) { return failErr(res, 404, e); } });
const listMessages = asyncHandler(async (req, res) => { try { return ok(res, { items: await service.listMessages(req.customer) }); } catch (e) { return failErr(res, 400, e); } });
const createMessage = asyncHandler(async (req, res) => { try { return created(res, { message: await service.createMessage(req.customer, req.body || {}) }); } catch (e) { return failErr(res, 400, e); } });
const getProfile = asyncHandler(async (req, res) => { try { return ok(res, { account: await service.getProfile(req.customer) }); } catch (e) { return failErr(res, 400, e); } });
const updateProfile = asyncHandler(async (req, res) => { try { return ok(res, { account: await service.updateProfile(req.customer, req.body || {}) }); } catch (e) { return failErr(res, 400, e); } });

const getProposalPdf = asyncHandler(async (req, res) => { try { const pdf = await service.getProposalPdf(req.customer, req.params.id); res.setHeader("Content-Type", "application/pdf"); res.setHeader("Content-Disposition", `inline; filename="proposal-${req.params.id}.pdf"`); return res.status(200).send(pdf); } catch (e) { return failErr(res, 400, e); } });
const getInvoicePdf = asyncHandler(async (req, res) => { try { const pdf = await service.getInvoicePdf(req.customer, req.params.id); res.setHeader("Content-Type", "application/pdf"); res.setHeader("Content-Disposition", `inline; filename="invoice-${req.params.id}.pdf"`); return res.status(200).send(pdf); } catch (e) { return failErr(res, 400, e); } });
const getInvoiceReceipt = asyncHandler(async (req, res) => { try { const pdf = await service.getInvoiceReceipt(req.customer, req.params.id); res.setHeader("Content-Type", "application/pdf"); res.setHeader("Content-Disposition", `inline; filename="receipt-${req.params.id}.pdf"`); return res.status(200).send(pdf); } catch (e) { return failErr(res, 400, e); } });
const verifyEmail = asyncHandler(async (req, res) => { try { return ok(res, await service.verifyEmail(req.body || {})); } catch (e) { return failErr(res, 400, e); } });
const invite = asyncHandler(async (req, res) => { try { return created(res, await service.inviteCustomer({ organizationId: req.body.organizationId, invitedByUserId: req.userId, email: req.body.email, name: req.body.name, leadId: req.body.leadId })); } catch (e) { return failErr(res, 400, e); } });

module.exports = { activate, login, logout, forgotPassword, resetPassword, dashboard, listProposals, getProposal, acceptProposal, rejectProposal, requestChanges, listInvoices, getInvoice, listProjects, getProject, listMessages, createMessage, getProfile, updateProfile, getProposalPdf, getInvoicePdf, getInvoiceReceipt, verifyEmail, invite };
