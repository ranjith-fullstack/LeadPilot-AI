import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const workflowsService = {
  list: (orgId) => api.get(`/api/v1/workflows?${orgQuery(orgId)}`),
  create: (orgId, payload) => api.post(`/api/v1/workflows?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  get: (id, orgId) => api.get(`/api/v1/workflows/${id}?${orgQuery(orgId)}`),
  update: (id, orgId, payload) => api.put(`/api/v1/workflows/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  remove: (id, orgId) => api.delete(`/api/v1/workflows/${id}?${orgQuery(orgId)}`),
  validate: (id, orgId) => api.post(`/api/v1/workflows/${id}/validate?${orgQuery(orgId)}`, { organizationId: orgId }),
  publish: (id, orgId) => api.post(`/api/v1/workflows/${id}/publish?${orgQuery(orgId)}`, { organizationId: orgId }),
  pause: (id, orgId) => api.post(`/api/v1/workflows/${id}/pause?${orgQuery(orgId)}`, { organizationId: orgId }),
  resume: (id, orgId) => api.post(`/api/v1/workflows/${id}/resume?${orgQuery(orgId)}`, { organizationId: orgId }),
  duplicate: (id, orgId) => api.post(`/api/v1/workflows/${id}/duplicate?${orgQuery(orgId)}`, { organizationId: orgId }),
  test: (id, orgId, payload) => api.post(`/api/v1/workflows/${id}/test?${orgQuery(orgId)}`, { organizationId: orgId, payload }),
  executions: (id, orgId) => api.get(`/api/v1/workflows/${id}/executions?${orgQuery(orgId)}`),
  getExecution: (id, orgId) => api.get(`/api/v1/workflow-executions/${id}?${orgQuery(orgId)}`),
  cancelExecution: (id, orgId) => api.post(`/api/v1/workflow-executions/${id}/cancel?${orgQuery(orgId)}`, { organizationId: orgId }),
  versions: (id, orgId) => api.get(`/api/v1/workflows/${id}/versions?${orgQuery(orgId)}`),
  restoreVersion: (id, version, orgId) => api.post(`/api/v1/workflows/${id}/versions/${version}/restore?${orgQuery(orgId)}`, { organizationId: orgId }),
}

export default workflowsService
