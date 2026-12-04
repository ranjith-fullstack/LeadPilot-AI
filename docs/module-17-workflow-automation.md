# Module 17 — Visual Workflow Automation Builder

Module 17 adds a no-code automation builder and a server-side execution engine. Workflows are drawn on a React Flow canvas, validated before publishing, and executed entirely by the Express API — never by the browser.

## Architecture

```
frontend/src/features/workflows/
  WorkflowsPage.jsx            List, canvas, config panel, validation, history
  services/workflowsService.js API client

backend/src/modules/workflows/
  workflows.routes.js              CRUD, validate, publish, pause/resume, duplicate, test
  workflowExecutions.routes.js     Execution detail and cancellation
  workflows.controller.js          Organization resolution + role checks
  workflows.service.js             Validation, graph walk, node executors, versioning
  workflows.repository.js          Organization-scoped Prisma access
  workflows.validation.js          Zod request schemas
  services/workflowSafety.service.js  Webhook SSRF guard
```

Routes are mounted on both `/api/v1/...` and `/api/...` (for example `POST /api/workflows`, `GET /api/workflow-executions/:id`).

## Data model

The migration `20261201114758_workflow_automation` creates:

- `Workflow` — name, description, status (`DRAFT`, `PUBLISHED`, `PAUSED`), `currentVersion`, `maxDepth`, `executionLimit`, `killSwitch`.
- `WorkflowNode` — `nodeKey`, type, label, position, JSON config. Unique on `(workflowId, nodeKey)`.
- `WorkflowConnection` — `fromNodeId`, `toNodeId`, optional JSON branch condition.
- `WorkflowVersion` — immutable published snapshot with the full node/connection definition. Unique on `(workflowId, version)`.
- `WorkflowExecution` — status, trigger type/payload, version, timestamps, error, depth, unique `idempotencyKey`.
- `WorkflowExecutionStep` — per-node status, input, output, error and timestamps.
- `WorkflowTrigger` — trigger registration metadata.
- `WorkflowApproval` — publish approvals and pending external-email approvals.

All models carry `organizationId` and are queried through organization-scoped repository methods.

## Node types

`trigger`, `condition`, `filter`, `delay`, `ai_classification`, `ai_generation`, `create_lead`, `update_lead`, `update_lead_score`, `create_task`, `assign_user`, `add_tag`, `send_email`, `create_deal`, `move_deal_stage`, `notification`, `webhook`, `end`.

### Trigger types

New lead, lead score changed, email received, email classified, positive reply detected, campaign completed, deal stage changed, task completed, scheduled, incoming webhook, and manual/test.

### Conditions

Conditions support `AND` / `OR` groups and operators `equals`, `not_equals`, `greater_than`, `less_than`, `contains`, `not_contains`, `is_empty`, `is_not_empty`. Fields are read from the trigger payload merged into the execution context (for example `leadScore`, `leadCategory`, `industry`, `dealValue`, `dealStage`, `emailSentiment`, `replyClassification`).

Condition and filter nodes expose separate `true` and `false` source handles. Connections store `condition: { branch: "true" | "false" }`. A false filter without an explicit false branch stops that path.

## Execution engine

`executeWorkflow`:

1. Loads the workflow and its graph.
2. Rejects execution when the global kill switch (`AUTOMATION_KILL_SWITCH`), the workflow kill switch, or an unpublished status blocks it (test runs may target drafts).
3. Deduplicates by `idempotencyKey`; the database unique constraint also protects against concurrent duplicate events.
4. Enforces `executionLimit`.
5. Creates a durable `WorkflowExecution` row before walking the graph.
6. Walks nodes sequentially from every trigger node, recording a `WorkflowExecutionStep` for each node.
7. Applies per-node retry and timeout policy (`retryAttempts`, `retryDelayMs`, `timeoutMs`).
8. Uses a per-branch visited set plus `maxDepth` to stop infinite loops.
9. Checks for cancellation between nodes.
10. Marks the execution `COMPLETED`, `FAILED` or `CANCELLED` with the final depth and error.

### Effects

