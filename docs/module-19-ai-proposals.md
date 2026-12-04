# Module 19 - AI Proposal and Quotation Generator

## Overview

Module 19 adds AI-powered proposal and quotation management. Users can create proposals, generate draft content with local Ollama (or deterministic fallback), edit sections and quotation items, approve proposals, create secure expiring share links, and export professional PDFs.

No paid AI APIs are used. Monetary totals are calculated on the backend with decimal-safe arithmetic; frontend totals are preview-only.

## Data model

Migration: `20261202064249_proposals`.

- `Proposal` - tenant-scoped proposal with number, type, status, customer/lead/deal relations, content fields, currency, backend-calculated totals, validity/approval/sent/viewed timestamps, AI metadata.
- `ProposalSection` - ordered, visible/custom sections for cover/body content.
- `ProposalItem` - quotation lines with quantity, unit price, discount %, tax %, and backend-calculated line totals.
- `ProposalTemplate` - reusable template metadata/default sections/terms/currency.
- `ProposalApproval` - approval records with requester/decider/comment/status.
- `ProposalActivity` - audit timeline.
- `ProposalShareLink` - secure public link; stores only `tokenHash`, expiry, revocation, view count.

Statuses: `DRAFT`, `INTERNAL_REVIEW`, `APPROVED`, `SENT`, `VIEWED`, `ACCEPTED`, `REJECTED`, `EXPIRED`.

## Backend APIs

Mounted under `/api/v1/proposals` and `/api/proposals`.

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/` | Create proposal. |
| `GET` | `/` | List proposals (filters: status, type, q, leadId, dealId). |
| `GET` | `/templates` | List templates. |
| `POST` | `/templates` | Create template. |
| `GET` | `/public/:token` | Public customer proposal view by secure token (no auth). |
| `GET` | `/:id` | Get proposal detail. |
| `PUT` | `/:id` | Update proposal. Recalculates totals from items server-side. |
| `DELETE` | `/:id` | Soft-delete proposal. |
| `POST` | `/:id/generate-ai` | Generate AI/fallback draft. |
| `POST` | `/:id/approve` | Approve proposal before sending. |
| `POST` | `/:id/export-pdf` | Export PDF. |
| `POST` | `/:id/share` | Create secure expiring share link. Requires approved/sent/viewed/accepted status. |
| `POST` | `/:id/revoke-link` | Revoke active share links. |
| `GET` | `/:id/activities` | Proposal activity timeline. |

## AI generation

- Uses existing local Ollama provider when available.
- Prompt includes existing organization/lead/deal/proposal context.
- Output is strict JSON, parsed and normalized.
- The system does not invent customer requirements, technical commitments, prices, guarantees, or timelines. Missing details are marked `[To be confirmed]` / included in `missingDetails`.
- Fallback generation produces a deterministic draft from existing data when Ollama is unavailable/invalid.

## Pricing and PDF

- Item and proposal totals are calculated in `proposals.money.js` using `decimal.js`.
- Backend ignores frontend-supplied totals.
- PDF export uses `pdfkit` server-side. It includes cover/branding/customer details, sections, quotation table, totals, page numbers, headers/footers, and signature section.

## Sharing and security

- Share links use random tokens; only SHA-256 token hashes are stored.
- Links expire and can be revoked.
- Public view marks proposal as viewed and increments view count.
- Approval is required before sharing/sending.
- Tenant isolation is enforced by organization-scoped queries and membership checks.

## Frontend

- `frontend/src/features/proposals/ProposalsPage.jsx` - dashboard, create wizard, editor, quotation editor, AI generation panel, preview, templates, activity timeline.
- `frontend/src/features/proposals/ProposalPublicPage.jsx` - public customer view.
- Routes: `/proposals`, `/proposals/:id`, public `/proposal/:token`.
- Navigation entry added to Workspace.

## Tests

`backend/src/test/proposals.test.js` covers:

- Proposal creation and backend pricing calculation.
- Frontend totals ignored on update.
- Discount/tax decimal-safe calculation.
- AI generation with valid mocked Ollama output.
- Fallback generation when AI unavailable.
- Approval required before sharing, share/revoke/expiry.
- PDF export.
- Tenant isolation and unauthorized access.
- Listing and activity timeline.

## Known limitations

- PDF layout is programmatic with `pdfkit`; complex rich-text formatting is limited to plain/bulleted text.
- Public customer acceptance/rejection workflow is not fully implemented as a signed action; status supports accepted/rejected.
- Template management is minimal (create/list) and can be extended.
- Share-link sending uses copyable public URL; no email-send integration is wired in this module.