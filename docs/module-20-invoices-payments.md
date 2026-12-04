# Module 20 - Invoice and Payment Management

## Overview

Module 20 adds tenant-scoped invoicing and payment management. It supports manual invoice creation, generation from proposals, approval/issue workflow, PDF export, manual payment recording, refunds/credit notes, overdue tracking, and a provider-independent payment adapter architecture with webhook verification and idempotency.

No paid payment APIs are used by default. Manual payment recording is supported. Provider adapters can be configured; secrets are encrypted at rest. No card numbers, CVV, or sensitive payment credentials are stored.

## Data model

Migration: `20261204062242_invoices_payments`.

- `Invoice` - invoice number, customer/lead/deal/proposal refs, billing/tax info, dates, currency, backend-calculated totals, amount paid, outstanding, status, audit fields.
- `InvoiceItem` - line items with decimal-safe backend-calculated totals.
- `InvoicePayment` - payment records against invoices (manual or verified provider).
- `PaymentTransaction` - provider/webhook/manual transaction ledger with idempotency key, webhook event ID, signature verification flag, payload hash.
- `InvoiceCreditNote` - controlled refund/adjustment record.
- `InvoiceReminder` - reminder records (upcoming due, due date, overdue, confirmation, receipt).
- `InvoiceActivity` - audit trail.
- `PaymentProviderConfig` - configurable provider adapter settings; secrets/webhook secrets encrypted.

Statuses:
- Invoice: `DRAFT`, `PENDING_APPROVAL`, `ISSUED`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, `CANCELLED`, `REFUNDED`.
- Payment: `PENDING`, `SUCCESSFUL`, `FAILED`, `REFUNDED`, `PARTIALLY_REFUNDED`.

## Backend APIs

Invoices (`/api/v1/invoices`, `/api/invoices`):
- `POST /` create invoice
- `GET /` list invoices
- `GET /overdue` overdue invoices
- `GET /:id` invoice detail
- `PUT /:id` update draft/pending invoice (issued financial docs are not silently altered)
- `POST /:id/approve` approve
- `POST /:id/issue` issue (requires approval)
- `POST /:id/export-pdf` export PDF
- `POST /:id/payments` record payment
- `GET /:id/payments` invoice payments
- `GET /:id/activities` audit/activity timeline
- `GET /payment-providers` list provider configs
- `POST /payment-providers` save provider config

Payments (`/api/v1/payments`, `/api/payments`):
- `GET /` list payments
- `POST /:id/refund` refund payment (creates credit note and updates balances)
- `POST /webhooks/:provider` provider webhook (signature verified, idempotent)

## Financial controls

- Decimal-safe calculations via `decimal.js`.
- Backend recalculates totals; frontend totals are display-only.
- Prevents negative amounts, currency mismatch, duplicate transaction IDs, and overpayments.
- Issued invoices have activity/audit records and are protected from direct silent edits.
- Webhooks require signature verification and use idempotency keys/event IDs.
- Payment provider secrets are encrypted with AES-256-GCM (`APP_ENCRYPTION_KEY`/`AUTH_SECRET` fallback).

## Frontend

- `frontend/src/features/invoices/InvoicesPage.jsx`: dashboard, summary, revenue chart, invoice list, overdue tab, create invoice modal, detail view, payment history, payment recording modal, PDF export, provider settings.
- Service: `frontend/src/features/invoices/services/invoicesService.js`.
- Routes/nav: `/invoices`, `/invoices/:id`, sidebar "Invoices".

## Tests

`backend/src/test/invoices.test.js` covers:
- Invoice creation and tax/discount calculations.
- Partial and full payments.
- Overpayment, negative amount, duplicate transaction, currency mismatch prevention.
- Refund and balance updates.
- Overdue listing/status.
- PDF export.
- Tenant isolation.
- Webhook invalid signature, valid signature, and idempotency.

## Verification

- `npm.cmd test -- src/test/invoices.test.js` — 8 passed.
- `npm.cmd test -- src/test/proposals.test.js` — 9 passed (Module 19 verified).
- Frontend build passed.