- Lead, task, deal, scoring and email actions call the existing module services so validation and audit behavior stay consistent.
- `send_email` requires human approval by default: it creates a `WorkflowApproval` row instead of sending. Setting `requiresApproval: false` allows immediate queuing.
- Unsubscribed and suppressed recipients are detected through `EmailUnsubscribe` / `EmailSuppression` before any email is queued.
- `webhook` rejects non-HTTP(S) URLs and private/link-local/loopback hosts, applies a timeout, and records the request outcome in the step output.
- AI nodes are safe placeholders in the generic engine because they need a concrete message or lead context; they do not call a model blindly.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/workflows` | Create a draft |
| `POST` | `/api/workflows/events` | Dispatch a trigger event to matching published workflows |
| `GET` | `/api/workflows` | List organization workflows |
| `GET` | `/api/workflows/:id` | Workflow graph |
| `PUT` | `/api/workflows/:id` | Save draft / replace graph |
| `POST` | `/api/workflows/:id/validate` | Validate graph and node configs |
| `POST` | `/api/workflows/:id/publish` | Version and publish |
| `POST` | `/api/workflows/:id/pause` | Pause |
| `POST` | `/api/workflows/:id/resume` | Resume |
| `POST` | `/api/workflows/:id/duplicate` | Duplicate as draft |
| `POST` | `/api/workflows/:id/test` | Execute with a JSON payload |
| `GET` | `/api/workflows/:id/executions` | Recent executions |
| `GET` | `/api/workflows/:id/versions` | Published versions |
| `POST` | `/api/workflows/:id/versions/:version/restore` | Restore a version as the current graph |
| `GET` | `/api/workflow-executions/:id` | Execution with steps |
| `POST` | `/api/workflow-executions/:id/cancel` | Cancel a pending/running execution |

All endpoints require authentication and an `organizationId` query parameter or body field. Mutating endpoints require at least `MEMBER` role.

## Frontend

`WorkflowsPage` provides:

- Organization-scoped workflow list with status badges.
- Drag/drop React Flow canvas with grouped node palette, minimap and controls.
- Trigger selector, condition builder, delay/webhook/email settings, and JSON config editors.
- Branch-labelled edges from condition and filter nodes.
- Save draft, validate, publish confirmation dialog, test-run payload dialog, pause/resume, duplicate and delete.
- Validation panel, execution history, execution detail with per-step output, and cancellation.

## Event dispatch

`POST /api/workflows/events` accepts a trigger type, JSON payload and optional idempotency key. It finds published, non-killed workflows whose trigger node matches the event and runs them server-side. The idempotency key is scoped per workflow, so retries of the same event do not create duplicate executions.

```json
{
  "organizationId": "…",
  "triggerType": "lead_created",
  "payload": { "leadId": "…", "leadScore": 72 },
  "idempotencyKey": "lead-created:3f0c…"
}
```

Internal modules currently emit their own audit events rather than calling this endpoint directly; an event bus or outbox worker can forward those events into the endpoint.

## Validation rules

Validation blocks publication when:

- The graph has no nodes, no trigger, or no end node.
- A connection references a missing node.
- A cycle exists.
- A node type is unsupported.
- A condition/filter has no field or conditions, or uses an unsupported operator.
- A webhook URL is missing or unsafe.
- A send-email node has no recipient.
- A trigger type is unsupported.

## Tests

`backend/src/test/workflows.test.js` covers:

- CRUD, node/connection persistence and publishing.
- Cycle rejection and unsafe webhook / incomplete config validation.
- True/false conditional branching.
- Delayed execution.
- Retry policy and eventual failure.
- Idempotent duplicate events.
- Event dispatch to matching trigger subscribers.
- Tenant isolation for workflows and executions.
- Version history and restore.
- Email approval requirement and suppression handling.
- Execution cancellation.
- Infinite loop protection and depth limits.
- Execution limits, pause/resume, duplication and kill switch.

Run:

```powershell
cd backend
npm test -- src/test/workflows.test.js
```

## Known limitations

- Delay nodes are in-process sleeps capped at 5 seconds. They are not durable scheduled jobs; a future module should move delayed continuations to a worker queue.
- Approvals are recorded, but there is no dedicated approval-review UI or API yet; send-email approval rows can be reviewed from the database or a later inbox/approval module.
- Other modules do not emit workflow events automatically yet; use `POST /api/workflows/events` (for example from an event bus or webhook relay).
- `ai_classification` and `ai_generation` nodes are placeholders in the generic engine and do not call Ollama without a concrete message/lead context.
- Tenant isolation is enforced in application queries, not PostgreSQL row-level security.
- Webhook SSRF protection is hostname-based and does not resolve DNS; a production deployment should also block resolved private IPs and use an egress proxy.
