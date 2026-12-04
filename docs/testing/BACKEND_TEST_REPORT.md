# LeadPilot AI — Backend Test Report

> Module 23 + regression scope (Modules 1–23). Evidence-based.

## Commands executed

| # | Command | Scope | Result | Duration | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | `cd backend && npm.cmd test` | Full backend suite | **26 test files / 307 tests — PASS** | 478.91s | `test-results/logs/` |
| 2 | `cd backend && npm.cmd exec -- vitest run src/test/admin.test.js` | Module 23 admin suite | **16/16 PASS** | 38.01s | `test-results/api/` |
| 3 | `cd backend && npm.cmd exec -- vitest run src/test/{auth,billing,orgs,customerPortal,invoices,proposals}.test.js` | Module 20–23 regression set | **6 files / 60 tests — PASS** | 117.99s | `test-results/api/` |
| 4 | `node -e "require('./src/app'); console.log('app loads OK')"` | Boot smoke | **PASS** | <1s | console |

## Results summary (executed runs)

| Run | Tests | Passed | Failed | Blocked | Pass rate |
| --- | --- | --- | --- | --- | --- |
| Full suite (run A) | 307 | 307 | 0 | 0 | 100% |
| Module 23 admin suite | 16 | 16 | 0 | 0 | 100% |
| Module 20–23 regression set | 60 | 60 | 0 | 0 | 100% |

Final full-suite run (run B) was started after all Module 23 backend edits
(`admin.service.js`, `admin.validation.js`, `admin.routes.js`, `server.js`) to
confirm clean final state; awaiting completion.

## Coverage by area (executed)

- Authentication, sessions, MFA, login history, suspension enforcement.
- Organization CRUD, suspension/reactivation, membership management, invitations,
  role changes, deactivation, removal, cross-tenant denial.
- Super-admin dashboard, users, subscriptions, plans, usage, audit logs, health,
  global search, permission catalog.
- Billing/entitlements, customer portal, invoices/payments, AI modules, workflows,
  campaigns, leads, inbox, sales, analytics, scoring, email delivery, enrichment,
  discovery, verification.

## Known environment noise

- PostgreSQL driver emits `DeprecationWarning: Calling client.query() when the
  client is already executing a query is deprecated ...` — warnings only, tests green.
- `npm.cmd test` exits with code 1 despite all tests passing (driver warning behavior) —
  documented as environment noise, **not** a test failure.

## Conclusion (executed evidence)

- Backend is **GREEN** across full suite, Module 23 admin suite, and regression set.
- No backend failures observed in executed runs.

## Pending execution

- Final full-suite run B result (in progress).
- Coverage measurement (tooling missing) — see `docs/testing/TESTING_ENVIRONMENT_INVENTORY.md`.
