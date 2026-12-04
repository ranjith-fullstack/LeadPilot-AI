/**
 * Permission-based authorization.
 *
 * Roles are only buckets. Every route checks a permission, and the effective
 * grants for a role are defined once here. `OrganizationPermission` mirrors
 * this catalogue in the database so administrators can inspect it, but the
 * static map remains authoritative for synchronous middleware checks.
 */

const ROLE_RANK = {
  VIEWER: 1,
  MEMBER: 2,
  MARKETING_MANAGER: 3,
  MANAGER: 3,
  ADMIN: 4,
  OWNER: 5,
};

// Human-friendly role names used by the API and UI. The database keeps the
// stable enum keys so existing modules continue to work.
const ROLE_LABELS = {
  OWNER: 'Organization Owner',
  ADMIN: 'Organization Admin',
  MANAGER: 'Sales Manager',
  MARKETING_MANAGER: 'Marketing Manager',
  MEMBER: 'Sales Representative',
  VIEWER: 'Read Only',
};

const READ_ONLY = [
  'ORG_READ',
  'ORG_SETTINGS_READ',
  'MEMBERS_READ',
  'LEADS_READ',
  'CAMPAIGNS_READ',
  'EMAIL_READ',
  'WORKFLOWS_READ',
  'ANALYTICS_READ',
  'BILLING_READ',
];

const REPRESENTATIVE = [
  ...READ_ONLY,
  'LEADS_CREATE',
  'LEADS_UPDATE',
  'EMAIL_SEND',
];

const SALES_MANAGER = [
  ...REPRESENTATIVE,
  'INVITATIONS_READ',
  'LEADS_DELETE',
  'CAMPAIGNS_CREATE',
  'CAMPAIGNS_UPDATE',
  'CAMPAIGNS_DELETE',
  'WORKFLOWS_MANAGE',
];

const MARKETING_MANAGER = [
  ...READ_ONLY,
  'INVITATIONS_READ',
  'CAMPAIGNS_CREATE',
  'CAMPAIGNS_UPDATE',
  'CAMPAIGNS_DELETE',
  'EMAIL_SEND',
  'LEADS_UPDATE',
  'WORKFLOWS_MANAGE',
];

const ADMIN = [
  ...SALES_MANAGER,
  ...MARKETING_MANAGER,
  'ORG_UPDATE',
  'ORG_SETTINGS_UPDATE',
  'MEMBERS_INVITE',
  'MEMBERS_UPDATE_ROLE',
  'MEMBERS_REMOVE',
  'MEMBERS_DEACTIVATE',
  'INVITATIONS_REVOKE',
  'INVITATIONS_RESEND',
  'AUDIT_READ',
  'BILLING_MANAGE',
];

const OWNER = [...ADMIN, 'ORG_DELETE', 'ORG_TRANSFER_OWNERSHIP'];

const ROLE_PERMISSIONS = {
  VIEWER: READ_ONLY,
  MEMBER: REPRESENTATIVE,
  MANAGER: SALES_MANAGER,
  MARKETING_MANAGER,
  ADMIN,
  OWNER,
};

// Derived permission -> roles map, kept for backwards compatibility with the
// previous module contract.
const PERMISSIONS = {};
for (const [role, grants] of Object.entries(ROLE_PERMISSIONS)) {
  for (const permission of grants) {
    if (!PERMISSIONS[permission]) PERMISSIONS[permission] = [];
    PERMISSIONS[permission].push(role);
  }
}

function permissionsForRole(role) {
  return new Set(ROLE_PERMISSIONS[role] || []);
}

function hasPermission(role, permission) {
  if (!role || !permission) return false;
  return permissionsForRole(role).has(permission);
}

function isAtLeast(role, minimum) {
  return (ROLE_RANK[role] || 0) >= (ROLE_RANK[minimum] || 99);
}

function canManageRole(actorRole, targetRole) {
  // An owner can manage anyone. Everyone else can only manage strictly lower
  // ranked roles, which prevents privilege escalation.
  if (actorRole === 'OWNER') return true;
  return (ROLE_RANK[actorRole] || 0) > (ROLE_RANK[targetRole] || 99);
}

function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

function listRoles() {
  return Object.keys(ROLE_RANK).map((key) => ({
    key,
    label: ROLE_LABELS[key] || key,
    rank: ROLE_RANK[key],
    permissions: [...permissionsForRole(key)],
  }));
}

module.exports = {
  ROLE_RANK,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  PERMISSIONS,
  hasPermission,
  isAtLeast,
  canManageRole,
  permissionsForRole,
  roleLabel,
  listRoles,
};
