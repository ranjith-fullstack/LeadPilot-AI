import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  AtSign,
  CalendarDays,
  Database,
  HelpCircle,
  MailCheck,
  RefreshCw,
  Users,
} from 'lucide-react'
import { Avatar } from '../../components/common/Avatar'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { KpiCard } from './components/KpiCard'
import { LeadAcquisitionChart } from './components/LeadAcquisitionChart'
import { LeadSourceChart } from './components/LeadSourceChart'
import { Panel } from './components/Panel'
import { useAuth } from '../../context/AuthContext'
import { useDashboard } from './hooks/useDashboard'

const STATUS_TONES = {
  NEW: 'info',
  CONTACTED: 'warning',
  VERIFIED: 'brand',
  QUALIFIED: 'success',
  WON: 'success',
  LOST: 'danger',
}

const LEAD_COLUMNS = [
  {
    key: 'name',
    header: 'Lead',
    sortable: true,
    sortValue: (row) => `${row.firstName} ${row.lastName}`,
    render: (row) => (
      <div className="lead-cell">
        <Avatar name={`${row.firstName} ${row.lastName}`} size="sm" />
        <div className="lead-cell__text">
          <span className="lead-cell__name">
            {row.firstName} {row.lastName}
          </span>
          <span className="lead-cell__company">{row.email}</span>
        </div>
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => (
      <Badge tone={STATUS_TONES[row.status] || 'neutral'} dot>
        {row.status}
      </Badge>
    ),
  },
  {
    key: 'source',
    header: 'Source',
    render: (row) => <span className="type-small">{row.source || '—'}</span>,
  },
  {
    key: 'createdAt',
    header: 'Added',
    align: 'right',
    render: (row) => (
      <span className="type-small muted">
        {new Date(row.createdAt).toLocaleDateString()}
      </span>
    ),
  },
]

const RANGE_OPTIONS = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
]

