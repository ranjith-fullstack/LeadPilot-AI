const EMAIL_TYPES = [
  "WEBSITE_DEVELOPMENT",
  "WEBSITE_REDESIGN",
  "SEO",
  "AI_AUTOMATION",
  "CRM_AUTOMATION",
  "GENERAL_INTRODUCTION",
  "FOLLOW_UP",
  "CUSTOM",
];

const EMAIL_TONES = ["PROFESSIONAL", "FRIENDLY", "CONSULTATIVE"];
const EMAIL_LENGTHS = ["SHORT", "MEDIUM", "DETAILED"];
const EMAIL_VARIATIONS = [
  "DIRECT_CONCISE",
  "PERSONALIZED_CONSULTATIVE",
  "FRIENDLY_CONVERSATIONAL",
];

const EMAIL_TYPE_LABELS = {
  WEBSITE_DEVELOPMENT: "website development",
  WEBSITE_REDESIGN: "website redesign",
  SEO: "SEO",
  AI_AUTOMATION: "AI automation",
  CRM_AUTOMATION: "CRM automation",
  GENERAL_INTRODUCTION: "business introduction",
  FOLLOW_UP: "follow-up",
  CUSTOM: "custom outreach",
};

const TONE_LABELS = {
  PROFESSIONAL: "professional",
  FRIENDLY: "friendly",
  CONSULTATIVE: "consultative",
};

const CTA_LABELS = {
  reply: "reply to this email",
  call: "book a short call",
  meeting: "schedule a meeting",
  link: "review the attached overview",
};

const DEFAULT_SETTINGS = {
  defaultTone: "PROFESSIONAL",
  defaultLength: "MEDIUM",
  defaultLanguage: "English",
  defaultServiceType: "GENERAL_INTRODUCTION",
  defaultCtaStyle: "reply",
  senderIdentity: null,
  customInstructions: null,
  preferredModel: null,
};

const VARIATION_LABELS = {
  DIRECT_CONCISE: "Direct and concise",
  PERSONALIZED_CONSULTATIVE: "Personalized and consultative",
  FRIENDLY_CONVERSATIONAL: "Friendly and conversational",
};

function labelForEmailType(type) {
  return EMAIL_TYPE_LABELS[type] || "business outreach";
}

function labelForTone(tone) {
  return TONE_LABELS[tone] || "professional";
}

function labelForCta(style) {
  return CTA_LABELS[style] || CTA_LABELS.reply;
}

module.exports = {
  EMAIL_TYPES,
  EMAIL_TONES,
  EMAIL_LENGTHS,
  EMAIL_VARIATIONS,
  EMAIL_TYPE_LABELS,
  DEFAULT_SETTINGS,
  VARIATION_LABELS,
  labelForEmailType,
  labelForTone,
  labelForCta,
};
