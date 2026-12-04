# Module 21 - Customer Portal

## Overview

Module 21 adds a secure, separate customer-facing portal. Customers can activate invited accounts, sign in, view proposals and invoices, make proposal decisions, track projects, message the team, and manage their profile. The portal uses its own `CustomerAccount` identity and JWT type (`customer_portal`) and never exposes internal user accounts.

## Data model

Migration: `20261204064521_customer_portal`.

- `CustomerAccount` - customer identity scoped to organization/lead, secure password hash, profile, notification prefs, status, verification/activation timestamps.
- `CustomerInvitation` - hashed expiring invitation tokens.
- `CustomerSession` - hashed refresh-token sessions for portal auth.
- `CustomerProject` - basic project tracking for a customer.
- `CustomerMilestone` - project milestones.
- `CustomerMessage` - customer/staff/system messages with attachments JSON.
- `CustomerNotification` - customer notifications.
- `CustomerPasswordResetToken` - hashed expiring reset tokens.
- `CustomerEmailVerificationToken` - hashed expiring verification tokens.

Existing `Proposal`, `Invoice`, and `Lead` models are reused for customer-scoped data access.

## Backend APIs

Portal (`/api/v1/customer`, `/api/customer`):
- `POST /auth/activate`
- `POST /auth/login`
- `POST /auth/logout`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`
- `POST /auth/verify-email`
- `GET /dashboard`
- `GET /proposals`
- `GET /proposals/:id`
- `GET /proposals/:id/pdf`
- `POST /proposals/:id/accept`
- `POST /proposals/:id/reject`
- `POST /proposals/:id/request-changes`
- `GET /invoices`
- `GET /invoices/:id`
- `GET /invoices/:id/pdf`
- `GET /invoices/:id/receipt`
- `GET /projects`
- `GET /projects/:id`
- `POST /messages`
- `GET /messages`
- `GET /profile`
- `PUT /profile`

Internal staff endpoint:
- `POST /api/v1/customer-portal/invitations` - create customer invitation (authenticated internal user).

## Security and controls

- Separate customer auth (`customerAuthenticate`) and customer JWT type; internal tokens are rejected.
- Record-level authorization: all proposal/invoice/project/message/profile queries scoped by `organizationId` and customer account/lead/email ownership.
- Passwords hashed with bcrypt; invitation/reset/verification tokens hashed and expiring.
- Proposal accept/reject requires explicit confirmation and records ProposalActivity with customer account, email, decision, and timestamp.
- CSRF protection applies globally; portal uses CSRF tokens. Rate limiting applied to auth endpoints.
- No internal user accounts exposed. Profile updates only allow permitted fields.
- Invoice responses include only safe payment provider link metadata (no secrets).

## Frontend

Separate portal routes/layout under `/portal/*`:
- `/portal/login`, `/portal/activate`, `/portal/forgot-password`, `/portal/reset-password`
- `/portal/dashboard`, `/portal/proposals`, `/portal/invoices`, `/portal/projects`, `/portal/messages`, `/portal/profile`

Features: dashboard cards, proposal viewer with PDF download/accept/reject/request changes, invoice viewer with PDF/receipt/payment history/payment links, project progress/milestones/files/deliverables, message center, profile settings. Responsive layout with dedicated portal navigation.

## Tests

`backend/src/test/customerPortal.test.js` covers:
- Invitation activation and authentication.
- Password reset.
- Proposal view, confirmation-required decision, audit metadata.
- Invoice access, PDF/receipt download, payment data privacy.
- Customer isolation and unauthorized requests.
- Messages/attachments and profile update field protection.

## Verification

- `npm.cmd test -- src/test/customerPortal.test.js` - 6 passed.
- `npm.cmd test -- src/test/proposals.test.js src/test/invoices.test.js` - 17 passed (Modules 19, 20).
- `npm.cmd test -- src/test/inbox.test.js` - 5 passed (Module 14).
- `frontend npm.cmd run build` - passed.