export function DashboardPage() {
  const { user } = useAuth()
  const {
    data,
    loading,
    error,
    range,
    setRange,
    reload,
    hasOrg,
  } = useDashboard()

  const greetingName = user?.firstName || 'there'
  const orgName = 'your workspace'

  const kpis = useMemo(() => {
    const s = data?.summary
    if (!s) return []
    const comp = s.comparison || {}
    return [
      { id: 'totalLeads', label: 'Total leads', value: s.totalLeads, change: null, note: 'Active leads in organization' },
      { id: 'newLeads', label: 'New leads', value: s.newLeads, change: comp.newLeads?.change, note: 'Created in selected range' },
      { id: 'verifiedLeads', label: 'Manually verified', value: s.verifiedLeads, change: comp.verifiedLeads?.change, note: 'Leads marked verified by a teammate — not email deliverability' },
      { id: 'qualifiedLeads', label: 'Qualified leads', value: s.qualifiedLeads, change: comp.qualifiedLeads?.change, note: 'Leads with qualifiedAt set' },
      { id: 'activeCampaigns', label: 'Active campaigns', value: s.activeCampaigns, change: null, note: 'Not available (campaigns module not implemented)' },
      { id: 'emailsSent', label: 'Emails sent', value: s.emailsSent, change: null, note: 'Not available (email module not implemented)' },
      { id: 'repliesReceived', label: 'Replies received', value: s.repliesReceived, change: null, note: 'Not available (email module not implemented)' },
      { id: 'wonOpportunities', label: 'Won opportunities', value: s.wonOpportunities, change: null, note: 'Not available (deals module not implemented)' },
    ]
  }, [data])

  const trends = Array.isArray(data?.trends) ? data.trends : []
  const sources = Array.isArray(data?.sources) ? data.sources : []
  const totalLeadsForSource = sources.reduce((a, b) => a + (b.count || 0), 0)
  const recentLeads = Array.isArray(data?.leads) ? data.leads : []
  const activity = Array.isArray(data?.activity?.items) ? data.activity.items : []

  function handleRangeChange(e) {
    const value = e.target.value
    const to = new Date()
    const from = new Date()
    if (value === '7d') from.setDate(from.getDate() - 7)
    else if (value === '90d') from.setDate(from.getDate() - 90)
    else from.setDate(from.getDate() - 30)
    setRange({ from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) })
  }

  const rangeValue = range.from === defaultFrom() ? '30d' : '30d'

  if (!hasOrg) {
    return (
      <div className="page">
        <PageHeader title="Dashboard" description="Select or create an organization to view metrics." />
        <EmptyState title="No organization" description="Create a workspace to get started." />
      </div>
    )
  }

  if (loading && !data) {
    return (
      <div className="page dashboard-page">
        <LoadingSkeleton height={40} />
        <LoadingSkeleton height={120} />
        <LoadingSkeleton height={260} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="page dashboard-page">
        <PageHeader title={`Good morning, ${greetingName}`} description="Dashboard" />
        <EmptyState title="Unable to load dashboard" description={error} action={<Button onClick={reload}>Retry</Button>} />
      </div>
    )
  }

  return (
    <div className="page dashboard-page">
      <PageHeader
        eyebrow="Workspace overview"
        title={`Good morning, ${greetingName}`}
        description="Live metrics from your organization's data."
        actions={
          <div className="dashboard-page__actions">
            <Select
              hideLabel
              label="Date range"
              options={RANGE_OPTIONS}
              value={rangeValue}
              onChange={handleRangeChange}
              wrapperClassName="dashboard-range"
            />
            <Button leadingIcon={RefreshCw} variant="secondary" onClick={reload}>
              Refresh
            </Button>
          </div>
        }
      />

      <section className="kpi-grid" aria-label="Key performance indicators">
        {kpis.map((metric) => (
          <KpiCard key={metric.id} metric={metric} />
        ))}
      </section>

      <Panel
        id="verification-panel"
        title="Email verification"
        description="Separate technical signals from the latest stored check per lead"
        action={
          <Link to="/verification" className="panel__link">
            Open verification
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        }
      >
        {(() => {
          const verification = data?.verification || {}
          const stats = [
            { id: 'checked', icon: MailCheck, label: 'Leads checked', value: verification.totalChecked ?? 0 },
            { id: 'syntax', icon: AtSign, label: 'Syntax valid', value: verification.syntaxValidCount ?? 0 },
            { id: 'mx', icon: MailCheck, label: 'Domain has MX', value: verification.mxCount ?? 0 },
            { id: 'invalid', icon: AlertTriangle, label: 'Invalid', value: verification.invalidCount ?? 0 },
            { id: 'unknown', icon: HelpCircle, label: 'Unknown', value: verification.unknownCount ?? 0 },
            { id: 'disposable', icon: AlertTriangle, label: 'Disposable', value: verification.disposableCount ?? 0 },
            { id: 'role', icon: Users, label: 'Role-based', value: verification.roleBasedCount ?? 0 },
          ]
          return (
            <div className="verification-stats verification-stats--dashboard">
              {stats.map(({ id, icon: Icon, label, value }) => (
                <div className="verification-stat" key={id}>
                  <Icon size={16} aria-hidden="true" />
                  <div>
                    <strong>{value}</strong>
                    <span>{label}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        })()}
        <p className="verification-disclaimer">
          These are independent technical counts, not a single deliverability score. Mailbox
          existence is never confirmed.
        </p>
      </Panel>

      <div className="dashboard-grid">
        <Panel
          id="acquisition-panel"
          title="Lead acquisition"
          description="Leads created over time"
          className="dashboard-grid__wide"
        >
          {trends.length === 0 ? (
            <EmptyState title="No trend data" description="Lead acquisition will appear once leads are added." />
          ) : (
            <LeadAcquisitionChart
              data={{
                labels: trends.map((t) => t.date.slice(5)),
                newLeads: trends.map((t) => t.count),
                qualified: trends.map(() => 0),
              }}
            />
          )}
        </Panel>

        <Panel id="sources-panel" title="Lead sources" description="Where leads originated">
          {sources.length === 0 ? (
            <EmptyState title="No source data" description="Lead sources will appear once leads are added." />
          ) : (
            <LeadSourceChart
              sources={sources.map((s, i) => ({
                id: s.source || `src-${i}`,
                label: s.source || 'Unknown',
                value: totalLeadsForSource ? Math.round((s.count / totalLeadsForSource) * 100) : 0,
              }))}
              total={totalLeadsForSource}
            />
          )}
        </Panel>
      </div>

      <Panel
        id="recent-leads-panel"
        title="Recent leads"
        description="The newest leads in the workspace"
        action={
          <Link to="/leads" className="panel__link">
            Open leads
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        }
        bodyClassName="panel__body--flush"
      >
        <DataTable
          columns={LEAD_COLUMNS}
          rows={recentLeads}
          caption="Recent leads"
          pageSize={5}
          emptyState={
            <EmptyState
              icon={Users}
              title="No leads yet"
              description="Lead records will appear here once leads are added."
            />
          }
        />
      </Panel>

      <div className="dashboard-grid dashboard-grid--even">
        <Panel id="activity-panel" title="Recent activity" description="Organization audit events">
          {activity.length === 0 ? (
            <EmptyState title="No activity" description="Activity will appear as your team works." />
          ) : (
            <ul className="activity-feed">
              {activity.map((a) => (
                <li className="activity-item" key={a.id}>
                  <div className="activity-item__body">
                    <p className="activity-item__title">{a.action}</p>
                    <p className="activity-item__detail">
                      {a.resourceType} {a.resourceId || ''} · {a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : 'system'}
                    </p>
                  </div>
                  <span className="activity-item__time">
                    {new Date(a.createdAt).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel id="follow-ups-panel" title="Upcoming follow-ups" description="Task module not implemented">
          <EmptyState title="Not available" description="Follow-up tasks will appear once the task module is implemented." />
        </Panel>
      </div>

      <div className="dashboard-footnote">
        <CalendarDays size={14} aria-hidden="true" />
        <p>
          Metrics are live from your organization's data. Campaign, email, and deal metrics are unavailable until those modules are implemented.
        </p>
      </div>
    </div>
  )
}

function defaultFrom() {
  const d = new Date()
  d.setDate(d.getDate() - 30)
  return d.toISOString().slice(0, 10)
}

export default DashboardPage
