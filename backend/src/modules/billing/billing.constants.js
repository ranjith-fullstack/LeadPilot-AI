// Module 22 - Billing constants. Plan limits are NEVER read from these values
// at runtime; they are only the initial seed configuration. All enforcement
// reads the plan row from the database.
const FEATURES = {
  AI_LEAD_SCORING: "ai_lead_scoring",
  EMAIL_CAMPAIGNS: "email_campaigns",
  ADVANCED_AI_ASSISTANT: "advanced_ai_assistant",
  WORKFLOW_AUTOMATION: "workflow_automation",
  ADVANCED_ANALYTICS: "advanced_analytics",
  PRIORITY_SUPPORT: "priority_support",
  MULTIPLE_TEAM_MEMBERS: "multiple_team_members",
  API_ACCESS: "api_access",
};

const FEATURE_LABELS = {
  [FEATURES.AI_LEAD_SCORING]: "AI lead scoring",
  [FEATURES.EMAIL_CAMPAIGNS]: "Email campaigns",
  [FEATURES.ADVANCED_AI_ASSISTANT]: "Advanced AI assistant",
  [FEATURES.WORKFLOW_AUTOMATION]: "Workflow automation",
  [FEATURES.ADVANCED_ANALYTICS]: "Advanced analytics",
  [FEATURES.PRIORITY_SUPPORT]: "Priority support",
  [FEATURES.MULTIPLE_TEAM_MEMBERS]: "Multiple team members",
  [FEATURES.API_ACCESS]: "API access",
};

const METRICS = {
  LEADS: "leads",
  AI_GENERATIONS: "ai_generations",
  CAMPAIGNS: "campaigns",
  EMAIL_DELIVERIES: "email_deliveries",
  WORKFLOW_EXECUTIONS: "workflow_executions",
  ACTIVE_USERS: "active_users",
  API_REQUESTS: "api_requests",
  STORAGE_MB: "storage_mb",
};

const METRIC_LABELS = {
  [METRICS.LEADS]: "Leads created",
  [METRICS.AI_GENERATIONS]: "AI requests",
  [METRICS.CAMPAIGNS]: "Email campaigns",
  [METRICS.EMAIL_DELIVERIES]: "Email deliveries",
  [METRICS.WORKFLOW_EXECUTIONS]: "Workflow executions",
  [METRICS.ACTIVE_USERS]: "Active users",
  [METRICS.API_REQUESTS]: "API requests",
  [METRICS.STORAGE_MB]: "Storage (MB)",
};

// Maps a usage metric to the plan column that defines its limit.
const METRIC_PLAN_FIELD = {
  [METRICS.LEADS]: "maxLeads",
  [METRICS.AI_GENERATIONS]: "maxAiGenerations",
  [METRICS.CAMPAIGNS]: "maxCampaigns",
  [METRICS.EMAIL_DELIVERIES]: "maxEmailDeliveries",
  [METRICS.WORKFLOW_EXECUTIONS]: "maxWorkflowExecutions",
  [METRICS.ACTIVE_USERS]: "maxUsers",
  [METRICS.API_REQUESTS]: "maxApiRequests",
  [METRICS.STORAGE_MB]: "maxStorageMb",
};

const SUBSCRIPTION_STATUS = {
  TRIAL: "TRIAL",
  ACTIVE: "ACTIVE",
  PAST_DUE: "PAST_DUE",
  SUSPENDED: "SUSPENDED",
  CANCELLED: "CANCELLED",
  EXPIRED: "EXPIRED",
};

// Statuses that still grant write access. PAST_DUE is a grace period.
const USABLE_STATUSES = [SUBSCRIPTION_STATUS.TRIAL, SUBSCRIPTION_STATUS.ACTIVE, SUBSCRIPTION_STATUS.PAST_DUE];

const BILLING_INTERVAL = { MONTHLY: "MONTHLY", ANNUAL: "ANNUAL" };

const PAST_DUE_GRACE_DAYS = 7;

