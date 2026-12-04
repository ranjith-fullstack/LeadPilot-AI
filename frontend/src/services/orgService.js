import { api } from './api'

export const orgService = {
  list: () => api.get('/api/v1/organizations'),
  create: (payload) => api.post('/api/v1/organizations', payload),
  get: (id) => api.get(`/api/v1/organizations/${id}`),
  update: (id, payload) => api.patch(`/api/v1/organizations/${id}`, payload),
  remove: (id) => api.delete(`/api/v1/organizations/${id}`),
  transferOwnership: (id, membershipId) =>
    api.post(`/api/v1/organizations/${id}/transfer-ownership`, { membershipId }),
  getSettings: (id) => api.get(`/api/v1/organizations/${id}/settings`),
  updateSettings: (id, payload) => api.patch(`/api/v1/organizations/${id}/settings`, payload),
  listMembers: (id) => api.get(`/api/v1/organizations/${id}/members`),
  changeRole: (orgId, membershipId, role) =>
    api.patch(`/api/v1/organizations/${orgId}/members/${membershipId}`, { role }),
  removeMember: (orgId, membershipId) =>
    api.delete(`/api/v1/organizations/${orgId}/members/${membershipId}`),
  listInvitations: (id) => api.get(`/api/v1/organizations/${id}/invitations`),
  invite: (orgId, payload) => api.post(`/api/v1/organizations/${orgId}/invitations`, payload),
  revokeInvitation: (orgId, invitationId) =>
    api.delete(`/api/v1/organizations/${orgId}/invitations/${invitationId}`),
  resendInvitation: (orgId, invitationId) =>
    api.post(`/api/v1/organizations/${orgId}/invitations/${invitationId}/resend`),
  getInvitation: (token) => api.get(`/api/v1/invitations/${token}`),
  acceptInvitation: (token) => api.post(`/api/v1/invitations/${token}/accept`),
  declineInvitation: (token) => api.post(`/api/v1/invitations/${token}/decline`),
}
