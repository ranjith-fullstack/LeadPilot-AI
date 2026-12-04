/**
 * Shared verification presentation metadata.
 *
 * Deliberately no status uses a success/green tone. A DNS MX record and valid
 * syntax are technical findings, not proof that a mailbox exists. The UI must
 * never render a green "verified" badge for them.
 */
export const VERIFICATION_STATUS_META = {
  VALID_SYNTAX: {
    label: 'Syntax valid',
    tone: 'info',
    group: 'valid',
    detail: 'The address is shaped correctly. Domain and mailbox were not confirmed by this status alone.',
  },
  DOMAIN_HAS_MX: {
    label: 'Domain has MX',
    tone: 'info',
    group: 'valid',
    detail: 'The domain advertises mail exchangers. The specific mailbox is still unconfirmed.',
  },
  INVALID_SYNTAX: {
    label: 'Invalid syntax',
    tone: 'danger',
    group: 'invalid',
    detail: 'The address is not shaped like a valid email address.',
  },
  INVALID_DOMAIN: {
    label: 'Invalid domain',
    tone: 'danger',
    group: 'invalid',
    detail: 'The domain format is invalid, so no DNS lookup was performed.',
  },
  NO_MX_RECORDS: {
    label: 'No MX records',
    tone: 'warning',
    group: 'invalid',
    detail: 'The domain has no MX records, so it cannot receive mail at this time.',
  },
  DISPOSABLE: {
    label: 'Disposable domain',
    tone: 'warning',
    group: 'warning',
    detail: 'The domain appears on the disposable-domain list. It may still receive mail.',
  },
  ROLE_BASED: {
    label: 'Role-based address',
    tone: 'warning',
    group: 'warning',
    detail: 'This is a team inbox such as sales@ or info@, not necessarily a personal address.',
  },
  DNS_TEMPORARY_FAILURE: {
    label: 'DNS temporary failure',
    tone: 'warning',
    group: 'unknown',
    detail: 'DNS could not answer right now. The address is not proven invalid; retry later.',
  },
  UNKNOWN: {
    label: 'Unknown',
    tone: 'neutral',
    group: 'unknown',
    detail: 'Verification could not reach a reliable conclusion.',
  },
}

export const VERIFICATION_JOB_STATUS_META = {
  QUEUED: { label: 'Queued', tone: 'info' },
  RUNNING: { label: 'Running', tone: 'info' },
  COMPLETED: { label: 'Completed', tone: 'brand' },
  PARTIALLY_COMPLETED: { label: 'Partially completed', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
}

export const TERMINAL_JOB_STATUSES = ['COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'CANCELLED']

export const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All results' },
  ...Object.entries(VERIFICATION_STATUS_META).map(([value, meta]) => ({
    value,
    label: meta.label,
  })),
]

export function isTerminalJobStatus(status) {
  return TERMINAL_JOB_STATUSES.includes(status)
}

export function statusMeta(status) {
  return (
    VERIFICATION_STATUS_META[status] || {
      label: status || 'Unknown',
      tone: 'neutral',
      group: 'unknown',
      detail: 'Verification could not reach a reliable conclusion.',
    }
  )
}

export function jobStatusMeta(status) {
  return VERIFICATION_JOB_STATUS_META[status] || { label: status || 'Unknown', tone: 'neutral' }
}

export function formatBool(value) {
  if (value === true) return 'Yes'
  if (value === false) return 'No'
  return 'Unknown'
}

export function formatDate(value) {
  if (!value) return 'Never'
  try {
    return new Date(value).toLocaleString()
  } catch {
    return 'Unknown'
  }
}

export function mailboxExistenceLabel() {
  return 'Unknown — no mailbox confirmation was performed'
}

export function confidenceLabel(value) {
  if (value === 'TECHNICAL_ONLY' || !value) return 'Technical checks only'
  return value
}

export function leadDisplayName(lead) {
  if (!lead) return 'Unknown lead'
  const person = [lead.firstName, lead.lastName].filter(Boolean).join(' ')
  return person || lead.companyName || lead.email || 'Unknown lead'
}

export function percent(processed, total) {
  if (!total) return 0
  return Math.min(100, Math.round((Number(processed) / Number(total)) * 100))
}
