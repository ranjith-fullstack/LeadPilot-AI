# Module 22 — SaaS Subscription and Billing System

LeadPilot AI now has a provider-independent subscription engine on top of the
existing organization, invoice, and payment models. It does not replace
Module 20 invoices (customer billing); it adds platform billing (what an
organization pays LeadPilot AI).

## What was built

- Configurable plan catalogue with monthly/annual prices, trial days, feature
  flags, and usage/user/lead/campaign/AI/API/storage limits.
- Full subscription lifecycle: trial, active, past due, suspended, cancelled,
  expired; start trial, subscribe, upgrade, downgrade, renew, cancel,
  reactivate, and payment-failure handling.
- Central backend entitlement service (`canCreateLead`, `canGenerateAI`,
  `canCreateCampaign`, `canUseWorkflowAutomation`, `canInviteTeamMember`, ...).
- Atomic usage counters with row-level locking, quota enforcement, historical
  usage records, and non-negative counters.
- Provider-independent billing adapter (`manual` test billing by default) with
  HMAC webhook verification and idempotent event processing.
- Billing dashboard, pricing/plan comparison page, checkout, upgrade/downgrade,
  usage meters, billing/payment history, cancellation, and payment-failure
  notices in the React app.
- Admin plan editor for prices and limits.

## Data model

Migration: `backend/prisma/migrations/20261204072750_subscription_billing`.

| Model | Purpose |
| --- | --- |
| `SubscriptionPlan` | Plan catalogue: code, name, currency, monthly/annual price, trial days, all limits, public/active flags, sort order. |
| `SubscriptionFeature` | Per-plan feature flags (`key`, `label`, `included`, optional `limitValue`). |
| `OrganizationSubscription` | One row per organization (`organizationId` is unique), plan, status, interval, current period, trial end, cancellation/suspension/past-due timestamps, provider IDs. |
| `SubscriptionInvoice` | Platform invoices (`SUB-YYYY-NNNN`) with period, totals, line items, status, provider references. |
| `SubscriptionPayment` | Payment attempts with provider, idempotency key, amount, status, failure reason. |
| `UsageRecord` | Append-only history of usage increments per metric. |
| `UsageCounter` | Fast current-period counter, unique on `(organizationId, metric, periodKey)`. |
| `SubscriptionEvent` | Audit trail and idempotency ledger (`organizationId + idempotencyKey` unique). |

### Seed plans

The first call to `GET /api/billing/plans` seeds four admin-editable plans when
the table is empty: **FREE**, **STARTER**, **PROFESSIONAL**, **BUSINESS**.
Seed values are only an initial catalogue — enforcement always reads the plan
row from the database. No plan limits are hardcoded in feature code.

## Lifecycle rules

| Action | Behaviour |
| --- | --- |
| Auto-provision | Every organization gets a FREE trial subscription on first billing access, so entitlement checks are deterministic. |
| Start trial | `POST /api/billing/trial` sets `TRIAL`, `trialEndsAt`, current period = trial window. |
| Subscribe | `POST /api/billing/subscribe` with `confirm: true`; paid plans create an invoice + payment attempt. Free plans activate without a charge. |
| Upgrade | Immediate plan change; prorated invoice for the unused portion of the current period. |
| Downgrade | Scheduled for `currentPeriodEnd` via `metadata.pendingPlanId`; applied on renewal. |
| Renew | Extends the period, applies any pending downgrade, creates and settles a renewal invoice. |
| Cancel | Default: `cancelAtPeriodEnd: true`; `immediate: true` ends access now. |
| Reactivate | Clears cancellation, restores `ACTIVE`, extends an expired period. |
| Payment failure | `PAST_DUE`; after 7-day grace (`PAST_DUE_GRACE_DAYS`) time-based refresh moves it to `SUSPENDED`. |

Lifecycle transitions derived from time (trial expiry, cancellation effective
date, past-due suspension) are recalculated on subscription reads, so status is
accurate even without a cron job.

## Billing safety

- **Explicit authorization** — paid subscribe/upgrade requires `confirm: true`;
  no automatic charge occurs without it.
- **Idempotency** — subscribe/change/cancel/renew accept an `idempotencyKey`;
  `SubscriptionEvent` has a unique `(organizationId, idempotencyKey)`.
  Payments are unique on `(organizationId, provider, idempotencyKey)`.
- **No duplicate subscriptions** — `organizationId` is unique; concurrent
  create attempts fall back to the existing row.
- **Webhook security** — HMAC-SHA256 signature verification with a constant-time
  compare; provider event IDs are stored as idempotency keys so replays return
  `{ duplicate: true }` and do not double-post payments.
- **Atomic usage** — `SELECT … FOR UPDATE` on the counter row inside a
  transaction; over-limit increments are rejected without changing the stored
  value; negative results clamp to zero.
- **Accurate dates** — all billing math uses UTC, month-end clamping, and the
  stored interval. Organization timezone is display-only.
- **Audit** — every state change writes a `SubscriptionEvent`; the admin plan
  editor also records a `PLAN_UPDATED` event.
- **Request validation** — Zod schemas validate all billing payloads.

## Backend APIs

