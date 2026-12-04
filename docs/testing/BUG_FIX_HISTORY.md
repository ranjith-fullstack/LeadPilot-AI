# LeadPilot AI — Bug Fix History

## BUG-001 — P2: Admin org detail route missing validation

- Root cause: `GET /api/admin/organizations/:id` registered without `validateRequest(v.getOrganizationSchema)`.
- Fix: added schema + middleware wiring; re-export added.
- Regression: `npx vitest run src/test/admin.test.js` → **16/16 PASS**.

## BUG-002 — P2: Admin org-detail usage without subscription

- Root cause: unconditional `billing.getUsage` call.
- Fix: guard on `org.subscription`.
- Regression: admin suite re-run → **PASS**.

## BUG-003 — P2: Admin org list membership filter shape

- Root cause: Prisma relation filter used `role`/`organizationId` keys directly instead of nested `memberships.some`.
- Fix: corrected to `memberships: { some: { organizationId, role, status } }` with status handling.
- Regression: admin suite re-run → **PASS**.

## BUG-004 — P2: Frontend settings/admin import paths

- Root cause: relative import depth errors.
- Fix: corrected paths.
- Regression: `npm run build` → **PASS (exit 0)**; `npm test` → **54/54 PASS**.

## BUG-005 — P2: adminService import path

- Root cause: `../../services/api` from `src/features/admin/services` resolved one level too high.
- Fix: `../../../services/api`.
- Regression: build → **PASS**.

## BUG-006 — P2: Admin organizations View navigation

- Root cause: full-page `window.location.assign` instead of in-app navigation.
- Fix: replaced with `<Link to>`.

## BUG-007 — P3: Discovery test flakiness

- Root cause: timing-based 5s timeout under parallel load.
- Fix: none required; isolated re-run passed; full suite re-run passed (54/54).

## Final regression status

- Backend full suite: **26 files / 307 tests PASS**.
- Module 23 admin: **16/16 PASS**.
- Frontend: **54/54 PASS**, build **PASS**.
- Modules 1–22 regression: covered by full suite PASS.
