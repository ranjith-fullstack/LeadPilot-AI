# Module 23 — Multi-Tenant SaaS Administration

Module 23 adds a platform operator layer on top of the existing tenant
application. It does **not** create a second user, organization, or billing
system: super admins use the same accounts, organizations, memberships,
subscriptions, plans, usage counters, and audit tables introduced in earlier
modules.

## What was built

### Platform (super admin) console

A dedicated React shell at `/admin` with page-level routes:

| Route | Purpose |
| --- | --- |
| `/admin/dashboard` | Organization/user/subscription counts, commercial MRR and ARR, estimated revenue including test accounts, failed payments, leads, campaigns, workflow executions, platform errors, recent events and admin activity. |
| `/admin/organizations` | Searchable, filterable, paginated tenant list with owner, plan and counts. |
| `/admin/organizations/:id` | Tenant profile, members, subscription, invoice/payment history, usage meters, subscription events; edit, suspend, reactivate. |
| `/admin/users` | All accounts with status, memberships, roles, MFA state and last login. |
| `/admin/subscriptions` | All subscriptions by status with test-subscription labeling. |
| `/admin/plans` | Create/edit plans, pricing, trial length, limits, feature grants, activate/deactivate. |
| `/admin/usage` | Aggregated usage counters, top tenants, subscription status distribution. |
| `/admin/audit-logs` | Platform audit, tenant audit and login history. |
| `/admin/system-health` | API, database, background jobs, email transport, Ollama, workflow failures, recent errors. |

The console has its own navigation, global search across organizations and
users, and never uses tenant impersonation.

### Tenant administration routes

Organization admins and owners use `/settings/organization`,
`/settings/team`, and `/settings/permissions`, backed by:

```
GET    /api/organization/members
POST   /api/organization/invitations
PUT    /api/organization/members/:id/role
DELETE /api/organization/members/:id
POST   /api/organization/members/:id/deactivate
POST   /api/organization/members/:id/reactivate
GET    /api/organization/settings
PUT    /api/organization/settings
GET    /api/organization/permissions
```

The active tenant is resolved from the `x-organization-id` header (or a
query/body/param `organizationId`) by the centralized tenant middleware. A
client cannot access a tenant by changing the identifier: the caller must have
an `ACTIVE` membership and the organization must be `ACTIVE`.

### Platform routes

```
GET  /api/admin/dashboard
GET  /api/admin/organizations
POST /api/admin/organizations
GET  /api/admin/organizations/:id
PUT  /api/admin/organizations/:id
POST /api/admin/organizations/:id/suspend
POST /api/admin/organizations/:id/reactivate
GET  /api/admin/users
GET  /api/admin/subscriptions
GET  /api/admin/plans
POST /api/admin/plans
PUT  /api/admin/plans/:id
GET  /api/admin/usage
GET  /api/admin/audit-logs
GET  /api/admin/system-health
GET  /api/admin/search
GET  /api/admin/roles
```

`/api/v1/...` aliases are mounted for both admin and organization routes.

## Authorization model

- **Super admin** is a platform flag (`User.isSuperAdmin`). It is granted when
  the account email appears in `SUPER_ADMIN_EMAILS` (comma-separated), and the
  flag is persisted on the first successful login. Existing tests can also set
  the column directly.
- `authenticate` rejects suspended accounts and attaches `req.isSuperAdmin`.
- `requireSuperAdmin` guards every `/api/admin/*` route. It is independent of
  tenant membership, and an organization owner never gains platform access
  through their tenant role.
- Tenant routes use `resolveTenant({ permission })`, which checks the
  organization status, active membership, and the requested permission.
- The permission catalogue in `permission.service.js` is authoritative.
  `OrganizationPermission` mirrors it in the database for inspection and
  administration; access checks do not depend on a mutable database row.

### Roles

| Key | Display name |
| --- | --- |
| `OWNER` | Organization Owner |
| `ADMIN` | Organization Admin |
| `MANAGER` | Sales Manager |
| `MARKETING_MANAGER` | Marketing Manager |
| `MEMBER` | Sales Representative |
| `VIEWER` | Read Only |

`MARKETING_MANAGER` was added additively to the role enum; existing keys keep
their meaning. Role ranks and `canManageRole` prevent privilege escalation:
non-owners can only manage strictly lower-ranked roles, and the only owner
cannot be demoted, deactivated, or removed.

## Tenant isolation

- Every tenant lookup goes through `middleware/tenant.js`.
- Cross-tenant resource access returns `404`/`403`; an invalid or foreign
  `organizationId` never falls back to another tenant.
