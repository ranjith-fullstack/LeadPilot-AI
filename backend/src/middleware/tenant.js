/**
 * Centralized tenant resolution.
 *
 * Every tenant-scoped request flows through this module. It is the only place
 * that translates a client-supplied organization identifier into an
 * authorized tenant context. A client can never gain access by supplying a
 * different `organizationId`: the caller must have an ACTIVE membership in an
 * organization that is itself ACTIVE.
 */

const prisma = require("../lib/prisma");
const { hasPermission } = require("../services/permission.service");
const { loadEntitlements } = require("../modules/billing/billing.entitlements");

const ORG_HEADER = "x-organization-id";

function resolveOrganizationId(req) {
  const candidates = [
    req.headers?.[ORG_HEADER],
    req.params?.organizationId,
    req.query?.organizationId,
    req.body?.organizationId,
    req.organizationId,
  ];
  for (const value of candidates) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function tenantError(res, status, message, code) {
  return res.status(status).json({
    success: false,
    message,
    data: null,
    errors: code ? [{ code }] : null,
    timestamp: new Date().toISOString(),
  });
}

/**
 * @param {object} [options]
 * @param {string} [options.permission] required organization permission
 * @param {boolean} [options.allowSuspended] allow suspended orgs (super admin)
 * @param {string} [options.requireFeature] billing feature key
 * @param {string} [options.requireLimit] usage metric to assert
 * @param {number} [options.limitAmount]
 */
function resolveTenant(options = {}) {
  return async (req, res, next) => {
    try {
      const organizationId = resolveOrganizationId(req);
      if (!organizationId) {
        return tenantError(res, 400, "organizationId required", "ORGANIZATION_REQUIRED");
      }

      const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
      if (!organization) {
        return tenantError(res, 404, "Organization not found", "ORGANIZATION_NOT_FOUND");
      }
      if (organization.status === "SUSPENDED" && !options.allowSuspended) {
        return tenantError(res, 403, "Organization is suspended", "ORGANIZATION_SUSPENDED");
      }

      const membership = await prisma.membership.findFirst({
        where: { organizationId, userId: req.userId, status: "ACTIVE" },
      });
      if (!membership) {
        return tenantError(res, 403, "Access denied", "MEMBERSHIP_REQUIRED");
      }

      if (options.permission && !hasPermission(membership.role, options.permission)) {
        return tenantError(res, 403, "Insufficient permissions", "INSUFFICIENT_PERMISSIONS");
      }

      req.organization = organization;
      req.membership = membership;
      req.orgId = organizationId;
      req.tenant = { organization, membership };

      if (options.requireFeature || options.requireLimit) {
        const { entitlements } = await loadEntitlements(prisma, organizationId);
        req.entitlements = entitlements;
        if (options.requireFeature) entitlements.assertFeature(options.requireFeature);
        if (options.requireLimit) {
          entitlements.assertWithinLimit(options.requireLimit, options.limitAmount || 1);
        }
      }

      return next();
    } catch (error) {
      if (error && error.status) {
        return tenantError(res, error.status, error.message, error.code);
      }
      return next(error);
    }
  };
}

/**
 * Guard service/repository calls that return a resource with an
 * `organizationId`. Prevents a controller from accidentally acting on a record
 * from another tenant.
 */
function assertTenantResource(resource, organizationId) {
  if (!resource || resource.organizationId !== organizationId) {
    const error = new Error("Resource not found");
    error.status = 404;
    error.code = "TENANT_MISMATCH";
    throw error;
  }
  return resource;
}

module.exports = {
  ORG_HEADER,
  resolveOrganizationId,
  resolveTenant,
  assertTenantResource,
};
