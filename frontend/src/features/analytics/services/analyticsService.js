import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const analyticsService = {
  overview: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.campaignId) search.set('campaignId', params.campaignId)
    if (params.from) search.set('from', params.from)
    if (params.to) search.set('to', params.to)
    const suffix = search.toString()
    return api.get(`/api/v1/analytics/overview?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  campaigns: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.from) search.set('from', params.from)
    if (params.to) search.set('to', params.to)
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/analytics/campaigns?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  campaign: (id, orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.from) search.set('from', params.from)
    if (params.to) search.set('to', params.to)
    const suffix = search.toString()
    return api.get(`/api/v1/analytics/campaigns/${id}?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  trends: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.campaignId) search.set('campaignId', params.campaignId)
    if (params.from) search.set('from', params.from)
    if (params.to) search.set('to', params.to)
    const suffix = search.toString()
    return api.get(`/api/v1/analytics/trends?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
}

export default analyticsService
