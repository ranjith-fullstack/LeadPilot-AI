# LeadPilot AI — Testing Plan

> Controlled phases for Modules 1–23 testing campaign.
> Strategy: evidence-first, phase-gated, regression-aware.

## Phase 0 — Environment inventory

- [x] Tool versions collected (Node 22.20.0, npm 11.6.2, Git 2.41.0, Java 8 JRE, Docker 29.8.0, Compose v5.5.1, Ollama 0.40.19, PostgreSQL 16, Vitest backend/frontend, Vite 7, Supertest).
- [x] Service availability checked (Postgres up, Ollama up, backend/frontend not running during tests).
- [x] Documentation created: `docs/testing/TESTING_ENVIRONMENT_INVENTORY.md`.
- Result: Playwright/Cypress/coverage/lint unavailability recorded.

## Phase 1 — Build, dependency, and static checks

- [ ] Backend: `prisma validate`, `prisma migrate status`.
- [ ] Backend: production start smoke (`node src/server.js`) + health endpoint.
- [ ] Frontend: `npm run build` (result: **PASS**, exit 0, 1794 modules, built in ~12s).
- [ ] Frontend: `npm test` (result: **PASS** 5 files / 54 tests).
- [ ] Backend: `npm test` full run (result: **PASS** 26 files / 307 tests).
- [ ] Dependency audit (`npm audit`) — record output; no auto-fixes without approval.
- Status: IN PROGRESS (final backend run in progress).

## Phase 2 — Unit / integration / API tests

- [ ] Backend vitest suites by module group:
  - Foundation: auth, orgs, users, teams, permissions, audit, mfa, platform.
  - CRM: leads, companies, contacts, deals, campaigns, sales, pipeline, inbox, followups, analytics.
  - AI: aiAssistant, aiClassification, aiEmail, enrichment, scoring, workflows.
  - Billing: billing, invoices, payments, customerPortal, proposals.
- [ ] Frontend vitest suites (app shell, components, feature pages).
- [ ] API coverage matrix (see `docs/testing/API_TEST_REPORT.md`).

## Phase 3 — Security tests

- [ ] Auth security (brute force, lockout, MFA, session revocation) — `backend/src/test/auth.test.js`.
- [ ] Super-admin privilege escalation — `backend/src/test/admin.test.js`.
- [ ] Tenant isolation — cross-tenant access, suspended org/user, entitlement denials — `backend/src/test/admin.test.js`, orgs tests.
- [ ] Sensitive field redaction — admin/security suites.

## Phase 4 — Browser E2E

- [ ] Playwright install decision.
- [ ] Smoke E2E: login → dashboard → admin guard.
- Status: BLOCKED until Playwright installed.

## Phase 5 — AI / email / workflow / payment / performance / a11y / responsive / browser-compat

- [ ] AI: Ollama live model tests + fallback — `AI_TEST_REPORT.md`.
- [ ] Email: mock transport — `EMAIL_TEST_REPORT.md`.
- [ ] Workflow: execution semantics — `AUTOMATION_TEST_REPORT.md`.
- [ ] Payment: mocked provider — `PAYMENT_TEST_REPORT.md`.
- [ ] Performance/load: deferred (machine resources).
- [ ] Accessibility: manual + deferred tooling.
- [ ] Responsive: viewport matrix via browser or manual.
- [ ] Browser compatibility: Chromium (+Firefox/WebKit if installable).

## Phase 6 — Business end-to-end journey

- [ ] Module 1–23 connected journey (RULE 16) — `END_TO_END_TEST_REPORT.md`.

## Phase 7 — Bug fixing, regression, final summary, release readiness, dashboard

- [ ] Bug list, severity, fixes, regression runs — `BUG_REPORT.md`, `BUG_FIX_HISTORY.md`.
- [ ] Final counts — `FINAL_TEST_SUMMARY.md`.
- [ ] Release readiness — `FINAL_RELEASE_READINESS.md`.
- [ ] Dashboard — `docs/testing/index.html`.

## Phase gates

Proceed to next phase only when previous phase evidence is recorded.
Current phase: **Phase 1 → finishing; Phase 2 running**.
