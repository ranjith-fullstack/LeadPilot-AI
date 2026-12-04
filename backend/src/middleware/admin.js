/**
 * Platform super-admin guard. Must run after `authenticate`.
 *
 * Platform authorization is deliberately separate from tenant membership:
 * a super admin does not need an organization membership to use /api/admin,
 * and an organization owner never gains platform access through their role.
 */

const { isSuperAdmin } = require("../services/platformAccess");

function requireSuperAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
      data: null,
      errors: null,
      timestamp: new Date().toISOString(),
    });
  }
  if (!isSuperAdmin(req.user)) {
    return res.status(403).json({
      success: false,
      message: "Super admin access required",
      data: null,
      errors: [{ code: "SUPER_ADMIN_REQUIRED" }],
      timestamp: new Date().toISOString(),
    });
  }
  req.isSuperAdmin = true;
  return next();
}

module.exports = { requireSuperAdmin };
