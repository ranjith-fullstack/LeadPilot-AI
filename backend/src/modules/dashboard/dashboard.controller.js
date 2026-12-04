const asyncHandler = require("../../utils/asyncHandler");
const { ok, fail } = require("../../utils/apiResponse");
const service = require("./dashboard.service");

function orgId(req) { return req.orgId || req.membership?.organizationId; }

const summary = asyncHandler(async (req, res) => {
  try {
    const data = await service.getSummary({
      organizationId: orgId(req),
      from: req.query.from,
      to: req.query.to,
      ownerId: req.query.ownerId,
      source: req.query.source,
      status: req.query.status,
    });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const leadTrends = asyncHandler(async (req, res) => {
  try {
    const data = await service.getLeadTrends({
      organizationId: orgId(req),
      from: req.query.from,
      to: req.query.to,
      ownerId: req.query.ownerId,
      source: req.query.source,
      status: req.query.status,
    });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const leadSources = asyncHandler(async (req, res) => {
  try {
    const data = await service.getLeadSources({ organizationId: orgId(req), from: req.query.from, to: req.query.to });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const leadStatus = asyncHandler(async (req, res) => {
  try {
    const data = await service.getLeadStatus({ organizationId: orgId(req), from: req.query.from, to: req.query.to });
    return ok(res, data);
  } catch (e) { return fail(res, e.status || 400, e.message); }
});

const pipelineSummary = asyncHandler(async (req, res) => {
  const data = await service.getPipelineSummary();
  return ok(res, data);
});

const recentActivity = asyncHandler(async (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
  const offset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
  const data = await service.getRecentActivity({ organizationId: orgId(req), limit, offset });
  return ok(res, data);
});

const upcomingFollowups = asyncHandler(async (req, res) => {
  const data = await service.getUpcomingFollowups();
  return ok(res, data);
});

const recentLeads = asyncHandler(async (req, res) => {
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 10;
  const data = await service.getRecentLeads({
    organizationId: orgId(req),
    limit,
    ownerId: req.query.ownerId,
    source: req.query.source,
    status: req.query.status,
  });
  return ok(res, data);
});

/**
 * Verification metrics are reported separately from lead totals. They are not
 * merged into a single "verified" number because syntax validity, MX presence
 * and mailbox existence are different claims.
 */
const verificationSummary = asyncHandler(async (req, res) => {
  const verification = require("../verification/verification.service");
  const data = await verification.getSummary(orgId(req));
  return ok(res, data);
});

module.exports = {
  summary, leadTrends, leadSources, leadStatus, pipelineSummary,
  recentActivity, upcomingFollowups, recentLeads, verificationSummary,
};
