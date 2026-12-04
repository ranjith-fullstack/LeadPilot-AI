import { api } from '../../../services/api'

function qs(params = {}) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    search.set(key, value)
  })
  const query = search.toString()
  return query ? `?${query}` : ''
}

const orgHeaders = (organizationId) => ({
  headers: { 'x-organization-id': organizationId },
})

export const adminService = {
  dashboard: () => api.get('/api/admin/dashboard'),

  organizations: (params) => api.get(`/api/admin/organizations${qs(params)}`),
  organization: (id) => api.get(`/api/admin/organizations/${id}`),
  createOrganization: (payload) => api.post('/api/admin/organizations', payload),
  updateOrganization: (id, payload) => api.put(`/api/admin/organizations/${id}`, payload),
  suspendOrganization: (id, reason) =>
    api.post(`/api/admin/organizations/${id}/suspend`, { reason }),
  reactivateOrganization: (id) => api.post(`/api/admin/organizations/${id}/reactivate`, {}),

  users: (params) => api.get(`/api/admin/users${qs(params)}`),
  subscriptions: (params) => api.get(`/api/admin/subscriptions${qs(params)}`),

  plans: () => api.get('/api/admin/plans'),
  createPlan: (payload) => api.post('/api/admin/plans', payload),
  updatePlan: (id, payload) => api.put(`/api/admin/plans/${id}`, payload),

  usage: () => api.get('/api/admin/usage'),
  auditLogs: (params) => api.get(`/api/admin/audit-logs${qs(params)}`),
  systemHealth: () => api.get('/api/admin/system-health'),
  search: (q) => api.get(`/api/admin/search${qs({ q })}`),
  roles: () => api.get('/api/admin/roles'),

  members: (organizationId) =>
    api.get('/api/organization/members', orgHeaders(organizationId)),
  inviteMember: (organizationId, payload) =>
    api.post('/api/organization/invitations', payload, orgHeaders(organizationId)),
  changeMemberRole: (organizationId, membershipId, role) =>
    api.put(`/api/organization/members/${membershipId}/role`, { role }, orgHeaders(organizationId)),
  deactivateMember: (organizationId, membershipId, reason) =>
    api.post(`/api/organization/members/${membershipId}/deactivate`, { reason }, orgHeaders(organizationId)),
  reactivateMember: (organizationId, membershipId) =>
    api.post(`/api/organization/members/${membershipId}/reactivate`, {}, orgHeaders(organizationId)),
  removeMember: (organizationId, membershipId) =>
    api.delete(`/api/organization/members/${membershipId}`, orgHeaders(organizationId)),

  orgSettings: (organizationId) =>
    api.get('/api/organization/settings', orgHeaders(organizationId)),
  updateOrgSettings: (organizationId, payload) =>
    api.put('/api/organization/settings', payload, orgHeaders(organizationId)),
  permissions: (organizationId) =>
    api.get('/api/organization/permissions', orgHeaders(organizationId)),
}

export default adminService
