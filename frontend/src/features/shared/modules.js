import {
  BarChart3,
  Bot,
  Columns3,
  Gauge,
  Mail,
  Megaphone,
  Radar,
  Sparkles,
  Users,
  Workflow,
} from 'lucide-react'

/**
 * Content for the module introduction pages. These pages are intentionally
 * honest: they describe planned capability without pretending features or
 * data exist.
 */
export const modules = {
  leads: {
    key: 'leads',
    area: 'Workspace',
    path: '/leads',
    title: 'Leads',
    icon: Users,
    intro:
      'Every contact, company and conversation in one operating view — designed to become the daily home for your revenue team.',
    heroTitle: 'A single, trustworthy record for every lead',
    heroBody:
      'The Leads workspace will combine identity, enrichment, scoring and activity into one review surface. The navigation, page shell and component system are ready; the lead data layer is not connected in this build.',
    capabilities: [
      {
        title: 'Unified lead records',
        description:
          'Contacts, companies, owners, source history and activity in a single timeline.',
      },
      {
        title: 'Saved views & segments',
        description:
          'Filter by score, source, stage or owner, then save the view for the whole team.',
      },
      {
        title: 'Bulk operations',
        description:
          'Assign, tag, enrich or enroll records with a reviewable audit trail.',
      },
      {
        title: 'Lead detail workspace',
        description:
          'A dossier with enrichment, scoring rationale and the next best action.',
      },
    ],
    dependencies: [
      { label: 'Lead data contract', detail: 'Schema, identities and activity model', status: 'Pending' },
      { label: 'Scoring output', detail: 'Score and contributing signals per lead', status: 'Later module' },
      { label: 'Roles & permissions', detail: 'Owner and team-level access rules', status: 'Later module' },
    ],
    related: ['discovery', 'scoring', 'pipeline'],
  },

  discovery: {
    key: 'discovery',
    area: 'Workspace',
    path: '/discovery',
    title: 'Lead Discovery',
    icon: Radar,
    intro:
      'Turn an ideal customer profile into a reviewed, deduplicated list of accounts worth pursuing.',
    heroTitle: 'Find the accounts that look like your best customers',
    heroBody:
      'Discovery will pair structured filters with AI-assisted search and lookalike suggestions — always ending in human review before a record enters the CRM.',
    capabilities: [
      {
        title: 'ICP builder',
        description:
          'Describe firmographics, tech stack, signals and exclusions in reusable profiles.',
      },
      {
        title: 'AI search & lookalikes',
        description:
          'Surface net-new accounts that resemble your strongest closed-won customers.',
      },
      {
        title: 'Deduplication',
        description:
          'Match against existing leads and companies before anything is imported.',
      },
      {
        title: 'Import review queue',
        description:
          'Approve, merge or reject candidates in batches with a clear audit history.',
      },
    ],
    dependencies: [
      { label: 'Search API', detail: 'Paginated discovery and query execution', status: 'Pending' },
      { label: 'Enrichment provider', detail: 'Firmographic and contact coverage', status: 'Later module' },
      { label: 'Import pipeline', detail: 'Review, dedupe and commit workflow', status: 'Later module' },
    ],
    related: ['leads', 'enrichment', 'scoring'],
  },

  enrichment: {
    key: 'enrichment',
    area: 'Workspace',
    path: '/enrichment',
    title: 'Enrichment',
    icon: Sparkles,
    intro:
      'Fill the gaps in every record with verified, traceable data from a configurable provider waterfall.',
    heroTitle: 'Complete records, with provenance you can trust',
    heroBody:
      'Enrichment will run on demand or in the background, showing which provider supplied each field and when it was last verified. Nothing is guessed, and nothing is overwritten silently.',
    capabilities: [
      {
        title: 'Provider waterfall',
        description:
          'Try providers in priority order and stop as soon as a verified result is found.',
      },
      {
        title: 'Firmographics & tech stack',
        description:
          'Industry, size, revenue range, location and detected technologies.',
      },
      {
        title: 'Email & phone verification',
        description:
          'Deliverability status, catch-all detection and confidence labels.',
      },
      {
        title: 'Change monitoring',
        description:
          'Re-check key fields on a schedule and flag meaningful changes for review.',
      },
    ],
    dependencies: [
      { label: 'Provider credentials', detail: 'Secure keys and per-provider quotas', status: 'Pending' },
      { label: 'Usage metering', detail: 'Credits, limits and billing events', status: 'Later module' },
      { label: 'Retention policy', detail: 'Field-level data retention rules', status: 'Later module' },
    ],
    related: ['leads', 'discovery', 'scoring'],
  },

  scoring: {
    key: 'scoring',
    area: 'Workspace',
    path: '/scoring',
    title: 'AI Scoring',
    icon: Gauge,
    intro:
      'Explain why a lead is worth your team’s time — with transparent signals, thresholds and model health.',
    heroTitle: 'Prioritisation your team can understand and defend',
    heroBody:
      'Scoring will combine fit and intent signals into a clear score, show the factors that moved it, and let teams tune thresholds without losing an audit trail.',
    capabilities: [
      {
        title: 'Model builder',
        description:
          'Blend fit, intent and engagement signals into a versioned scoring model.',
      },
      {
        title: 'Signal weighting',
        description:
          'Adjust the influence of each signal and preview the impact before publishing.',
      },
      {
        title: 'Explainability',
        description:
          'Every score shows its strongest positive and negative contributors.',
      },
      {
        title: 'Threshold routing',
        description:
          'Route qualified leads to owners, sequences or review queues automatically.',
      },
    ],
    dependencies: [
      { label: 'Historical outcomes', detail: 'Won/lost labels for calibration', status: 'Pending' },
      { label: 'Feature store', detail: 'Consistent signal definitions', status: 'Later module' },
      { label: 'Model serving', detail: 'Versioned inference and monitoring', status: 'Later module' },
    ],
    related: ['leads', 'analytics', 'automations'],
  },

  pipeline: {
    key: 'pipeline',
    area: 'Workspace',
    path: '/pipeline',
    title: 'CRM Pipeline',
    icon: Columns3,
    intro:
      'Move deals forward with a focused board, clear stage definitions and forecast signals that stay current.',
    heroTitle: 'A pipeline designed around the next action',
    heroBody:
      'The pipeline will surface stalled deals, ownership gaps and forecast risk without turning the board into a wall of badges. Stage rules and automation hooks arrive with the CRM data layer.',
    capabilities: [
      {
        title: 'Configurable stages',
        description:
          'Define entry and exit criteria with required fields per stage.',
      },
      {
        title: 'Deal board',
        description:
          'A drag-and-drop board with keyboard-accessible move actions.',
      },
      {
        title: 'Forecast snapshots',
        description:
          'Compare committed, best-case and weighted pipeline over time.',
      },
      {
        title: 'Deal health signals',
        description:
          'Flag silence, single-threading and slipped close dates for review.',
      },
    ],
    dependencies: [
      { label: 'Deal schema', detail: 'Amounts, stages and close dates', status: 'Pending' },
      { label: 'Stage automation', detail: 'Transition rules and approvals', status: 'Later module' },
      { label: 'Forecast engine', detail: 'Weighted pipeline calculations', status: 'Later module' },
    ],
    related: ['leads', 'campaigns', 'analytics'],
  },

  campaigns: {
    key: 'campaigns',
    area: 'Outreach',
    path: '/campaigns',
    title: 'Campaigns',
    icon: Megaphone,
    intro:
      'Launch multi-step outreach with deliberate pacing, clear ownership and deliverability guardrails.',
    heroTitle: 'Outreach that stays deliberate at scale',
    heroBody:
      'Campaigns will coordinate sequences, sending windows and audience rules in one place. Sending is not enabled in this preview, so no email can leave the workspace.',
    capabilities: [
      {
        title: 'Sequence builder',
        description:
          'Compose email, call and task steps with day-level delays.',
      },
      {
        title: 'A/B testing',
        description:
          'Compare variants on reply rate with guarded sample sizes.',
      },
      {
        title: 'Sending windows',
        description:
          'Respect time zones, working hours and per-rep daily limits.',
      },
      {
        title: 'Deliverability guardrails',
        description:
          'Bounce thresholds, suppression checks and automatic pause rules.',
      },
    ],
    dependencies: [
      { label: 'Sending infrastructure', detail: 'Mailbox connections and queues', status: 'Pending' },
      { label: 'Consent & suppression', detail: 'Opt-out and compliance rules', status: 'Later module' },
      { label: 'Template library', detail: 'Approved message content', status: 'Later module' },
    ],
    related: ['email-studio', 'automations', 'analytics'],
  },

  email: {
    key: 'email',
    area: 'Outreach',
    path: '/email-studio',
    title: 'Email Studio',
    icon: Mail,
    intro:
      'Compose on-brand messages with reusable blocks, rich variables and a realistic inbox preview.',
    heroTitle: 'Message craft, without leaving the workspace',
    heroBody:
      'Email Studio will provide a block-based composer, variable mapping and an approval path before templates reach a campaign. Drafting is not connected to a sending service in this build.',
    capabilities: [
      {
        title: 'Block-based templates',
        description:
          'Reusable headers, body blocks, signatures and plain-text fallbacks.',
      },
      {
        title: 'Variable mapping',
        description:
          'Map CRM fields to merge tags with validation and safe defaults.',
      },
      {
        title: 'Inbox preview',
        description:
          'Check desktop and mobile rendering, subject lines and truncation.',
      },
      {
        title: 'Approval workflow',
        description:
          'Route templates through review with comments and version history.',
      },
    ],
    dependencies: [
      { label: 'Template storage', detail: 'Versioned template persistence', status: 'Pending' },
      { label: 'Brand assets', detail: 'Logo, colours and typography', status: 'Later module' },
      { label: 'Sending domains', detail: 'Verified domains and DKIM', status: 'Later module' },
    ],
    related: ['campaigns', 'assistant', 'automations'],
  },

  automations: {
    key: 'automations',
    area: 'Outreach',
    path: '/automations',
    title: 'Automations',
    icon: Workflow,
    intro:
      'Connect triggers, conditions and actions into reliable workflows — with run history you can inspect.',
    heroTitle: 'Repeatable operations, visible at every step',
    heroBody:
      'Automations will provide a visual builder and a durable execution log. The interface is prepared; the workflow engine and event bus arrive in a later module.',
    capabilities: [
      {
        title: 'Visual builder',
        description:
          'Compose triggers, branches and actions on a readable canvas.',
      },
      {
        title: 'Branching logic',
        description:
          'Combine conditions on fields, scores, stages and activity.',
      },
      {
        title: 'Run history',
        description:
          'Inspect each run, its inputs and the exact step that executed.',
      },
      {
        title: 'Failure alerts',
        description:
          'Pause on repeated errors and notify the workflow owner.',
      },
    ],
    dependencies: [
      { label: 'Workflow engine', detail: 'Durable execution and retries', status: 'Pending' },
      { label: 'Event bus', detail: 'CRM and activity event delivery', status: 'Later module' },
      { label: 'Retry policy', detail: 'Backoff, dead-letter and alerting', status: 'Later module' },
    ],
    related: ['campaigns', 'pipeline', 'settings'],
  },

  assistant: {
    key: 'assistant',
    area: 'Intelligence',
    path: '/assistant',
    title: 'AI Assistant',
    icon: Bot,
    intro:
      'Ask questions, draft outreach and brief accounts in natural language — grounded in your workspace data.',
    heroTitle: 'A revenue copilot with receipts',
    heroBody:
      'The assistant will answer with citations from CRM records and activities, draft messages for review, and never take irreversible action without confirmation. No model is connected in this build.',
    capabilities: [
      {
        title: 'Workspace Q&A',
        description:
          'Ask about pipeline, accounts or activity with source-linked answers.',
      },
      {
        title: 'Draft generation',
        description:
          'Draft emails and call plans in your team’s voice for human review.',
      },
      {
        title: 'Account briefs',
        description:
          'Summarise stakeholders, recent signals and open risks before a call.',
      },
      {
        title: 'Cited answers',
        description:
          'Every claim links back to the record or activity it came from.',
      },
    ],
    dependencies: [
      { label: 'Model gateway', detail: 'Provider routing and rate limits', status: 'Pending' },
      { label: 'Retrieval index', detail: 'Permission-aware workspace embeddings', status: 'Later module' },
      { label: 'Safety policy', detail: 'Prompt, tool and output guardrails', status: 'Later module' },
    ],
    related: ['leads', 'email-studio', 'analytics'],
  },

  analytics: {
    key: 'analytics',
    area: 'Intelligence',
    path: '/analytics',
    title: 'Analytics',
    icon: BarChart3,
    intro:
      'Measure the funnel from first touch to closed revenue, with definitions your whole team can trust.',
    heroTitle: 'One version of the funnel',
    heroBody:
      'Analytics will connect source, campaign, scoring and pipeline data into consistent reports. Every chart on this page will be backed by a documented metric definition — none are live yet.',
    capabilities: [
      {
        title: 'Funnel reporting',
        description:
          'Stage conversion with cohort and period comparisons.',
      },
      {
        title: 'Source attribution',
        description:
          'First-touch, last-touch and multi-touch views with clear caveats.',
      },
      {
        title: 'Rep performance',
        description:
          'Activity, reply and conversion trends without vanity metrics.',
      },
      {
        title: 'Scheduled exports',
        description:
          'Deliver governed snapshots to the warehouse or by email.',
      },
    ],
    dependencies: [
      { label: 'Warehouse connection', detail: 'Read-only analytics source', status: 'Pending' },
      { label: 'Metric definitions', detail: 'Documented, versioned calculations', status: 'Later module' },
      { label: 'Export service', detail: 'Scheduled delivery and access control', status: 'Later module' },
    ],
    related: ['pipeline', 'campaigns', 'scoring'],
  },
}

export const moduleList = Object.values(modules)

/** Resolve related module keys into navigable links. */
export function getRelatedModules(keys = []) {
  return keys
    .map((key) => moduleList.find((module) => module.key === key))
    .filter(Boolean)
    .map((module) => ({
      key: module.key,
      path: module.path,
      label: module.title,
      icon: module.icon,
    }))
}
