const prisma = require("../lib/prisma");
const { hasPermission } = require("../services/permission.service");

async function loadMembership(req, res, next) {
  const organizationId = req.params.organizationId || req.params.id;
  if (!organizationId) return res.status(400).json({ success: false, message: "Organization ID required", data: null, errors: null, timestamp: new Date().toISOString() });

  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) {
    return res.status(404).json({ success: false, message: "Organization not found", data: null, errors: null, timestamp: new Date().toISOString() });
  }
  if (org.status === "SUSPENDED") {
    return res.status(403).json({ success: false, message: "Organization is suspended", data: null, errors: [{ code: "ORGANIZATION_SUSPENDED" }], timestamp: new Date().toISOString() });
  }

  const membership = await prisma.membership.findFirst({
    where: { organizationId, userId: req.userId, status: "ACTIVE" },
  });
  if (!membership) {
    return res.status(403).json({ success: false, message: "Access denied", data: null, errors: null, timestamp: new Date().toISOString() });
  }

  req.organization = org;
  req.membership = membership;
  next();
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.membership || !hasPermission(req.membership.role, permission)) {
      return res.status(403).json({ success: false, message: "Insufficient permissions", data: null, errors: null, timestamp: new Date().toISOString() });
    }
    next();
  };
}

async function loadMembershipFromQuery(req, res, next) {
  const organizationId = req.query.organizationId;
  if (!organizationId) {
    return res.status(400).json({ success: false, message: "organizationId query param required", data: null, errors: null, timestamp: new Date().toISOString() });
  }
  const org = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!org) return res.status(404).json({ success: false, message: "Organization not found", data: null, errors: null, timestamp: new Date().toISOString() });
  if (org.status === "SUSPENDED") {
    return res.status(403).json({ success: false, message: "Organization is suspended", data: null, errors: [{ code: "ORGANIZATION_SUSPENDED" }], timestamp: new Date().toISOString() });
  }
  const membership = await prisma.membership.findFirst({ where: { organizationId, userId: req.userId, status: "ACTIVE" } });
  if (!membership) return res.status(403).json({ success: false, message: "Access denied", data: null, errors: null, timestamp: new Date().toISOString() });
  req.organization = org;
  req.membership = membership;
  // stash for controller
  req.orgId = organizationId;
  next();
}

module.exports = { loadMembership, loadMembershipFromQuery, requirePermission };
