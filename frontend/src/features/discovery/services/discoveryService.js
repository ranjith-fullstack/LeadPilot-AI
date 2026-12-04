import { api } from '../../../services/api'

function qs(params) {
  const p = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return
    p.append(k, v)
  })
  return p.toString()
}

export const discoveryService = {
  search: (payload) => api.post('/api/v1/discovery/search', payload),
  getJob: (id, orgId) => api.get(`/api/v1/discovery/jobs/${id}?organizationId=${orgId}`),
  getResults: (id, orgId, params = {}) => api.get(`/api/v1/discovery/jobs/${id}/results?organizationId=${orgId}&${qs(params)}`),
  getResult: (id, orgId) => api.get(`/api/v1/discovery/results/${id}?organizationId=${orgId}`),
  saveAsLead: (id, orgId) => api.post(`/api/v1/discovery/results/${id}/save-as-lead?organizationId=${orgId}`),
  bulkSave: (orgId, resultIds) => api.post('/api/v1/discovery/bulk-save', { organizationId: orgId, resultIds }),
  cancelJob: (id, orgId) => api.post(`/api/v1/discovery/jobs/${id}/cancel?organizationId=${orgId}`),
  listJobs: (orgId) => api.get(`/api/v1/discovery/jobs?organizationId=${orgId}`),
  listProviders: () => api.get('/api/v1/discovery/providers'),
  providerHealth: (name) => api.get(`/api/v1/discovery/providers/${name}/health`),
}
