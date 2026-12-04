import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const campaignsService = {
  list: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.status) search.set('status', params.status)
    if (params.search) search.set('search', params.search)
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/campaigns?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  get: (id, orgId) => api.get(`/api/v1/campaigns/${id}?${orgQuery(orgId)}`),
  create: (orgId, payload) =>
    api.post(`/api/v1/campaigns?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  update: (id, orgId, payload) =>
    api.put(`/api/v1/campaigns/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  remove: (id, orgId) => api.delete(`/api/v1/campaigns/${id}?${orgQuery(orgId)}`),
  addRecipients: (id, orgId, leadIds) =>
    api.post(`/api/v1/campaigns/${id}/recipients?${orgQuery(orgId)}`, { organizationId: orgId, leadIds }),
  removeRecipient: (id, recipientId, orgId) =>
    api.delete(`/api/v1/campaigns/${id}/recipients/${recipientId}?${orgQuery(orgId)}`),
  preview: (id, orgId) => api.post(`/api/v1/campaigns/${id}/preview?${orgQuery(orgId)}`, { organizationId: orgId }),
  approve: (id, orgId, notes) =>
    api.post(`/api/v1/campaigns/${id}/approve?${orgQuery(orgId)}`, { organizationId: orgId, notes }),
  schedule: (id, orgId, payload) =>
    api.post(`/api/v1/campaigns/${id}/schedule?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  pause: (id, orgId) => api.post(`/api/v1/campaigns/${id}/pause?${orgQuery(orgId)}`, { organizationId: orgId }),
  resume: (id, orgId) => api.post(`/api/v1/campaigns/${id}/resume?${orgQuery(orgId)}`, { organizationId: orgId }),
  cancel: (id, orgId) => api.post(`/api/v1/campaigns/${id}/cancel?${orgQuery(orgId)}`, { organizationId: orgId }),
}

export default campaignsService
