import { api } from '../../../services/api'

export const dashboardService = {
  summary: (orgId, params = {}) =>
    api.get(`/api/v1/dashboard/summary?organizationId=${orgId}&${new URLSearchParams(params)}`),
  leadTrends: (orgId, params = {}) =>
    api.get(`/api/v1/dashboard/lead-trends?organizationId=${orgId}&${new URLSearchParams(params)}`),
  leadSources: (orgId, params = {}) =>
    api.get(`/api/v1/dashboard/lead-sources?organizationId=${orgId}&${new URLSearchParams(params)}`),
  leadStatus: (orgId, params = {}) =>
    api.get(`/api/v1/dashboard/lead-status?organizationId=${orgId}&${new URLSearchParams(params)}`),
  pipelineSummary: (orgId) =>
    api.get(`/api/v1/dashboard/pipeline-summary?organizationId=${orgId}`),
  recentActivity: (orgId, params = {}) =>
    api.get(`/api/v1/dashboard/recent-activity?organizationId=${orgId}&${new URLSearchParams(params)}`),
  upcomingFollowups: (orgId) =>
    api.get(`/api/v1/dashboard/upcoming-followups?organizationId=${orgId}`),
  recentLeads: (orgId, params = {}) =>
    api.get(`/api/v1/dashboard/recent-leads?organizationId=${orgId}&${new URLSearchParams(params)}`),
  verificationSummary: (orgId) =>
    api.get(`/api/v1/dashboard/verification-summary?organizationId=${orgId}`),
}
