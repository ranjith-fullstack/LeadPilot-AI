# Module 10 - AI Email Personalization Engine

## Overview

Module 10 creates personalized outreach emails for leads. It uses Ollama when available and always has a deterministic rule-based fallback. Emails are never sent automatically.

## Inputs

Company name, industry, website, website analysis, verified business email, lead score, company description, identified business opportunities, user service offerings, campaign objective, tone, length, language, CTA style, sender identity and custom instructions.

## Email types

Website development, website redesign, SEO, AI automation, CRM automation, general introduction, follow-up and custom outreach.

## API

Base paths: `/api/v1/ai-email` and `/api/ai-email`.

- `POST /generate`
- `POST /generate-bulk`
- `GET /drafts`
- `GET /drafts/:id`
- `PUT /drafts/:id`
- `DELETE /drafts/:id`
- `POST /drafts/:id/regenerate`
- `POST /templates`
- `GET /templates`
- `GET /settings`
- `PUT /settings`

## Safety

Website content is treated as untrusted data. Human review is required before sending. No automatic email sending.
