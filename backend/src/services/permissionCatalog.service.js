/**
 * Mirrors the static role/permission catalogue into the database so platform
 * administrators can inspect effective grants. The static catalogue remains
 * authoritative for authorization checks.
 */

const prisma = require("../lib/prisma");
const { ROLE_PERMISSIONS, ROLE_LABELS } = require("./permission.service");

async function syncPermissionCatalog() {
  const data = [];
  for (const [role, permissions] of Object.entries(ROLE_PERMISSIONS)) {
    for (const permission of permissions) {
      data.push({
        role,
        permission,
        allowed: true,
        description: `${ROLE_LABELS[role] || role} can perform ${permission}`,
      });
    }
  }
  if (!data.length) return { count: 0 };
  await prisma.organizationPermission.createMany({ data, skipDuplicates: true });
  return { count: data.length };
}

module.exports = { syncPermissionCatalog };
