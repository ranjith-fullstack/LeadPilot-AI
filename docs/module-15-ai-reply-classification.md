# Module 15 - AI Reply Detection and Classification

## Overview

Module 15 classifies incoming email replies by intent and sentiment using Ollama when available, with a deterministic rule-based fallback.

## APIs

Base paths: `/api/v1/ai-classification` and `/api/ai-classification`.

- `POST /messages/:messageId`
- `POST /bulk`
- `GET /messages/:messageId`
- `GET /history`
- `GET /statistics`
- `PUT /:id/review`
- `POST /:id/approve-action`

## Safety

Incoming email is treated as untrusted data. Classification never sends automatic replies. Human approval is required for external communication.
