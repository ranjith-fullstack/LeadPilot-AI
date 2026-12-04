import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const verificationService = {
  verifyLead: (leadId, orgId) =>
    api.post(`/api/v1/leads/${leadId}/verify-email?${orgQuery(orgId)}`, {
      organizationId: orgId,
    }),
  getLeadVerifications: (leadId, orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.status) search.set('status', params.status)
    if (params.limit) search.set('limit', String(params.limit))
    if (params.offset) search.set('offset', String(params.offset))
    const suffix = search.toString()
    return api.get(
      `/api/v1/leads/${leadId}/verifications?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`,
    )
  },
  bulkVerify: (orgId, leadIds) =>
    api.post(`/api/v1/verification/bulk?${orgQuery(orgId)}`, {
      organizationId: orgId,
      leadIds,
    }),
  getJob: (jobId, orgId) =>
    api.get(`/api/v1/verification/jobs/${jobId}?${orgQuery(orgId)}`),
  listJobs: (orgId, params = {}) => {
    const search = new URLSearchParams()
    if (params.limit) search.set('limit', String(params.limit))
    const suffix = search.toString()
    return api.get(`/api/v1/verification/jobs?${orgQuery(orgId)}${suffix ? `&${suffix}` : ''}`)
  },
  retryJob: (jobId, orgId) =>
    api.post(`/api/v1/verification/jobs/${jobId}/retry?${orgQuery(orgId)}`, {
      organizationId: orgId,
    }),
  cancelJob: (jobId, orgId) =>
    api.post(`/api/v1/verification/jobs/${jobId}/cancel?${orgQuery(orgId)}`, {
      organizationId: orgId,
    }),
  summary: (orgId) => api.get(`/api/v1/verification/summary?${orgQuery(orgId)}`),
}

export default verificationService
