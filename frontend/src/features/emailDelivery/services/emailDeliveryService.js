import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const emailDeliveryService = {
  enqueue: (orgId, payload) =>
    api.post(`/api/v1/email/queue?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  listJobs: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.status) search.set('status', params.status)
    if (params.campaignId) search.set('campaignId', params.campaignId)
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/email/jobs?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  getJob: (id, orgId) => api.get(`/api/v1/email/jobs/${id}?${orgQuery(orgId)}`),
  retryJob: (id, orgId) => api.post(`/api/v1/email/jobs/${id}/retry?${orgQuery(orgId)}`, { organizationId: orgId }),
  cancelJob: (id, orgId) => api.post(`/api/v1/email/jobs/${id}/cancel?${orgQuery(orgId)}`, { organizationId: orgId }),
  listProviders: (orgId) => api.get(`/api/v1/email/providers?${orgQuery(orgId)}`),
  createProvider: (orgId, payload) => api.post(`/api/v1/email/providers?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  updateProvider: (id, orgId, payload) => api.put(`/api/v1/email/providers/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  deleteProvider: (id, orgId) => api.delete(`/api/v1/email/providers/${id}?${orgQuery(orgId)}`),
  testProvider: (orgId, payload) => api.post(`/api/v1/email/providers/test?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  listSuppressions: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/email/suppression?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  createSuppression: (orgId, payload) => api.post(`/api/v1/email/suppression?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  deleteSuppression: (id, orgId) => api.delete(`/api/v1/email/suppression/${id}?${orgQuery(orgId)}`),
  listUnsubscribes: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/email/unsubscribes?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  unsubscribe: (orgId, payload) => api.post(`/api/v1/email/unsubscribe?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
}

export default emailDeliveryService
