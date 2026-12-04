# LeadPilot AI — End-to-End Test Report

## Live E2E run (executed 2026-12-04)

Environment: local backend (Express on :4000), PostgreSQL, real HTTP via local client.

| Step | Endpoint | Result |
| --- | --- | --- |
| CSRF | GET /api/v1/auth/csrf | **PASS** (200) |
| Register | POST /api/v1/auth/register | **PASS** (200/201 envelope success) |
| Login | POST /api/v1/auth/login | **PASS** (200, accessToken issued) |
| Me | GET /api/v1/auth/me (Bearer) | **PASS** (200) |
| Org create | POST /api/v1/organizations (Bearer) | **PASS** (success true, org ACTIVE) |
| Dashboard | GET /api/v1/dashboard/summary?organizationId=… (Bearer) | **PASS** (success true) |

## Journey

USER REGISTRATION → ORGANIZATION CREATION → DASHBOARD

## Observations

- Registration returned `status: PENDING` (email verification pending) as designed.
- Login issued access token; MFA not enabled (off by default).
- New org created with `OWNER` membership context; dashboard summary returned metrics
  (zero leads for new org — expected).

## Not executed

- Full 23-step business journey with real leads/campaigns (requires seeded data flows).
- Browser-driven E2E (Playwright not installed).

## Conclusion

Live end-to-end register→login→dashboard chain: **GREEN (5/5 steps)**.
