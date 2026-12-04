export const SCORE_CATEGORY_META = {
  HOT: { label: 'Hot lead', tone: 'brand', min: 90, max: 100, description: 'Strong fit and complete data.' },
  HIGH_POTENTIAL: { label: 'High potential', tone: 'info', min: 75, max: 89, description: 'Good fit with minor gaps.' },
  MEDIUM_POTENTIAL: { label: 'Medium potential', tone: 'neutral', min: 50, max: 74, description: 'Mixed or partial fit.' },
  LOW_POTENTIAL: { label: 'Low potential', tone: 'warning', min: 25, max: 49, description: 'Weak fit or incomplete data.' },
  POOR_FIT: { label: 'Poor fit', tone: 'danger', min: 0, max: 24, description: 'Low fit or very incomplete data.' },
}

export const SCORE_CATEGORY_ORDER = ['HOT', 'HIGH_POTENTIAL', 'MEDIUM_POTENTIAL', 'LOW_POTENTIAL', 'POOR_FIT']

export const SCORING_METHOD_LABELS = {
  RULE_BASED: 'Rule-based',
  AI_ASSISTED: 'AI-assisted',
}

export const CONFIDENCE_LABELS = {
  LOW: 'Low confidence',
  MEDIUM: 'Medium confidence',
  HIGH: 'High confidence',
}

export function categoryMeta(category) {
  return SCORE_CATEGORY_META[category] || {
    label: category || 'Unknown',
    tone: 'neutral',
    min: 0,
    max: 0,
    description: 'Unknown category.',
  }
}

export function formatScore(value) {
  if (value === null || value === undefined) return '—'
  return `${value}/100`
}

export function confidenceLabel(value) {
  return CONFIDENCE_LABELS[value] || 'Unknown confidence'
}

export function methodLabel(value) {
  return SCORING_METHOD_LABELS[value] || value || 'Unknown'
}

export function isOutdatedScore(score) {
  return Boolean(score && score.isOutdated)
}

export function factorPercent(factor) {
  if (!factor || !factor.weightMax) return 0
  return Math.min(100, Math.round((Number(factor.points) / Number(factor.weightMax)) * 100))
}

export function sortCategoryCounts(distribution = []) {
  return [...distribution].sort((a, b) =>
    SCORE_CATEGORY_ORDER.indexOf(a.key) - SCORE_CATEGORY_ORDER.indexOf(b.key),
  )
}

export function leadDisplayName(lead) {
  if (!lead) return 'Unknown lead'
  const person = [lead.firstName, lead.lastName].filter(Boolean).join(' ')
  return person || lead.fullName || lead.companyName || lead.email || 'Unknown lead'
}
