import { PageHeader } from '../../../components/common/PageHeader'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { Badge } from '../../../components/common/Badge'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { number, statusTone, titleCase } from '../adminUtils'

const METRIC_LABELS = {
  leads: 'Leads created',
  ai_generations: 'AI requests',
  campaigns: 'Email campaigns',
  email_deliveries: 'Email deliveries',
  workflow_executions: 'Workflow executions',
  active_users: 'Active users',
  api_requests: 'API requests',
  storage_mb: 'Storage (MB)',
}

export function AdminUsagePage() {
  const { data, loading, error } = useAdminResource(() => adminService.usage())

  const metrics = data?.metrics ?? []
  const topOrganizations = data?.topOrganizations ?? []
  const byStatus = data?.subscriptionsByStatus ?? {}

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Metering"
        title="Platform usage"
        description="Aggregated usage counters across tenants for the current billing period."
      />

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      {loading ? <div className="admin-card"><LoadingSkeleton height={220} /></div> : (
        <>
          <section className="admin-section">
            <h2 className="admin-section__title">Usage by metric</h2>
            <div className="admin-stat-grid">
              {metrics.map((row) => (
                <article key={row.metric} className="admin-stat">
                  <div>
                    <p className="admin-stat__label">{METRIC_LABELS[row.metric] || titleCase(row.metric)}</p>
                    <p className="admin-stat__value">{number(row.total)}</p>
                  </div>
                </article>
              ))}
              {metrics.length === 0 ? <p className="admin-muted">No usage counters recorded yet.</p> : null}
            </div>
          </section>

          <div className="admin-grid-2">
            <section className="admin-card">
              <h2>Top organizations by usage</h2>
              {topOrganizations.length === 0 ? <p className="admin-muted">No usage yet.</p> : (
                <ol className="admin-ranked-list">
                  {topOrganizations.map((row, index) => (
                    <li key={row.organizationId}>
                      <span className="admin-ranked-list__index">{index + 1}</span>
                      <div>
                        <strong>{row.organization?.name || row.organizationId}</strong>
                        <small>{row.organization?.slug}</small>
                      </div>
                      <span className="admin-ranked-list__value">{number(row.total)}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="admin-card">
              <h2>Subscriptions by status</h2>
              <ul className="admin-status-list">
                {Object.entries(byStatus).map(([status, count]) => (
                  <li key={status}>
                    <Badge tone={statusTone(status)} dot>{titleCase(status)}</Badge>
                    <span>{number(count)}</span>
                  </li>
                ))}
                {Object.keys(byStatus).length === 0 ? <p className="admin-muted">No subscriptions yet.</p> : null}
              </ul>
            </section>
          </div>
        </>
      )}
    </div>
  )
}

export default AdminUsagePage
