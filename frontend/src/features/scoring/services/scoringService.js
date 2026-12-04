import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const scoringService = {
  getConfiguration: (orgId) =>
    api.get(`/api/v1/scoring/configuration?${orgQuery(orgId)}`),
  updateConfiguration: (orgId, payload) =>
    api.put(`/api/v1/scoring/configuration?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  scoreLead: (leadId, orgId, payload = {}) =>
    api.post(`/api/v1/scoring/leads/${leadId}/score?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  getLeadScore: (leadId, orgId) =>
    api.get(`/api/v1/scoring/leads/${leadId}?${orgQuery(orgId)}`),
  getLeadHistory: (leadId, orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(
      `/api/v1/scoring/leads/${leadId}/history?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`,
    )
  },
  listRanking: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    if (params.category) search.set('category', params.category)
    if (params.search) search.set('search', params.search)
    if (params.outdated !== undefined && params.outdated !== null) {
      search.set('outdated', String(params.outdated))
    }
    if (params.sortBy) search.set('sortBy', params.sortBy)
    if (params.sortOrder) search.set('sortOrder', params.sortOrder)
    const suffix = search.toString()
    return api.get(`/api/v1/scoring/leads?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  bulkScore: (orgId, payload) =>
    api.post(`/api/v1/scoring/bulk?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  statistics: (orgId) => api.get(`/api/v1/scoring/statistics?${orgQuery(orgId)}`),
}

export default scoringService
