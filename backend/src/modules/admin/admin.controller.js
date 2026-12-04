const asyncHandler = require("../../utils/asyncHandler");
const { ok, created, fail } = require("../../utils/apiResponse");
const service = require("./admin.service");
const { listRoles, ROLE_PERMISSIONS } = require("../../services/permission.service");

function handle(res, error, fallback = "Request failed") {
  return fail(res, error?.status || 500, error?.message || fallback, error?.code ? [{ code: error.code }] : null);
}

const dashboard = asyncHandler(async (req, res) => {
  return ok(res, await service.getDashboard());
});

const listOrganizations = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.listOrganizations(req.query));
  } catch (error) {
    return handle(res, error);
  }
});

const createOrganization = asyncHandler(async (req, res) => {
  try {
    const data = await service.createOrganization(req.body, req.userId);
    return created(res, data, "Organization created");
  } catch (error) {
    return handle(res, error);
  }
});

const getOrganization = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.getOrganizationDetail(req.params.id));
  } catch (error) {
    return handle(res, error);
  }
});

const updateOrganization = asyncHandler(async (req, res) => {
  try {
    const organization = await service.updateOrganization(req.params.id, req.body, req.userId);
    return ok(res, { organization }, "Organization updated");
  } catch (error) {
    return handle(res, error);
  }
});

const suspendOrganization = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.suspendOrganization(req.params.id, req.body || {}, req.userId), "Organization suspended");
  } catch (error) {
    return handle(res, error);
  }
});

const reactivateOrganization = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.reactivateOrganization(req.params.id, req.userId), "Organization reactivated");
  } catch (error) {
    return handle(res, error);
  }
});

const listUsers = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.listUsers(req.query));
  } catch (error) {
    return handle(res, error);
  }
});

const listSubscriptions = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.listSubscriptions(req.query));
  } catch (error) {
    return handle(res, error);
  }
});

const listPlans = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.listPlans());
  } catch (error) {
    return handle(res, error);
  }
});

const createPlan = asyncHandler(async (req, res) => {
  try {
    const plan = await service.createPlan(req.body, req.userId);
    return created(res, { plan }, "Plan created");
  } catch (error) {
    return handle(res, error);
  }
});

const updatePlan = asyncHandler(async (req, res) => {
  try {
    const plan = await service.updatePlan(req.params.id, req.body, req.userId);
    return ok(res, { plan }, "Plan updated");
  } catch (error) {
    return handle(res, error);
  }
});

const usage = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.getUsageOverview());
  } catch (error) {
    return handle(res, error);
  }
});

const auditLogs = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.listAuditLogs(req.query));
  } catch (error) {
    return handle(res, error);
  }
});

const systemHealth = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.getSystemHealth());
  } catch (error) {
    return handle(res, error);
  }
});

const search = asyncHandler(async (req, res) => {
  try {
    return ok(res, await service.search(req.query.q));
  } catch (error) {
    return handle(res, error);
  }
});

const roles = asyncHandler(async (req, res) => {
  const { syncPermissionCatalog } = require("../../services/permissionCatalog.service");
  await syncPermissionCatalog().catch(() => {});
  const rows = await require("../../lib/prisma").organizationPermission.findMany({
    orderBy: [{ role: "asc" }, { permission: "asc" }],
  });
  return ok(res, {
    roles: listRoles(),
    grants: ROLE_PERMISSIONS,
    catalog: rows.map((row) => ({
      id: row.id,
      role: row.role,
      permission: row.permission,
      allowed: row.allowed,
      description: row.description,
    })),
  });
});

module.exports = {
  dashboard,
  listOrganizations,
  createOrganization,
  getOrganization,
  updateOrganization,
  suspendOrganization,
  reactivateOrganization,
  listUsers,
  listSubscriptions,
  listPlans,
  createPlan,
  updatePlan,
  usage,
  auditLogs,
  systemHealth,
  search,
  roles,
};
