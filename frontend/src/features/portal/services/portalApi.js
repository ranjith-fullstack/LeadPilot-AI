import { API_BASE_URL, ApiError } from '../../../services/api'

function readCookie(name) { if (typeof document === 'undefined') return null; const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`)); return m ? decodeURIComponent(m[1]) : null }
async function csrfToken() { const existing = readCookie('csrfToken'); if (existing) return existing; const res = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, { credentials: 'include', headers: { Accept: 'application/json' } }); const p = await res.json().catch(() => null); return p?.data?.csrfToken ?? readCookie('csrfToken') }

let accessToken = null
export function setPortalToken(token) { accessToken = token }
export function getPortalToken() { return accessToken }
export function clearPortalToken() { accessToken = null }

export async function portalRequest(path, { method = 'GET', json, headers } = {}) {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
  const finalHeaders = { Accept: 'application/json', ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers }
  if (accessToken) finalHeaders.Authorization = `Bearer ${accessToken}`
  if (!['GET', 'HEAD'].includes(method.toUpperCase())) { const csrf = await csrfToken(); if (csrf) finalHeaders['X-CSRF-Token'] = csrf }
  const res = await fetch(url, { method, credentials: 'include', headers: finalHeaders, body: json !== undefined ? JSON.stringify(json) : undefined })
  const isJson = res.headers.get('content-type')?.includes('application/json')
  const payload = isJson ? await res.json() : await res.text()
  if (!res.ok) throw new ApiError(payload?.message || `Request failed with status ${res.status}`, res.status, payload)
  return payload
}

async function downloadBlob(path, filename) {
  const url = `${API_BASE_URL}${path}`
  const res = await fetch(url, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, credentials: 'include' })
  if (!res.ok) { const p = await res.json().catch(() => null); throw new ApiError(p?.message || 'Download failed', res.status, p) }
  const blob = await res.blob(); const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = filename; a.click(); URL.revokeObjectURL(u)
}

export const portalApi = {
  activate: (data) => portalRequest('/api/customer/auth/activate', { method: 'POST', json: data }),
  login: (data) => portalRequest('/api/customer/auth/login', { method: 'POST', json: data }),
  logout: () => portalRequest('/api/customer/auth/logout', { method: 'POST', json: {} }),
  forgotPassword: (data) => portalRequest('/api/customer/auth/forgot-password', { method: 'POST', json: data }),
  resetPassword: (data) => portalRequest('/api/customer/auth/reset-password', { method: 'POST', json: data }),
  dashboard: () => portalRequest('/api/customer/dashboard'),
  proposals: () => portalRequest('/api/customer/proposals'),
  proposal: (id) => portalRequest(`/api/customer/proposals/${id}`),
  proposalPdf: (id) => downloadBlob(`/api/customer/proposals/${id}/pdf`, `proposal-${id}.pdf`),
  acceptProposal: (id, comment) => portalRequest(`/api/customer/proposals/${id}/accept`, { method: 'POST', json: { comment, confirmed: true } }),
  rejectProposal: (id, comment) => portalRequest(`/api/customer/proposals/${id}/reject`, { method: 'POST', json: { comment, confirmed: true } }),
  requestChanges: (id, comment) => portalRequest(`/api/customer/proposals/${id}/request-changes`, { method: 'POST', json: { comment } }),
  invoices: () => portalRequest('/api/customer/invoices'),
  invoice: (id) => portalRequest(`/api/customer/invoices/${id}`),
  invoicePdf: (id) => downloadBlob(`/api/customer/invoices/${id}/pdf`, `invoice-${id}.pdf`),
  invoiceReceipt: (id) => downloadBlob(`/api/customer/invoices/${id}/receipt`, `receipt-${id}.pdf`),
  projects: () => portalRequest('/api/customer/projects'),
  project: (id) => portalRequest(`/api/customer/projects/${id}`),
  messages: () => portalRequest('/api/customer/messages'),
  sendMessage: (data) => portalRequest('/api/customer/messages', { method: 'POST', json: data }),
  profile: () => portalRequest('/api/customer/profile'),
  updateProfile: (data) => portalRequest('/api/customer/profile', { method: 'PUT', json: data }),
}
