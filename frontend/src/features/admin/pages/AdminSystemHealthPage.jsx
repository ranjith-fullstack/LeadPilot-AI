import { RefreshCw, Activity, Database, Mail, Cpu, Workflow } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Button } from '../../../components/common/Button'
import { Badge } from '../../../components/common/Badge'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { dateTime, number, statusTone, titleCase } from '../adminUtils'

const COMPONENT_ICONS = {
  api: Activity,
  database: Database,
  email: Mail,
  ollama: Cpu,
  jobs: Workflow,
}

function healthTone(status) {
  if (status === 'operational') return 'success'
  if (status === 'degraded') return 'warning'
  if (status === 'down') return 'danger'
  return 'neutral'
}

export function AdminSystemHealthPage() {
  const { data, loading, error, reload } = useAdminResource(() => adminService.systemHealth())

  const components = data?.components ?? []
  const jobs = data?.jobs ?? {}

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Monitoring"
        title="System health"
        description="Live checks for the API, database, background jobs, email transport and local AI. Secrets and customer content are never exposed."
        actions={<Button variant="ghost" leadingIcon={RefreshCw} onClick={reload} loading={loading}>Refresh</Button>}
      />

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      {loading && !data ? <div className="admin-card"><LoadingSkeleton height={220} /></div> : data ? (
        <>
          <section className="admin-section">
            <div className="admin-health-grid">
              {components.map((component) => {
                const Icon = COMPONENT_ICONS[component.key] || Activity
                return (
                  <article key={component.key} className="admin-health-card">
                    <span className={`admin-health-card__icon is-${healthTone(component.status)}`} aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    <div>
                      <div className="admin-health-card__head">
                        <h2>{component.label}</h2>
                        <Badge tone={healthTone(component.status)} dot>{titleCase(component.status)}</Badge>
                      </div>
                      <p className="admin-muted">{component.detail || 'No detail available'}</p>
                      {component.latencyMs != null ? <small>{component.latencyMs} ms</small> : null}
                    </div>
                  </article>
                )
              })}
            </div>
          </section>

          <div className="admin-grid-3">
            <section className="admin-card">
              <h2>Runtime</h2>
              <dl className="admin-details">
                <div><dt>Environment</dt><dd>{data.environment}</dd></div>
                <div><dt>Node.js</dt><dd>{data.api?.nodeVersion}</dd></div>
                <div><dt>API status</dt><dd>{titleCase(data.api?.status)}</dd></div>
                <div><dt>DB response</dt><dd>{data.api?.responseTimeMs != null ? `${data.api.responseTimeMs} ms` : '—'}</dd></div>
                <div><dt>Check generated</dt><dd>{dateTime(data.generatedAt)}</dd></div>
              </dl>
            </section>

            <section className="admin-card">
              <h2>Background jobs</h2>
              <dl className="admin-details">
                <div><dt>Workflows queued</dt><dd>{number(jobs.workflows?.queued)}</dd></div>
                <div><dt>Workflows running</dt><dd>{number(jobs.workflows?.running)}</dd></div>
                <div><dt>Workflow failures (24h)</dt><dd>{number(jobs.workflows?.failed24h)}</dd></div>
                <div><dt>Emails queued</dt><dd>{number(jobs.email?.queued)}</dd></div>
                <div><dt>Emails processing</dt><dd>{number(jobs.email?.processing)}</dd></div>
                <div><dt>Email failures (24h)</dt><dd>{number(jobs.email?.failed24h)}</dd></div>
              </dl>
            </section>

            <section className="admin-card">
              <h2>Errors</h2>
              <dl className="admin-details">
                <div><dt>Platform errors (24h)</dt><dd>{number(data.platformErrors24h)}</dd></div>
                <div><dt>Workflow failures (24h)</dt><dd>{number(data.workflowFailures)}</dd></div>
                <div><dt>Recorded error events</dt><dd>{number(data.totals?.errors)}</dd></div>
              </dl>
            </section>
          </div>

          <div className="admin-grid-2">
            <section className="admin-card">
              <h2>Recent errors</h2>
              {(data.recentErrors || []).length === 0 ? <p className="admin-muted">No errors recorded.</p> : (
                <ul className="admin-event-list">
                  {data.recentErrors.map((event) => (
                    <li key={event.id}>
                      <Badge tone={statusTone(event.status)} dot>{titleCase(event.status)}</Badge>
                      <div>
                        <strong>{event.component}</strong>
                        <p>{event.message || 'Error'}</p>
                      </div>
                      <time>{dateTime(event.createdAt)}</time>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="admin-card">
              <h2>Recent health events</h2>
              {(data.recentEvents || []).length === 0 ? <p className="admin-muted">No events recorded.</p> : (
                <ul className="admin-event-list">
                  {data.recentEvents.map((event) => (
                    <li key={event.id}>
                      <Badge tone={healthTone(event.status)} dot>{titleCase(event.status)}</Badge>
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
          </div>
        </>
      ) : null}
    </div>
  )
}

export default AdminSystemHealthPage
