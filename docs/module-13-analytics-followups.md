# Module 13 - Email Analytics and Follow-up Automation

## Overview

Module 13 adds campaign analytics and a configurable follow-up automation engine. Opens and clicks are not treated as guaranteed engagement.

## APIs

Analytics base: `/api/v1/analytics` and `/api/analytics`.

- `GET /overview`
- `GET /campaigns`
- `GET /campaigns/:id`
- `GET /trends`

Follow-ups base: `/api/v1/followups` and `/api/followups`.

- `POST /rules`
- `GET /rules`
- `PUT /rules/:id`
- `DELETE /rules/:id`
- `POST /:id/approve`
- `POST /:id/cancel`
- `GET /executions`
- `POST /leads/:leadId/engagement`

## Safety

Idempotency keys, stop conditions, approval requirements, suppression checks and audit events.
