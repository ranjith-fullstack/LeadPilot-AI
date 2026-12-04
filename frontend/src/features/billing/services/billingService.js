import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const billingService = {
  plans: (includePrivate = false, orgId = null) => {
    const q = new URLSearchParams()
    if (includePrivate) q.set('includePrivate', 'true')
    if (includePrivate && orgId) q.set('organizationId', orgId)
    const suffix = q.toString() ? `?${q.toString()}` : ''
    return api.get(`/api/billing/plans${suffix}`)
  },
  subscription: (orgId) => api.get(`/api/billing/subscription?${orgQuery(orgId)}`),
  entitlements: (orgId) => api.get(`/api/billing/entitlements?${orgQuery(orgId)}`),
  dashboard: (orgId) => api.get(`/api/billing/dashboard?${orgQuery(orgId)}`),
  invoices: (orgId) => api.get(`/api/billing/invoices?${orgQuery(orgId)}`),
  payments: (orgId) => api.get(`/api/billing/payments?${orgQuery(orgId)}`),
  usage: (orgId, params = {}) => {
    const q = new URLSearchParams({ organizationId: orgId, ...Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)) })
    return api.get(`/api/billing/usage?${q.toString()}`)
  },
  subscribe: (orgId, data) => api.post('/api/billing/subscribe', { organizationId: orgId, ...data }),
  startTrial: (orgId, data) => api.post('/api/billing/trial', { organizationId: orgId, ...data }),
  upgrade: (orgId, data) => api.post('/api/billing/upgrade', { organizationId: orgId, ...data }),
  downgrade: (orgId, data) => api.post('/api/billing/downgrade', { organizationId: orgId, ...data }),
  cancel: (orgId, data) => api.post('/api/billing/cancel', { organizationId: orgId, ...data }),
  reactivate: (orgId, data) => api.post('/api/billing/reactivate', { organizationId: orgId, ...data }),
  renew: (orgId, data) => api.post('/api/billing/renew', { organizationId: orgId, ...data }),
  updatePlan: (orgId, planId, data) => api.put(`/api/billing/plans/${planId}`, { organizationId: orgId, ...data }),
}

export default billingService
