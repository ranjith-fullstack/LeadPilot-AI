# Module 12 - Email Sending Infrastructure

## Overview

Module 12 provides durable email delivery infrastructure with provider abstraction, DB-backed queue processing, retries, delivery tracking, webhooks, suppression and unsubscribe management.

## Providers

- SMTP via nodemailer
- Configurable external HTTP provider
- Local simulation provider

## Queue

Database-backed queue with statuses: Pending, Queued, Processing, Sent, Delivered, Bounced, Failed, Suppressed, Cancelled.

## APIs

Base paths: `/api/v1/email` and `/api/email`.

- `POST /queue`
- `GET /jobs`
- `GET /jobs/:id`
- `POST /jobs/:id/retry`
- `POST /jobs/:id/cancel`
- `GET /providers`
- `POST /providers`
- `PUT /providers/:id`
- `DELETE /providers/:id`
- `POST /providers/test`
- `POST /webhooks/:provider`
- `GET /suppression`
- `POST /suppression`
- `DELETE /suppression/:id`
- `POST /unsubscribe`
- `GET /unsubscribes`
- `GET /unsubscribe/:token`

## Development mode

When no provider is configured, local simulation marks messages as Sent with simulated delivery events. It never claims real delivery.

## Safety

Secrets are masked in API responses. Webhooks verify signatures when configured. Suppression and unsubscribe lists are enforced.
