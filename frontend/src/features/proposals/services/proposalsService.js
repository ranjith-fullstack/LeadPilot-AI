import { api, API_BASE_URL, ApiError } from '../../../services/api'

function orgQuery(orgId) { return `organizationId=${encodeURIComponent(orgId)}` }

function readCookie(name) {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

async function csrfToken() {
  const existing = readCookie('csrfToken')
  if (existing) return existing
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, { credentials: 'include', headers: { Accept: 'application/json' } })
  const payload = await response.json().catch(() => null)
  return payload?.data?.csrfToken ?? readCookie('csrfToken')
}

async function downloadPdf(orgId, id, filename) {
  const token = await csrfToken()
  const res = await fetch(`${API_BASE_URL}/api/proposals/${id}/export-pdf?${orgQuery(orgId)}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'X-CSRF-Token': token || '', Accept: 'application/pdf', 'Content-Type': 'application/json' },
    body: JSON.stringify({ organizationId: orgId }),
  })
  if (!res.ok) {
    const payload = await res.json().catch(() => null)
    throw new ApiError(payload?.message || 'Unable to export PDF', res.status, payload)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename || `proposal-${id}.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export const proposalsService = {
  list: (orgId, params = {}) => {
    const q = new URLSearchParams({ organizationId: orgId, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')) })
    return api.get(`/api/proposals?${q.toString()}`)
  },
  get: (orgId, id) => api.get(`/api/proposals/${id}?${orgQuery(orgId)}`),
  create: (orgId, data) => api.post('/api/proposals', { organizationId: orgId, ...data }),
  update: (orgId, id, data) => api.put(`/api/proposals/${id}`, { organizationId: orgId, ...data }),
  remove: (orgId, id) => api.delete(`/api/proposals/${id}?${orgQuery(orgId)}`),
  generateAi: (orgId, id, prompt) => api.post(`/api/proposals/${id}/generate-ai`, { organizationId: orgId, prompt }),
  approve: (orgId, id, comment) => api.post(`/api/proposals/${id}/approve`, { organizationId: orgId, comment }),
  share: (orgId, id, expiresInDays = 14) => api.post(`/api/proposals/${id}/share`, { organizationId: orgId, expiresInDays }),
  revokeLink: (orgId, id) => api.post(`/api/proposals/${id}/revoke-link`, { organizationId: orgId }),
  activities: (orgId, id) => api.get(`/api/proposals/${id}/activities?${orgQuery(orgId)}`),
  templates: (orgId) => api.get(`/api/proposals/templates?${orgQuery(orgId)}`),
  createTemplate: (orgId, data) => api.post('/api/proposals/templates', { organizationId: orgId, ...data }),
  downloadPdf,
  getPublic: (token) => fetch(`${API_BASE_URL}/api/proposals/public/${encodeURIComponent(token)}`, { headers: { Accept: 'application/json' } }).then(async (r) => { const p = await r.json().catch(() => null); if (!r.ok) throw new ApiError(p?.message || 'Unable to load proposal', r.status, p); return p }),
}

export default proposalsService