- Existing `/api/v1/organizations/:organizationId/*` routes and the new
  `/api/organization/*` routes both reject suspended organizations.
- Admin-created records are written inside transactions together with the
  owner membership.

## Suspension behaviour

- `POST /api/admin/organizations/:id/suspend` sets `Organization.status =
  SUSPENDED`, records the timestamp/reason, and pauses an active subscription
  (preserving the previous status in metadata).
- Suspended tenants fail tenant middleware with `ORGANIZATION_SUSPENDED`;
  suspended users fail authentication with `ACCOUNT_SUSPENDED`.
- `POST /api/admin/organizations/:id/reactivate` restores the organization and
  the paused subscription.

## Metrics correctness

- MRR/ARR include only commercial subscriptions. Any subscription whose
  provider is not `manual`, or that is marked `metadata.test`, is treated as a
  test subscription.
- Test revenue is shown separately as **estimated** MRR/ARR so internal
  accounts never inflate commercial reporting.
- Monetary values are rounded to two decimals; currency is taken from plan
  data.

## Audit and security

- `PlatformAuditLog` stores super-admin operations (actor, action, resource,
  organization, IP, user agent, sanitized metadata).
- `AuditLog` stores tenant operations such as role changes, deactivation, and
  removal.
- `LoginHistory` records successful and failed authentication with a reason
  (`INVALID_PASSWORD`, `MFA_REQUIRED`, `INVALID_MFA`, `ACCOUNT_SUSPENDED`, …)
  and never stores credentials or tokens.
- `audit.service.js` recursively redacts password/token/secret keys before
  persistence.
- `PlatformHealthEvent` records 5xx errors from the global error handler and
  health signals. Responses never include stack traces, connection strings, or
  customer content.

## Optional MFA

MFA is off by default and does not change behaviour for existing accounts. It
uses a dependency-free TOTP implementation (RFC 6238):

```
GET  /api/v1/auth/mfa/status
POST /api/v1/auth/mfa/setup
POST /api/v1/auth/mfa/enable   { code }
POST /api/v1/auth/mfa/disable  { password }
```

When enabled, login requires `mfaCode`; a missing code returns
`data.mfaRequired: true` so the client can prompt. Disabling requires the
account password.

## Data model additions

Migration: `backend/prisma/migrations/20261204074651_module23_multi_tenant_admin`.

| Model / column | Purpose |
| --- | --- |
| `User.isSuperAdmin` | Platform-level super-admin flag. |
| `User.mfaEnabled`, `User.mfaSecret` | Optional TOTP state (secret never serialized). |
| `Organization.status` | `ACTIVE` / `SUSPENDED`. |
| `Organization.suspendedAt`, `suspendedReason` | Suspension metadata. |
| `Membership.deactivatedAt`, `deactivationReason` | Account deactivation within a tenant. |
| `OrganizationRole.MARKETING_MANAGER` | New role bucket. |
| `OrganizationPermission` | DB mirror of the role/permission catalogue. |
| `PlatformAuditLog` | Immutable platform audit trail. |
| `PlatformSetting` | Key/value platform configuration. |
| `PlatformHealthEvent` | Health/error signal history. |
| `LoginHistory` | Authentication history. |

## Tests

`backend/src/test/admin.test.js` covers:

- unauthenticated and non-super-admin denial;
- bootstrap super-admin promotion and dashboard metrics;
- admin organization creation and detail;
- suspension blocks both new and legacy tenant routes, reactivation restores;
- cross-tenant member access denial;
- invitations, role changes, deactivation, reactivation, removal;
- privilege-escalation attempts by admins and managers;
- suspended user login and session denial;
- plan create/update with limits and features, and public listing honouring
  `isActive`;
- sensitive-field redaction in user/subscription/audit/health payloads;
- usage/health endpoints and recent errors;
- platform, tenant and login audit history;
- TOTP setup, enable, required-code login, and disable;
- commercial MRR excluding test subscriptions;
- global search and the permission catalogue.

Run:

```powershell
cd backend
npx vitest run src/test/admin.test.js
```

## Notes and limits

- Platform settings (`PlatformSetting`) are available to the API but the
  current UI does not expose a generic settings editor.
- MFA secrets are stored as plaintext TOTP seeds in this local-first product;
  production deployments should encrypt them at rest with a KMS key.
- Rate limiting for admin endpoints relies on the existing application
  middleware; add a dedicated limiter before exposing the console publicly.
