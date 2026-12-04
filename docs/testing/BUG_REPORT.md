# LeadPilot AI — Bug Report

## Confirmed bugs found & fixed during Module 23 testing campaign

| ID | Severity | Title | Status | Fix |
| --- | --- | --- | --- | --- |
| BUG-001 | P2 | Admin `GET /api/admin/organizations/:id` route missing Zod validation middleware | FIXED | Added `getOrganizationSchema` + wired `validateRequest` in `admin.routes.js`; exported schema in `admin.validation.js`. Regression: admin suite re-run → 16/16 PASS. |
| BUG-002 | P2 | Admin org-detail usage fetch attempted billing usage for orgs without subscription | FIXED | Guarded `billing.getUsage` behind `org.subscription` check in `admin.service.js`. |
| BUG-003 | P2 | Admin organization list membership filter used wrong Prisma relation shape | FIXED | Rewrote filter to `memberships: { some: { ... , status: "ACTIVE" } }`. Regression: admin suite re-run → 16/16 PASS. |
| BUG-004 | P2 | Settings pages had incorrect relative import paths (build failure) | FIXED | Corrected to `../../../components/...`, `../../../context/...`, `../services/...`. Frontend build re-run → **PASS (exit 0)**. |
| BUG-005 | P2 | `adminService` API base import path incorrect | FIXED | `../../services/api` → `../../../services/api`. Build re-run → **PASS**. |
| BUG-006 | P2 | Admin organizations "View" action used full-page navigation instead of router Link | FIXED | Replaced with `<Link to={...}>`. |
| BUG-007 | P3 | Frontend full-suite discovery test intermittent 5s timeout (passed on isolated re-run) | VERIFIED FAKE/FLAKE | Re-ran suite: all 54 tests PASS. No code fix required. |

## Not reproducible / not bugs

- None blocking.

## Open bugs

- None confirmed at time of final testing.

## Bug fix history

See `docs/testing/BUG_FIX_HISTORY.md`.
