import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { analyticsService } from './services/analyticsService'

export function AnalyticsPage() {
  const { activeOrgId } = useOrganization()
  const [overview, setOverview] = useState(null)
  const [campaigns, setCampaigns] = useState([])
  const [trends, setTrends] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  const load = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [overviewResponse, campaignsResponse, trendsResponse] = await Promise.all([
        analyticsService.overview(activeOrgId, { from, to }),
        analyticsService.campaigns(activeOrgId, { from, to, limit: 50 }),
        analyticsService.trends(activeOrgId, { from, to }),
      ])
      setOverview(overviewResponse?.data ?? null)
      setCampaigns(campaignsResponse?.data?.items ?? [])
      setTrends(trendsResponse?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load analytics.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId, from, to])

  useEffect(() => {
    load()
  }, [load])

  const maxTrend = Math.max(1, ...trends.map((item) => item.sent || 0))

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Analytics" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Intelligence"
        title="Email analytics"
        description="Campaign delivery metrics. Opens and clicks are not treated as guaranteed engagement."
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <Input type="date" label="From" value={from} onChange={(event) => setFrom(event.target.value)} />
        <Input type="date" label="To" value={to} onChange={(event) => setTo(event.target.value)} />
        <Button variant="secondary" size="sm" onClick={load}>Apply filters</Button>
      </div>

      {loading ? <LoadingSkeleton height={240} /> : (
        <>
          <div className="scoring-stats">
            <div className="scoring-stat"><strong>{overview?.sentCount ?? 0}</strong><span>Sent</span></div>
            <div className="scoring-stat"><strong>{overview?.deliveredCount ?? 0}</strong><span>Delivered</span></div>
            <div className="scoring-stat"><strong>{overview?.bouncedCount ?? 0}</strong><span>Bounced</span></div>
            <div className="scoring-stat"><strong>{overview?.failedCount ?? 0}</strong><span>Failed</span></div>
            <div className="scoring-stat"><strong>{overview?.unsubscribeCount ?? 0}</strong><span>Unsubscribes</span></div>
            <div className="scoring-stat"><strong>{overview?.complaintCount ?? 0}</strong><span>Complaints</span></div>
            <div className="scoring-stat"><strong>{overview?.deliveryRate ?? 0}%</strong><span>Delivery rate</span></div>
            <div className="scoring-stat"><strong>{overview?.bounceRate ?? 0}%</strong><span>Bounce rate</span></div>
          </div>

          <section className="card scoring-card" aria-label="Delivery trend">
            <h3>Delivery trend</h3>
            {trends.length === 0 ? <EmptyState compact title="No trend data" description="Queue and send emails to see trends." /> : (
              <div className="scoring-distribution">
                {trends.map((item) => (
                  <div key={item.date} className="scoring-distribution__row">
                    <span className="scoring-distribution__label">{item.date}</span>
                    <div className="scoring-distribution__bar">
                      <div className="scoring-distribution__fill scoring-distribution__fill--info" style={{ width: `${Math.max(4, Math.round(((item.sent || 0) / maxTrend) * 100))}%` }} />
                    </div>
                    <span className="scoring-distribution__count">{item.sent || 0}</span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card scoring-card" aria-label="Campaign performance">
            <h3>Campaign performance</h3>
            {campaigns.length === 0 ? <EmptyState compact title="No campaigns" description="Create campaigns to compare performance." /> : (
              <div className="verification-history">
                {campaigns.map((item) => (
                  <article key={item.campaign.id} className="verification-history__row">
                    <strong>{item.campaign.name}</strong>
                    <span className="scoring-muted">{item.campaign.status}</span>
                    <span>Sent: {item.metrics.sentCount}</span>
                    <span>Delivered: {item.metrics.deliveredCount}</span>
                    <span>Bounced: {item.metrics.bouncedCount}</span>
                    <span>Failed: {item.metrics.failedCount}</span>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default AnalyticsPage
