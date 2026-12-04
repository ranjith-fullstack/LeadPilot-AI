import { api } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

export const enrichmentService = {
  start: (leadId, orgId, { fields, website }) =>
    api.post(`/api/v1/leads/${leadId}/enrichment`, {
      organizationId: orgId,
      fields,
      ...(website ? { website } : {}),
    }),
  getJob: (jobId, orgId) =>
    api.get(`/api/v1/enrichment/jobs/${jobId}?${orgQuery(orgId)}`),
  getHistory: (leadId, orgId) =>
    api.get(`/api/v1/leads/${leadId}/enrichment/history?${orgQuery(orgId)}`),
  getSuggestions: (leadId, orgId) =>
    api.get(`/api/v1/leads/${leadId}/enrichment/suggestions?${orgQuery(orgId)}`),
  getSnapshot: (leadId, orgId) =>
    api.get(`/api/v1/leads/${leadId}/website-snapshot?${orgQuery(orgId)}`),
  accept: (recordId, orgId) =>
    api.post(`/api/v1/enrichment/records/${recordId}/accept?${orgQuery(orgId)}`),
  reject: (recordId, orgId) =>
    api.post(`/api/v1/enrichment/records/${recordId}/reject?${orgQuery(orgId)}`),
  bulkAccept: (orgId, recordIds) =>
    api.post(`/api/v1/enrichment/records/bulk-accept?${orgQuery(orgId)}`, {
      organizationId: orgId,
      recordIds,
    }),
}

export default enrichmentService
