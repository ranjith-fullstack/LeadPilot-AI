import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const inboxService = {
  createMailbox: (orgId, payload) => api.post(`/api/v1/inbox/mailboxes?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  listMailboxes: (orgId) => api.get(`/api/v1/inbox/mailboxes?${orgQuery(orgId)}`),
  testMailbox: (id, orgId) => api.post(`/api/v1/inbox/mailboxes/${id}/test?${orgQuery(orgId)}`, { organizationId: orgId }),
  syncMailbox: (id, orgId) => api.post(`/api/v1/inbox/mailboxes/${id}/sync?${orgQuery(orgId)}`, { organizationId: orgId }),
  listConversations: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.status) search.set('status', params.status)
    if (params.assignedUserId) search.set('assignedUserId', params.assignedUserId)
    if (params.unread) search.set('unread', 'true')
    if (params.leadId) search.set('leadId', params.leadId)
    if (params.campaignId) search.set('campaignId', params.campaignId)
    if (params.search) search.set('search', params.search)
    if (params.page) search.set('page', String(params.page))
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/inbox/conversations?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  getConversation: (id, orgId) => api.get(`/api/v1/inbox/conversations/${id}?${orgQuery(orgId)}`),
  updateConversation: (id, orgId, payload) => api.put(`/api/v1/inbox/conversations/${id}?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  reply: (id, orgId, payload) => api.post(`/api/v1/inbox/conversations/${id}/reply?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  forward: (id, orgId, payload) => api.post(`/api/v1/inbox/conversations/${id}/forward?${orgQuery(orgId)}`, { organizationId: orgId, ...payload }),
  assign: (id, orgId, assignedUserId) => api.post(`/api/v1/inbox/conversations/${id}/assign?${orgQuery(orgId)}`, { organizationId: orgId, assignedUserId }),
  markRead: (id, orgId) => api.post(`/api/v1/inbox/conversations/${id}/read?${orgQuery(orgId)}`, { organizationId: orgId }),
  archive: (id, orgId) => api.post(`/api/v1/inbox/conversations/${id}/archive?${orgQuery(orgId)}`, { organizationId: orgId }),
  search: (orgId, q) => api.get(`/api/v1/inbox/search?${orgQuery(orgId)}&q=${encodeURIComponent(q)}`),
}

export default inboxService
