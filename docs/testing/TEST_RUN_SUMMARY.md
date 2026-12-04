# LeadPilot AI — Test Run Summary

> Unique run ID: `E2E-RUN-20261204-0836` (Module 23 live E2E flow)
> Generated: 2026-12-04

## Live E2E run records

### E2E-001 — User registration

- Module: 01 / auth foundation
- Category: End-to-end
- Test description: Register a new user via `POST /api/v1/auth/register`.
- Test input: `{ firstName: "Demo", lastName: "Tester", email: "demo-e2e-live-002@example.com", password: "DemoPass123!", acceptTerms: true }`
- Expected result: HTTP 201, `success: true`, message "Registration successful. Please verify your email.", user payload with `status: PENDING`.
- Actual result: `{"success":true,"message":"Registration successful. Please verify your email.","data":{"user":{"id":"a8dc60da-ad90-42f5-b56a-058db60259d7","firstName":"Demo","lastName":"Tester","email":"demo-e2e-live-002@example.com","status":"PENDING","emailVerified":false,"emailVerifiedAt":null,"isSuperAdmin":false,"mfaEnabled":false,"lastLoginAt":null,"createdAt":"2026-12-04T08:32:41.343Z"}},"errors":null,"timestamp":"2026-12-04T08:32:41.352Z"}`
- Status: **PASS**
- Duration: ~1.2s
- Evidence file: `test-results/logs/lp-e2e-logs.md` (server console capture)
- Error details: none.
- Fix details: none (validation error with missing `acceptTerms` was resolved by adding required field).

### E2E-002 — User login

- Module: 01 / auth
- Category: End-to-end
- Test description: Login with registered credentials via `POST /api/v1/auth/login`.
- Test input: `{ email: "demo-e2e-live-002@example.com", password: "DemoPass123!" }`
- Expected result: HTTP 200, `success: true`, `data.accessToken` + `data.user`.
- Actual result: `{"success":true,"message":"Login successful","data":{"accessToken":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...","user":{"id":"a8dc60da-...","status":"PENDING",...}},"errors":null,"timestamp":"2026-12-04T08:32:42.146Z"}`
- Status: **PASS**
- Duration: ~0.9s
- Evidence file: `test-results/logs/login-e2e-out.json`

### E2E-003 — Authenticated profile fetch

- Module: 01 / auth
- Category: End-to-end
- Test description: Fetch current user via `GET /api/v1/auth/me` with Bearer token.
- Test input: Bearer access token from E2E-002.
- Expected result: HTTP 200, `success: true`, user payload.
- Actual result: `STATUS=200` → `{"success":true,"message":"OK","data":{"id":"a8dc60da-ad90-42f5-b56a-058db60259d7","firstName":"Demo","lastName":"Tester","email":"demo-e2e-live-002@example.com","status":"PENDING","emailVerified":false,"isSuperAdmin":false,"mfaEnabled":false},...}`
- Status: **PASS**
- Duration: ~0.4s

### E2E-004 — Organization creation

- Module: 23 (multi-tenant administration) / org foundation
- Category: End-to-end
- Test description: Create organization via `POST /api/v1/organizations`.
- Test input: `{ name: "Demo E2E Org", website: "", industry: "", country: "", timezone: "" }`
- Expected result: HTTP 201, org created with `status: ACTIVE`.
- Actual result: `{"success":true,"message":"Organization created","data":{"organization":{"id":"02289288-28f8-40c9-ae87-8b07e26ba34f","name":"Demo E2E Org","slug":"demo-e2e-org","status":"ACTIVE",...}},"errors":null,"timestamp":"2026-12-04T08:35:48.333Z"}`
- Status: **PASS**
- Duration: ~0.8s

### E2E-005 — Tenant dashboard summary

- Module: 01 / dashboard
- Category: End-to-end
- Test description: Fetch tenant dashboard via `GET /api/v1/dashboard/summary?organizationId=<orgId>`.
- Test input: Bearer token + `organizationId=02289288-28f8-40c9-ae87-8b07e26ba34f`.
- Expected result: HTTP 200, `success: true`, dashboard metrics.
- Actual result: `DASHBOARD_SUCCESS=True` → data with `totalLeads:0, newLeads:0, verifiedLeads:0, qualifiedLeads:0, comparison:{...}, range:{from,to}`.
- Status: **PASS**
- Duration: ~0.5s

## Campaign totals (executed evidence)

| Category | Executed | Passed | Failed | Blocked | Not tested |
| --- | --- | --- | --- | --- | --- |
| Backend unit/integration/API | 307 + 16 + 60 | 383 | 0 | 0 | — |
| Frontend unit/component | 54 | 54 | 0 | 0 | — |
| Build | 2 | 2 | 0 | 0 | — |
| Live E2E (this run) | 5 | 5 | 0 | 0 | — |
| **Total executed** | | **441** | **0** | **0** | **—** |

## Status

- Backend full suite (final state): **PASS** — 26 files / 307 tests.
- Module 23 admin suite: **PASS** — 16/16.
- Module 20–23 regression set: **PASS** — 60/60.
- Frontend suite: **PASS** — 54/54.
- Frontend build: **PASS** — exit 0.
- Live E2E register→login→me→org→dashboard: **PASS** — 5/5.
- No failures across executed tests.

## Open items

- Browser E2E (Playwright) not executed — tooling not installed (see inventory).
- Coverage tooling not installed — measurement not executed.
