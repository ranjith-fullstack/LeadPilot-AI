# Module 09 — AI Lead Scoring Engine

## Overview

Module 09 scores every lead from 0 to 100 using ten transparent factors. The
numeric score is deterministic and rule-based. Ollama may be used for narrative
analysis only; it never changes the score. When Ollama is unavailable, the
deterministic analysis is used automatically.

## Lead categories

- 90–100: Hot Lead
- 75–89: High Potential
- 50–74: Medium Potential
- 25–49: Low Potential
- 0–24: Poor Fit

## Factors and default weights

| Factor | Default weight |
|---|---|
| Industry relevance | 15 |
| Company website quality | 10 |
| Company size | 10 |
| Business growth indicators | 10 |
| Email validity | 15 |
| Contact information completeness | 10 |
| Technology relevance | 10 |
| Location relevance | 5 |
| Business activity | 5 |
| Overall buying potential | 10 |

Weights are configurable by an administrator and must total 100.

## Database models

- `ScoringConfiguration` (one per organization)
- `LeadScore` (one row per scoring run)
- `LeadScoreFactor` (one row per factor per run)
- `LeadScoreHistory` (one row per run, audit trail)

## API

Base paths: `/api/v1/scoring` and `/api/scoring`.

All endpoints require authentication and an active organization membership.
Write endpoints require the `MEMBER` role; configuration updates require `ADMIN`.

### POST `/api/scoring/leads/:leadId/score`

Body:

```json
{
  "organizationId": "uuid",
  "useAi": false,
  "force": false,
  "reason": "MANUAL"
}
```

Returns `201` with a new score, or `200` with `deduplicated: true` when the
inputs are unchanged.

### GET `/api/scoring/leads/:leadId`

Returns the latest score, or `{ score: null, found: false }`.

### GET `/api/scoring/leads/:leadId/history`

Query: `organizationId`, `page`, `limit`.

### POST `/api/scoring/bulk`

Body:

```json
{
  "organizationId": "uuid",
  "leadIds": ["uuid"],
  "useAi": false,
  "force": false
}
```

Maximum 50 leads per request.

### GET `/api/scoring/leads`

Query: `organizationId`, `page`, `limit`, `category`, `search`, `outdated`,
`sortBy`, `sortOrder`.

### GET `/api/scoring/statistics`

Returns totals, category counts, average score, outdated count, method and
confidence counts, distribution and top leads.

### GET `/api/scoring/configuration`

### PUT `/api/scoring/configuration`

Body:

```json
{
  "organizationId": "uuid",
  "weights": { "industryRelevance": 15, "...": 10 },
  "autoRescore": false,
  "preferAi": true,
  "aiModel": "llama3.2"
}
```

## Automation

When a lead's industry, company, contact, website or verification data changes,
its score is marked `isOutdated = true`. If `autoRescore` is enabled, a
rule-based rescore runs automatically. AI calls are never triggered
automatically.

## Testing

```powershell
cd backend
npm test

cd ..\frontend
npm test
npm run build
```

## Limitations

- Mailbox existence is never confirmed.
- AI narration is optional and never changes the score.
- Bulk scoring is capped at 50 leads per request.
- Automatic rescoring is rule-based only.
- Outdated detection is application-level and uses a content fingerprint.
