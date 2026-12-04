import { api, API_BASE_URL, ApiError } from '../../../services/api'
function orgQuery(orgId) { return `organizationId=${encodeURIComponent(orgId)}` }
function readCookie(name) { if (typeof document === 'undefined') return null; const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`)); return m ? decodeURIComponent(m[1]) : null }
async function csrfToken() { const existing = readCookie('csrfToken'); if (existing) return existing; const res = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, { credentials: 'include', headers: { Accept: 'application/json' } }); const p = await res.json().catch(() => null); return p?.data?.csrfToken ?? readCookie('csrfToken') }
async function downloadPdf(orgId, id, filename) {
  const token = await csrfToken()
  const res = await fetch(`${API_BASE_URL}/api/invoices/${id}/export-pdf?${orgQuery(orgId)}`, { method: 'POST', credentials: 'include', headers: { 'X-CSRF-Token': token || '', Accept: 'application/pdf', 'Content-Type': 'application/json' }, body: JSON.stringify({ organizationId: orgId }) })
  if (!res.ok) { const p = await res.json().catch(() => null); throw new ApiError(p?.message || 'Unable to export PDF', res.status, p) }
  const blob = await res.blob(); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename || `invoice-${id}.pdf`; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url)
}
export const invoicesService = {
  list: (orgId, params = {}) => { const q = new URLSearchParams({ organizationId: orgId, ...Object.fromEntries(Object.entries(params).filter(([,v]) => v !== undefined && v !== '' && v !== null)) }); return api.get(`/api/invoices?${q.toString()}`) },
  overdue: (orgId) => api.get(`/api/invoices/overdue?${orgQuery(orgId)}`),
  get: (orgId, id) => api.get(`/api/invoices/${id}?${orgQuery(orgId)}`),
  create: (orgId, data) => api.post('/api/invoices', { organizationId: orgId, ...data }),
  update: (orgId, id, data) => api.put(`/api/invoices/${id}`, { organizationId: orgId, ...data }),
  approve: (orgId, id) => api.post(`/api/invoices/${id}/approve`, { organizationId: orgId }),
  issue: (orgId, id) => api.post(`/api/invoices/${id}/issue`, { organizationId: orgId }),
  addPayment: (orgId, id, data) => api.post(`/api/invoices/${id}/payments`, { organizationId: orgId, ...data }),
  payments: (orgId, id) => api.get(`/api/invoices/${id}/payments?${orgQuery(orgId)}`),
  activities: (orgId, id) => api.get(`/api/invoices/${id}/activities?${orgQuery(orgId)}`),
  allPayments: (orgId) => api.get(`/api/payments?${orgQuery(orgId)}`),
  refund: (orgId, paymentId, data) => api.post(`/api/payments/${paymentId}/refund`, { organizationId: orgId, ...data }),
  providerConfigs: (orgId) => api.get(`/api/invoices/payment-providers?${orgQuery(orgId)}`),
  saveProviderConfig: (orgId, data) => api.post('/api/invoices/payment-providers', { organizationId: orgId, ...data }),
  downloadPdf,
}
export default invoicesService
