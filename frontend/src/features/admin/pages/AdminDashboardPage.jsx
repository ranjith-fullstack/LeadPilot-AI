import {
  Activity,
  Building2,
  CircleDollarSign,
  CreditCard,
  Gauge,
  Layers,
  ShieldAlert,
  Users,
  Workflow,
  Megaphone,
  UserPlus,
} from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Badge } from '../../../components/common/Badge'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { dateTime, money, number, titleCase, userLabel } from '../adminUtils'

function StatCard({ icon: Icon, label, value, hint, tone = 'default' }) {
  return (
    <article className={`admin-stat admin-stat--${tone}`}>
      <span className="admin-stat__icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <div>
        <p className="admin-stat__label">{label}</p>
        <p className="admin-stat__value">{value}</p>
        {hint ? <p className="admin-stat__hint">{hint}</p> : null}
      </div>
    </article>
  )
}

export function AdminDashboardPage() {
  const { data, loading, error } = useAdminResource(() => adminService.dashboard())

  const orgs = data?.organizations ?? {}
  const subs = data?.subscriptions ?? {}
  const revenue = data?.revenue ?? {}
  const usage = data?.usage ?? {}

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Platform overview"
        title="Super admin dashboard"
        description="Platform-wide health, tenant activity and commercial metrics. Revenue excludes test subscriptions."
      />

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      {loading || !data ? (
        <div className="admin-card">
          <LoadingSkeleton height={220} />
        </div>
      ) : (
        <>
          <section className="admin-section">
            <div className="admin-stat-grid">
              <StatCard icon={Building2} label="Organizations" value={number(orgs.total)} hint={`${number(orgs.active)} active · ${number(orgs.suspended)} suspended`} />
              <StatCard icon={Users} label="Users" value={number(data.users?.total)} hint="All platform accounts" />
              <StatCard icon={CreditCard} label="Active subscriptions" value={number(subs.active)} hint={`${number(subs.trial)} trials · ${number(subs.pastDue)} past due`} />
              <StatCard icon={ShieldAlert} label="Failed payments" value={number(subs.failedPayments)} tone={subs.failedPayments ? 'danger' : 'default'} hint="All time" />
            </div>

            <div className="admin-stat-grid">
              <StatCard icon={CircleDollarSign} label="MRR (commercial)" value={money(revenue.mrr, revenue.currency)} hint="Excludes test subscriptions" tone="success" />
              <StatCard icon={Gauge} label="ARR (commercial)" value={money(revenue.arr, revenue.currency)} hint="MRR × 12" tone="success" />
              <StatCard icon={Layers} label="Estimated MRR (incl. test)" value={money(revenue.estimatedMrr, revenue.currency)} hint="Estimate only" tone="warning" />
              <StatCard icon={Activity} label="Platform errors (24h)" value={number(data.platformErrors)} tone={data.platformErrors ? 'danger' : 'default'} hint="Server-side 5xx and health errors" />
            </div>

            <div className="admin-stat-grid">
              <StatCard icon={UserPlus} label="Leads" value={number(usage.leads)} hint="Across all tenants" />
              <StatCard icon={Megaphone} label="Campaigns" value={number(usage.campaigns)} hint="Across all tenants" />
              <StatCard icon={Workflow} label="Workflow executions" value={number(usage.workflowExecutions)} hint="All time" />
              <StatCard icon={Layers} label="Test subscriptions" value={number(subs.test)} hint="Manual / internal accounts" />
            </div>

            <p className="admin-note">{revenue.note}</p>
          </section>

          <div className="admin-grid-2">
            <section className="admin-card">
              <div className="admin-card__head">
                <div>
                  <h2>Recent platform events</h2>
                  <p>Latest health and background job signals.</p>
                </div>
              </div>
              {(data.recentEvents || []).length === 0 ? (
                <p className="admin-muted">No events recorded yet.</p>
              ) : (
                <ul className="admin-event-list">
                  {data.recentEvents.map((event) => (
                    <li key={event.id}>
                      <Badge tone={event.status === 'operational' ? 'success' : event.status === 'down' || event.status === 'ERROR' ? 'danger' : 'warning'}>
                        {titleCase(event.status)}
                      </Badge>
                      <div>
                        <strong>{event.component}</strong>
                        <p>{event.message || 'Heartbeat'}</p>
                      </div>
                      <time>{dateTime(event.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="admin-card">
              <div className="admin-card__head">
                <div>
                  <h2>Recent admin activity</h2>
                  <p>Platform-scoped audit trail.</p>
                </div>
              </div>
              {(data.recentAudit || []).length === 0 ? (
                <p className="admin-muted">No admin actions recorded yet.</p>
              ) : (
                <ul className="admin-activity-list">
                  {data.recentAudit.map((log) => (
                    <li key={log.id}>
                      <span className="admin-activity-list__dot" aria-hidden="true" />
                      <div>
                        <strong>{titleCase(log.action)}</strong>
                        <p>
                          {log.resourceType}
                          {log.actor ? ` · ${userLabel(log.actor)}` : ''}
                        </p>
                      </div>
                      <time>{dateTime(log.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}

export default AdminDashboardPage