// Initial plan catalogue. Admin-editable afterwards; these values are only
// inserted when the plan table is empty (never used for enforcement).
const DEFAULT_PLANS = [
  {
    code: "FREE",
    name: "Free",
    description: "For individuals exploring LeadPilot AI.",
    monthlyPrice: 0,
    annualPrice: 0,
    trialDays: 14,
    maxUsers: 5,
    maxLeads: 1000,
    maxCampaigns: 10,
    maxAiGenerations: 100,
    maxApiRequests: 5000,
    maxWorkflowExecutions: 50,
    maxEmailDeliveries: 1000,
    maxStorageMb: 1024,
    sortOrder: 0,
    features: [],
    featureRows: [
      { key: "basic_analytics", label: "Basic analytics", included: true, sortOrder: 0 },
    ],
  },
  {
    code: "STARTER",
    name: "Starter",
    description: "For small teams starting to grow pipeline.",
    monthlyPrice: 29,
    annualPrice: 290,
    trialDays: 14,
    maxUsers: 10,
    maxLeads: 5000,
    maxCampaigns: 50,
    maxAiGenerations: 1000,
    maxApiRequests: 50000,
    maxWorkflowExecutions: 500,
    maxEmailDeliveries: 10000,
    maxStorageMb: 5120,
    sortOrder: 1,
    features: [FEATURES.AI_LEAD_SCORING, FEATURES.EMAIL_CAMPAIGNS, FEATURES.ADVANCED_ANALYTICS],
    featureRows: [
      { key: FEATURES.AI_LEAD_SCORING, label: "AI lead scoring", included: true, sortOrder: 1 },
      { key: FEATURES.EMAIL_CAMPAIGNS, label: "Email campaigns", included: true, sortOrder: 2 },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Standard analytics", included: true, sortOrder: 3 },
    ],
  },
  {
    code: "PROFESSIONAL",
    name: "Professional",
    description: "For growing teams that need automation and AI.",
    monthlyPrice: 79,
    annualPrice: 790,
    trialDays: 14,
    maxUsers: 25,
    maxLeads: 25000,
    maxCampaigns: 200,
    maxAiGenerations: 5000,
    maxApiRequests: 250000,
    maxWorkflowExecutions: 5000,
    maxEmailDeliveries: 50000,
    maxStorageMb: 20480,
    sortOrder: 2,
    features: [
      FEATURES.AI_LEAD_SCORING,
      FEATURES.EMAIL_CAMPAIGNS,
      FEATURES.ADVANCED_AI_ASSISTANT,
      FEATURES.WORKFLOW_AUTOMATION,
      FEATURES.ADVANCED_ANALYTICS,
      FEATURES.MULTIPLE_TEAM_MEMBERS,
    ],
    featureRows: [
      { key: FEATURES.ADVANCED_AI_ASSISTANT, label: "Advanced AI assistant", included: true, sortOrder: 1 },
      { key: FEATURES.WORKFLOW_AUTOMATION, label: "Workflow automation", included: true, sortOrder: 2 },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics", included: true, sortOrder: 3 },
      { key: FEATURES.AI_LEAD_SCORING, label: "AI lead scoring", included: true, sortOrder: 4 },
      { key: FEATURES.EMAIL_CAMPAIGNS, label: "Email campaigns", included: true, sortOrder: 5 },
      { key: FEATURES.MULTIPLE_TEAM_MEMBERS, label: "Multiple team members", included: true, sortOrder: 6 },
    ],
  },
  {
    code: "BUSINESS",
    name: "Business",
    description: "For organizations operating at scale.",
    monthlyPrice: 199,
    annualPrice: 1990,
    trialDays: 14,
    maxUsers: 100,
    maxLeads: 100000,
    maxCampaigns: 1000,
    maxAiGenerations: 25000,
    maxApiRequests: 1000000,
    maxWorkflowExecutions: 25000,
    maxEmailDeliveries: 250000,
    maxStorageMb: 102400,
    sortOrder: 3,
    features: [
      FEATURES.AI_LEAD_SCORING,
      FEATURES.EMAIL_CAMPAIGNS,
      FEATURES.ADVANCED_AI_ASSISTANT,
      FEATURES.WORKFLOW_AUTOMATION,
      FEATURES.ADVANCED_ANALYTICS,
      FEATURES.PRIORITY_SUPPORT,
      FEATURES.MULTIPLE_TEAM_MEMBERS,
      FEATURES.API_ACCESS,
    ],
    featureRows: [
      { key: FEATURES.PRIORITY_SUPPORT, label: "Priority support", included: true, sortOrder: 1 },
      { key: FEATURES.ADVANCED_AI_ASSISTANT, label: "Advanced AI assistant", included: true, sortOrder: 2 },
      { key: FEATURES.WORKFLOW_AUTOMATION, label: "Advanced automation", included: true, sortOrder: 3 },
      { key: FEATURES.ADVANCED_ANALYTICS, label: "Advanced analytics", included: true, sortOrder: 4 },
      { key: FEATURES.AI_LEAD_SCORING, label: "AI lead scoring", included: true, sortOrder: 5 },
      { key: FEATURES.EMAIL_CAMPAIGNS, label: "Email campaigns", included: true, sortOrder: 6 },
      { key: FEATURES.MULTIPLE_TEAM_MEMBERS, label: "Multiple team members", included: true, sortOrder: 7 },
      { key: FEATURES.API_ACCESS, label: "API access", included: true, sortOrder: 8 },
    ],
  },
];

module.exports = {
  FEATURES,
  FEATURE_LABELS,
  METRICS,
  METRIC_LABELS,
  METRIC_PLAN_FIELD,
  SUBSCRIPTION_STATUS,
  USABLE_STATUSES,
  BILLING_INTERVAL,
  PAST_DUE_GRACE_DAYS,
  DEFAULT_PLANS,
};
