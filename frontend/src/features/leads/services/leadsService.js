import { api } from '../../../services/api'

function qs(params) {
  const p = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return
    if (Array.isArray(v)) v.forEach((x) => p.append(k, x))
    else p.append(k, v)
  })
  return p.toString()
}

export const leadsService = {
  list: (orgId, params = {}) => api.get(`/api/v1/leads?organizationId=${orgId}&${qs(params)}`),
  get: (id) => api.get(`/api/v1/leads/${id}`),
  create: (payload) => api.post('/api/v1/leads', payload),
  update: (id, payload) => api.patch(`/api/v1/leads/${id}`, payload),
  remove: (id) => api.delete(`/api/v1/leads/${id}`),
  restore: (id) => api.post(`/api/v1/leads/${id}/restore`),
  duplicates: (orgId, params = {}) => api.get(`/api/v1/leads/duplicates?organizationId=${orgId}&${qs(params)}`),
  mergePreview: (id, payload) => api.post(`/api/v1/leads/${id}/merge-preview`, payload),
  merge: (id, payload) => api.post(`/api/v1/leads/${id}/merge`, payload),
  listNotes: (id) => api.get(`/api/v1/leads/${id}/notes`),
  createNote: (id, content) => api.post(`/api/v1/leads/${id}/notes`, { content }),
  updateNote: (id, noteId, content) => api.patch(`/api/v1/leads/${id}/notes/${noteId}`, { content }),
  deleteNote: (id, noteId) => api.delete(`/api/v1/leads/${id}/notes/${noteId}`),
  listTags: (orgId) => api.get(`/api/v1/leads/tags?organizationId=${orgId}`),
  createTag: (orgId, payload) => api.post(`/api/v1/leads/tags?organizationId=${orgId}`, payload),
  updateTag: (id, payload) => api.patch(`/api/v1/leads/tags/${id}`, payload),
  deleteTag: (id) => api.delete(`/api/v1/leads/tags/${id}`),
  assignTag: (leadId, tagId) => api.post(`/api/v1/leads/${leadId}/tags/${tagId}`),
  unassignTag: (leadId, tagId) => api.delete(`/api/v1/leads/${leadId}/tags/${tagId}`),
  importPreview: (orgId, rows) => api.post('/api/v1/leads/import/preview', { organizationId: orgId, rows }),
  importCommit: (orgId, rows) => api.post('/api/v1/leads/import/commit', { organizationId: orgId, rows }),
  export: (orgId, params = {}) => api.get(`/api/v1/leads/export?organizationId=${orgId}&${qs(params)}`),
  bulkStatus: (orgId, payload) => api.post('/api/v1/leads/bulk/status', { organizationId: orgId, ...payload }),
  bulkAssign: (orgId, payload) => api.post('/api/v1/leads/bulk/assign', { organizationId: orgId, ...payload }),
  bulkDelete: (orgId, payload) => api.post('/api/v1/leads/bulk/delete', { organizationId: orgId, ...payload }),
  bulkTags: (orgId, payload) => api.post('/api/v1/leads/bulk/tags', { organizationId: orgId, ...payload }),
}