Mounted at both `/api/billing/...` and `/api/v1/billing/...`.

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/plans` | Public (private catalogue requires admin) | List active plans with features and limits. |
| GET | `/subscription` | Member | Current subscription + entitlement summary. |
| GET | `/entitlements` | Member | Feature/limit checks for the organization. |
| GET | `/dashboard` | Member | Subscription, usage, invoices, payments, events, upgrades/downgrades. |
| POST | `/trial` | Admin/Owner | Start a trial on a plan. |
| POST | `/subscribe` | Admin/Owner | Activate a plan (paid plans require `confirm`). |
| POST | `/upgrade` | Admin/Owner | Immediate upgrade with proration. |
| POST | `/downgrade` | Admin/Owner | Schedule a downgrade at period end. |
| POST | `/cancel` | Admin/Owner | Cancel at period end or immediately. |
| POST | `/reactivate` | Admin/Owner | Undo cancellation / restore access. |
| POST | `/renew` | Admin/Owner | Renew and settle the next period (test billing). |
| GET | `/invoices` | Member | Subscription invoices. |
| GET | `/payments` | Member | Subscription payments. |
| GET | `/usage` | Member | Current usage meters + historical usage. |
| POST | `/usage` | Member | Record a usage increment/decrement (limit-enforced). |
| PUT | `/plans/:id` | Admin/Owner | Edit prices, trial, and limits. |
| POST | `/webhooks/:provider` | Signature | Provider webhook (no CSRF; signature-verified). |

`organizationId` may be passed in the query/body; otherwise the caller's first
active membership is used. Every write requires `ADMIN` or `OWNER`; reads
require an active membership.

### Entitlements and usage

`src/modules/billing/billing.entitlements.js` is the single source of truth:

```js
const { loadEntitlements } = require("./billing.entitlements");
const { entitlements } = await loadEntitlements(prisma, organizationId);
entitlements.assertFeature("workflow_automation", "Workflow automation");
entitlements.assertWithinLimit("leads", 1);
```

`assertWithinLimit` returns `402 SUBSCRIPTION_INACTIVE` for unusable
subscriptions and `429 USAGE_LIMIT_REACHED` at quota.

Reference integrations: lead creation reserves the `leads` metric and releases
it if the insert fails; campaign creation reserves `campaigns`. Other modules
can call `billing.enforceUsage` / `billing.releaseUsage` the same way.

### Provider adapters

`src/modules/billing/providers/` defines a `SubscriptionProvider` contract
(`createPaymentIntent`, `verifyWebhook`, `normalizeWebhook`,
`supportsAutoCharge`). `manual` is the default test adapter; any other provider
name uses the generic HMAC-signed adapter until a dedicated gateway adapter is
added. The engine never imports a gateway SDK directly.

## Frontend

Feature folder: `frontend/src/features/billing/`.

- `/pricing` — public pricing page with monthly/annual toggle, plan cards,
  comparison table, and checkout modal (explicit authorization required).
- `/billing` — subscription dashboard: current plan/status, renewal/trial dates,
  payment-failure and cancellation notices, entitlement list, usage meters,
  invoice/payment history, upgrade/downgrade shortcuts, subscription activity,
  cancellation modal, and an admin-only plan editor.
- `/billing/plans` — the same pricing/checkout UI inside the authenticated app.
- Sidebar entry **Billing** in the System section.

The frontend only hides controls; every restriction is re-checked by the
backend.

## Tests

`backend/src/test/billing.test.js` (14 tests):

- plan catalogue seeding and serialization
- auto-provision + trial activation
- explicit-confirmation requirement for paid plans
- subscribe with invoice + test payment
- immediate upgrade / scheduled downgrade
- cancel at period end + reactivate
- renewal and period extension
- payment failure → past due → suspended after grace
- usage limits, decrements, and non-negative counters
- concurrent usage increments never exceed the limit
- feature entitlement checks and inactive-subscription blocking
- admin plan price/limit editing
- unauthorized and cross-organization access
- webhook signature verification and duplicate-event protection
- dashboard payload (usage, invoices, upgrades)

Run:

```powershell
cd backend
npm.cmd test -- src/test/billing.test.js
```

## Configuration

| Variable | Purpose |
| --- | --- |
| `BILLING_WEBHOOK_SECRET` | Default webhook secret when no provider config is stored. |
| `CSRF_ENABLED` | Webhooks bypass CSRF by path; all other billing writes require it. |

Payment provider records use the existing `PaymentProviderConfig` model
(`provider`, `isActive`, `testMode`, encrypted secrets). Billing defaults to
test mode and does not charge automatically.

## Known limitations

- Only test/manual billing is fully wired; a real gateway adapter still needs
  a concrete implementation behind the provider contract.
- Renewal is exposed as an authenticated action (and via webhook) rather than a
  scheduled worker. A production deployment should run a daily cron/worker that
  calls the same `renewSubscription` / `refreshLifecycle` logic.
- Downgrades are scheduled; proration is applied to upgrades only (a product
  decision, not a technical limitation).
- Usage integrations are demonstrated for leads and campaigns; AI, email, API,
  workflow, and storage metrics are recorded by the engine but their existing
  modules do not yet call `enforceUsage`.

## Verified existing modules

- Module 20 (proposals + invoices): re-run green.
- Module 21 (customer portal): re-run green.
