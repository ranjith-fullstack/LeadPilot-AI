import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const aiEmailService = {
  generate: (orgId, payload) =>
    api.post(`/api/v1/ai-email/generate?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  generateBulk: (orgId, payload) =>
    api.post(`/api/v1/ai-email/generate-bulk?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  listDrafts: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.leadId) search.set('leadId', params.leadId)
    if (params.status) search.set('status', params.status)
    if (params.search) search.set('search', params.search)
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/ai-email/drafts?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  getDraft: (id, orgId) => api.get(`/api/v1/ai-email/drafts/${id}?${orgQuery(orgId)}`),
  updateDraft: (id, orgId, payload) =>
    api.put(`/api/v1/ai-email/drafts/${id}?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  deleteDraft: (id, orgId) => api.delete(`/api/v1/ai-email/drafts/${id}?${orgQuery(orgId)}`),
  regenerateDraft: (id, orgId, payload = {}) =>
    api.post(`/api/v1/ai-email/drafts/${id}/regenerate?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  createTemplate: (orgId, payload) =>
    api.post(`/api/v1/ai-email/templates?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
  listTemplates: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/ai-email/templates?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  getSettings: (orgId) => api.get(`/api/v1/ai-email/settings?${orgQuery(orgId)}`),
  updateSettings: (orgId, payload) =>
    api.put(`/api/v1/ai-email/settings?${orgQuery(orgId)}`, {
      organizationId: orgId,
      ...payload,
    }),
}

export default aiEmailService
