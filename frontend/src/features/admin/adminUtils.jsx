import { Badge } from '../../components/common/Badge'

export const ROLE_LABELS = {
  OWNER: 'Organization Owner',
  ADMIN: 'Organization Admin',
  MANAGER: 'Sales Manager',
  MARKETING_MANAGER: 'Marketing Manager',
  MEMBER: 'Sales Representative',
  VIEWER: 'Read Only',
}

export const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({
  value,
  label,
}))

export const ASSIGNABLE_ROLES = ROLE_OPTIONS.filter((role) => role.value !== 'OWNER')

export const PLAN_STATUS_TONE = {
  TRIAL: 'info',
  ACTIVE: 'success',
  PAST_DUE: 'warning',
  SUSPENDED: 'danger',
  CANCELLED: 'neutral',
  EXPIRED: 'danger',
}

export function money(value, currency = 'USD') {
  const amount = Number(value || 0)
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

export function date(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d)
}

export function dateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(d)
}

export function number(value) {
  return Number(value || 0).toLocaleString()
}

export function titleCase(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

export function userLabel(user) {
  if (!user) return 'Unknown'
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
  return name || user.email
}

export function roleLabel(role) {
  return ROLE_LABELS[role] || titleCase(role)
}

export function statusTone(status) {
  if (status === 'ACTIVE' || status === 'SUCCEEDED' || status === 'PAID') return 'success'
  if (status === 'SUSPENDED' || status === 'FAILED' || status === 'DOWN') return 'danger'
  if (status === 'PAST_DUE' || status === 'OPEN' || status === 'PENDING') return 'warning'
  if (status === 'TRIAL' || status === 'RUNNING') return 'info'
  return 'neutral'
}

export function StatusBadge({ status }) {
  return <Badge tone={statusTone(status)} dot>{titleCase(status)}</Badge>
}
