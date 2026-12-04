import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const followupsService = {
  listRules: (orgId) => api.get(`/api/v1/followups/rules?${orgQuery(orgId)}`),
  createRule: (orgId, payload) => api.post(`/api/v1/followups/rules?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  updateRule: (id, orgId, payload) => api.put(`/api/v1/followups/rules/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  deleteRule: (id, orgId) => api.delete(`/api/v1/followups/rules/${id}?${orgQuery(orgId)}`),
  listExecutions: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.status) search.set('status', params.status)
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/followups/executions?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  approveExecution: (id, orgId) => api.post(`/api/v1/followups/${id}/approve?${orgQuery(orgId)}`, { organizationId: orgId }),
  cancelExecution: (id, orgId) => api.post(`/api/v1/followups/${id}/cancel?${orgQuery(orgId)}`, { organizationId: orgId }),
  createEngagement: (leadId, orgId, payload) => api.post(`/api/v1/leads/${leadId}/engagement?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
}

export default followupsService
