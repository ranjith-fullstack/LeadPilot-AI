import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const pipelineService = {
  listPipelines: (orgId) => api.get(`/api/v1/pipelines?${orgQuery(orgId)}`),
  createPipeline: (orgId, payload) => api.post(`/api/v1/pipelines?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  getPipeline: (id, orgId) => api.get(`/api/v1/pipelines/${id}?${orgQuery(orgId)}`),
  createStage: (id, orgId, payload) => api.post(`/api/v1/pipelines/${id}/stages?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  updateStage: (id, orgId, payload) => api.put(`/api/v1/pipeline-stages/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  listDeals: (orgId, params = {}) => {
    const search = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
    })
    const suffix = search.toString()
    return api.get(`/api/v1/deals?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  createDeal: (orgId, payload) => api.post(`/api/v1/deals?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  getDeal: (id, orgId) => api.get(`/api/v1/deals/${id}?${orgQuery(orgId)}`),
  updateDeal: (id, orgId, payload) => api.put(`/api/v1/deals/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  moveDeal: (id, orgId, payload) => api.post(`/api/v1/deals/${id}/move?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  listActivities: (id, orgId) => api.get(`/api/v1/deals/${id}/activities?${orgQuery(orgId)}`),
  createActivity: (id, orgId, payload) => api.post(`/api/v1/deals/${id}/activities?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  listTasks: (orgId, params = {}) => {
    const search = new URLSearchParams()
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
    })
    const suffix = search.toString()
    return api.get(`/api/v1/tasks?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  createTask: (orgId, payload) => api.post(`/api/v1/tasks?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  updateTask: (id, orgId, payload) => api.put(`/api/v1/tasks/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  analytics: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.pipelineId) search.set('pipelineId', params.pipelineId)
    const suffix = search.toString()
    return api.get(`/api/v1/sales/analytics?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
}

export default pipelineService
