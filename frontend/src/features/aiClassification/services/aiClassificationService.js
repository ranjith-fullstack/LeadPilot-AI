import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const aiClassificationService = {
  classifyMessage: (messageId, orgId, payload = {}) =>
    api.post(`/api/v1/ai-classification/messages/${messageId}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  bulkClassify: (orgId, payload) =>
    api.post(`/api/v1/ai-classification/bulk?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  getMessageClassification: (messageId, orgId) =>
    api.get(`/api/v1/ai-classification/messages/${messageId}?${orgQuery(orgId)}`),
  history: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/ai-classification/history?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  statistics: (orgId) => api.get(`/api/v1/ai-classification/statistics?${orgQuery(orgId)}`),
  review: (id, orgId, payload) =>
    api.put(`/api/v1/ai-classification/${id}/review?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  approveAction: (id, orgId) =>
    api.post(`/api/v1/ai-classification/${id}/approve-action?${orgQuery(orgId)}`, { organizationId: orgId }),
}

export default aiClassificationService
