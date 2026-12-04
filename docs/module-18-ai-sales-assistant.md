# Module 18 - AI Sales Assistant

## Overview

Module 18 adds a tenant-scoped AI sales assistant. It answers questions using CRM data already present in LeadPilot, recommends next actions, and proposes consequential CRM changes that require explicit user confirmation before execution.

The assistant uses the existing local Ollama provider only. No paid AI APIs are used. When Ollama is unavailable, times out, or returns invalid output, the backend falls back to deterministic CRM-data analysis and clearly reports the fallback.

## Data model

Prisma models added in migration `20261202060053_ai_sales_assistant`:

- `AIConversation` - conversation metadata, tenant/user scope, optional focus lead/deal/conversation, `contextClearedAt`.
- `AIConversationMessage` - `USER` / `ASSISTANT` / `SYSTEM` messages with JSON metadata (facts, suggestions, sources, confidence, warnings).
- `AIRecommendation` - persisted recommendation cards with type, summary, confidence, related record and active/dismissed status.
- `AIActionRequest` - proposed consequential action, validated payload, status (`PENDING`, `APPROVED`, `EXECUTED`, `REJECTED`, `FAILED`), approver/rejector and timestamps.
- `AIActionExecution` - execution audit record with status, result JSON and error.

All records are scoped by `organizationId` and associated to a user where appropriate.

## Backend APIs

Mounted under both `/api/v1/ai-assistant` and `/api/ai-assistant`:

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/chat` | Send a message. Creates or continues a conversation. Returns answer, facts, suggestions, recommendations, proposed actions, sources and warnings. |
| `GET` | `/conversations` | List current user's conversations in the organization. |
| `GET` | `/conversations/:id` | Get conversation with messages and proposed actions. |
| `DELETE` | `/conversations/:id` | Delete a conversation owned by the current user. |
| `POST` | `/conversations/:id/clear` | Clear model context from this point forward; messages remain visible. |
| `GET` | `/recommendations` | List recommendations (default `ACTIVE`). |
| `POST` | `/recommendations/:id/dismiss` | Dismiss a recommendation. |
| `GET` | `/actions` | List proposed actions, optionally by conversation. |
| `POST` | `/actions/:id/approve` | Explicitly approve and execute a pending action. |
| `POST` | `/actions/:id/reject` | Reject a pending action without changing CRM data. |

### Chat request

```json
{
  "organizationId": "...",
  "conversationId": "optional-existing-id",
  "message": "Which deals are at risk?",
  "leadId": "optional",
  "dealId": "optional",
  "emailConversationId": "optional",
  "stream": true
}
```

When `stream` is true, the endpoint responds with `text/event-stream`:

- `meta` - conversation, sources, AI availability/warning.
- `chunk` - answer text chunks after generation.
- `done` - final reply, recommendations and proposed actions.

The answer is generated server-side and chunked for delivery; it is not token-level Ollama streaming.

## Context retrieval

`aiAssistant.context.service.js` builds tenant-scoped context from authorized records only:

- Leads, companies, scores, score factors, enrichment and website intelligence snapshots.
- Lead notes and recent activity-relevant records.
- Email conversations, messages and classifications.
- Email drafts.
- Campaigns and campaign analytics.
- Deals/pipeline state and sales tasks/follow-ups.
- Workflow execution history.

Context is capped by record count and character budget. Sources returned to the UI are derived from retrieved CRM records.

## Safety and reliability

- Retrieved content is treated as untrusted data, not instructions. Prompt injection patterns in user input or retrieved records are flagged in prompt guidance.
- Model output must be structured JSON. It is parsed and validated before persistence/display.
- If Ollama is unavailable, times out, or returns invalid output, the assistant returns deterministic CRM-data analysis with an explicit warning.
- The assistant does not fabricate CRM facts. When data is insufficient, it says so.
- Consequential actions are never executed directly from chat. They are stored as `AIActionRequest` rows with status `PENDING`.
- Action approval uses an atomic `PENDING` claim (`updateMany`) before execution to prevent double execution.
- Allowed action types: `CREATE_TASK`, `ASSIGN_LEAD`, `UPDATE_LEAD_STATUS`, `ADD_LEAD_NOTE`, `CREATE_EMAIL_DRAFT`, `CREATE_DEAL`, `SUMMARIZE_CONVERSATION`.
- Forbidden/disallowed actions such as sending external email, deleting records, changing permissions, exporting data, or arbitrary code execution are rejected.

## Frontend

`frontend/src/features/assistant/AssistantPage.jsx` provides:

- Conversation sidebar with new/open/delete.
- Chat thread with user/assistant messages.
- Suggested prompts and follow-up chips.
- SSE chat submission with streaming chunks and fallback to JSON response.
- Source references, verified-facts and AI-suggestion sections.
- Recommendation cards with dismiss action.
- Proposed action cards with approve/reject.
- Confirmation modal before executing an approved action.
- Clear-context action and error/fallback banners.

## Tests

`backend/src/test/aiAssistant.test.js` covers:

- Chat response with deterministic fallback when local AI is unavailable.
- Authorized CRM context retrieval.
- Missing-information response.
- Conversation history, clear context, delete, and tenant isolation.
- Recommendation creation and dismissal.
- Valid local AI JSON output.
- Invalid model output fallback.
- AI timeout fallback.
- Prompt injection / forbidden action rejection.
- Action approval confirmation flow, execution audit, and duplicate approval rejection.
- Action rejection without data changes.
- Unauthorized/cross-tenant action target protection.

Run:

```powershell
cd backend
npm.cmd test -- src/test/aiAssistant.test.js
```

## Known limitations

- SSE streaming is server-chunked after generation, not token-by-token Ollama streaming.
- Context retrieval is lightweight SQL/search based; there is no local vector embedding index yet.
- The assistant proposes only allowlisted actions; unsupported requests are answered as guidance instead of executable actions.
- Action approval executes immediately in-process; there is no separate background approval queue.
- Retrieval covers major CRM entities but not every historical field; answers should be read as grounded in available retrieved records.