# Module 11 - Email Campaign Management

## Overview

Module 11 organizes leads and email drafts into reviewable outreach campaigns. Campaigns never send email automatically. Explicit approval is required before scheduling.

## API

Base paths: `/api/v1/campaigns` and `/api/campaigns`.

- `POST /`
- `GET /`
- `GET /:id`
- `PUT /:id`
- `DELETE /:id`
- `POST /:id/recipients`
- `DELETE /:id/recipients/:recipientId`
- `POST /:id/preview`
- `POST /:id/approve`
- `POST /:id/schedule`
- `POST /:id/pause`
- `POST /:id/resume`
- `POST /:id/cancel`

## Safety

Tenant isolation, ownership validation, duplicate recipient prevention, approval records, audit activity and confirmation for destructive actions.
