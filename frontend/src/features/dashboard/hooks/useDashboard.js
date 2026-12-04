import { useCallback, useEffect, useState } from 'react'
import { useOrganization } from '../../../context/OrganizationContext'
import { dashboardService } from '../services/dashboardService'

function defaultRange() {
  const to = new Date()
  const from = new Date()
  from.setDate(from.getDate() - 30)
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) }
}

export function useDashboard() {
  const { activeOrgId } = useOrganization()
  const [range, setRange] = useState(defaultRange())
  const [ownerId, setOwnerId] = useState('')
  const [source, setSource] = useState('')
  const [status, setStatus] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const params = {
    from: range.from,
    to: range.to,
    ...(ownerId ? { ownerId } : {}),
    ...(source ? { source } : {}),
    ...(status ? { status } : {}),
  }

  const load = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true)
    setError(null)
    try {
      const [summary, trends, sources, statuses, pipeline, activity, followups, leads, verification] =
        await Promise.all([
          dashboardService.summary(activeOrgId, params),
          dashboardService.leadTrends(activeOrgId, params),
          dashboardService.leadSources(activeOrgId, params),
          dashboardService.leadStatus(activeOrgId, params),
          dashboardService.pipelineSummary(activeOrgId),
          dashboardService.recentActivity(activeOrgId, { limit: 10 }),
          dashboardService.upcomingFollowups(activeOrgId),
          dashboardService.recentLeads(activeOrgId, { limit: 8, ...params }),
          dashboardService.verificationSummary(activeOrgId),
        ])
      setData({
        summary: summary?.data,
        trends: trends?.data,
        sources: sources?.data,
        statuses: statuses?.data,
        pipeline: pipeline?.data,
        activity: activity?.data,
        followups: followups?.data,
        leads: leads?.data,
        verification: verification?.data,
      })
    } catch (e) {
      setError(e?.message || 'Unable to load dashboard.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId, range.from, range.to, ownerId, source, status])

  useEffect(() => {
    load()
  }, [load])

  return {
    data,
    loading,
    error,
    range,
    setRange,
    ownerId,
    setOwnerId,
    source,
    setSource,
    status,
    setStatus,
    reload: load,
    hasOrg: !!activeOrgId,
  }
}
