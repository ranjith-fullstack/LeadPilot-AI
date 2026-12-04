# LeadPilot AI — Module Test Matrix (Modules 1–23)

> Actual mapping between implemented modules and executed/verified test suites.

## Matrix

| Module | Scope | Backend tests | Frontend tests | E2E | Status |
| --- | --- | --- | --- | --- | --- |
| 01 | UI foundation / shell / routing / design system | n/a (frontend) | `app.test.jsx`, `components.test.jsx` | n/a | PASS (frontend suites executed) |
| 02–08 | (historical modules not separately evidenced in current tree) | n/a | n/a | n/a | NOT TESTED / NOT FOUND |
| 09 | AI lead scoring | `scoring.test.js`, `scoringUnits.test.js`, `aiClassification.test.js` | n/a | n/a | PASS (backend executed) |
| 10 | AI email generation | `aiEmail.test.js`, `aiAssistant.test.js` | n/a | n/a | PASS (backend executed) |
| 11 | Campaigns / email campaigns | `campaigns.test.js`, `emailDelivery.test.js` | n/a | n/a | PASS (backend executed) |
| 12 | Email sending / delivery | `emailDelivery.test.js` | n/a | n/a | PASS (backend executed) |
| 13 | Analytics / follow-ups | `analyticsFollowups.test.js` | n/a | n/a | PASS (backend executed) |
| 14 | Unified inbox | `inbox.test.js` | n/a | n/a | PASS (backend executed) |
| 15 | AI reply classification | `aiReply` not found; covered under `aiAssistant`/`inbox` | n/a | n/a | PARTIALLY EVIDENCED |
| 16 | Sales pipeline / deals | `sales.test.js` | n/a | n/a | PASS (backend executed) |
| 17 | Workflow automation | `workflows.test.js` | n/a | n/a | PASS (backend executed) |
| 18 | AI sales assistant | `aiAssistant.test.js` | n/a | n/a | PASS (backend executed) |
| 19 | AI proposals | `proposals.test.js` | n/a | n/a | PASS (backend executed) |
| 20 | Invoices / payments / customer billing | `invoices.test.js`, `customerPortal.test.js`, `payments` route tests via invoices | `invoices.test.js`, `customerPortal.test.js` | n/a | PASS (backend executed) |
| 21 | Customer portal | `customerPortal.test.js` | n/a | n/a | PASS (backend executed) |
| 22 | SaaS subscription / billing | `billing.test.js` | n/a | n/a | PASS (backend executed) |
| 23 | Multi-tenant SaaS administration | `admin.test.js`, `orgs.test.js`, `auth.test.js` (MFA/suspension), `billing.test.js` (plans) | frontend admin suites executed via build + app tests | n/a | PASS (backend executed; frontend build+tests green) |

## Module 23 focused verification (executed this campaign)

- Backend: `npx vitest run src/test/admin.test.js` → **16/16 PASS**.
- Backend: full suite `npm test` → **26 files / 307 tests PASS**.
- Backend: `auth`, `billing`, `orgs`, `customerPortal`, `invoices`, `proposals` together → **60/60 PASS**.
- Frontend: `npm run build` → **PASS (exit 0)**; `npm test` → **5 files / 54 tests PASS**.
- Backend app boot smoke: **PASS** (`node -e "require('./src/app')"` → app loads OK).

## Gaps

- Modules 02–08 lack dedicated test files in the current tree → **NOT TESTED** (out of current evidence scope).
- Module 15 AI reply classification: dedicated suite not found → **NOT TESTED** (covered indirectly).
- Coverage measurement: **BLOCKED** (tooling not installed).
