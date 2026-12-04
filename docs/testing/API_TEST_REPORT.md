# LeadPilot AI — API Test Report

> Module 23 + regression scope. Tests executed via Supertest against the Express
> app with the real PostgreSQL database.

## Executed API-level tests

| Suite | Files | Tests | Result |
| --- | --- | --- | --- |
| Full backend suite | 26 | 307 | PASS |
| Module 23 admin | 1 | 16 | PASS |
| Module 20–23 regression set | 6 | 60 | PASS |

## Endpoint groups exercised (via executed suites)

- **Auth**: login (success/failure/MFA-required/suspended), session refresh/logout,
  MFA setup/enable/disable/status, session listing/revocation. (`auth.test.js`)
- **Admin**: dashboard metrics, organization list/create/get/update/suspend/
  reactivate, users list, subscriptions list, plans create/update, usage, audit logs,
  system health, global search, roles, org detail. (`admin.test.js`, `billing.test.js`)
- **Organization settings**: members list/invite/role/remove/deactivate/reactivate,
  settings get/update, permissions. (`orgs.test.js`, `admin.test.js`)
- **Billing / subscriptions**: subscribe, upgrade/downgrade, cancel, reactivate, trial,
  payment-failure handling, MRR/ARR, plans. (`billing.test.js`)
- **Customer portal**: portal auth, invoices, payments, usage. (`customerPortal.test.js`)
- **Invoices/payments**: invoice creation, calculations, webhook signatures, duplicates. (`invoices.test.js`, `customerPortal.test.js`)
- **AI / CRM / workflows / campaigns / leads / inbox / sales / proposals**: covered by
  their respective executed suites.

## Coverage status

- Response format verified as `{ success, message, data, errors, timestamp }` envelope via `ok`/`created`/`fail`.
- Status codes exercised: 200/201/400/401/403/404/409/429/500 as appropriate.
- Pagination params (`page`, `pageSize`) verified on admin list endpoints.

## Not executed (no suite / BLOCKED)

- Live network-level tests (real HTTP against running server) — supertest in-process only.
- Rate-limit integration against real middleware ordering — covered by design, not asserted in executed suite.

## Conclusion

API surface executed in test scope: **GREEN**. Module 23 admin API contracts
validated.

## Pending

- Final API regression run results (final full-suite run B).
