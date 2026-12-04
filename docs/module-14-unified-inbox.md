# Module 14 - Unified AI Inbox

## Overview

Module 14 provides a unified inbox for managing incoming customer emails, replies, conversations and lead communication.

## APIs

Base paths: `/api/v1/inbox` and `/api/inbox`.

- `POST /mailboxes`
- `GET /mailboxes`
- `POST /mailboxes/:id/test`
- `POST /mailboxes/:id/sync`
- `GET /conversations`
- `GET /conversations/:id`
- `PUT /conversations/:id`
- `POST /conversations/:id/reply`
- `POST /conversations/:id/forward`
- `POST /conversations/:id/assign`
- `POST /conversations/:id/read`
- `POST /conversations/:id/archive`
- `GET /search`

## Security

Tenant isolation, role checks, masked credentials, sanitized HTML and validated attachments. No automatic attachment execution.
