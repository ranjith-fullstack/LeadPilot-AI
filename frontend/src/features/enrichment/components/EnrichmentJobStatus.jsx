import { Badge } from '../../../components/common/Badge'

const STATUS_META = {
  QUEUED: { label: 'Queued', tone: 'info' },
  RUNNING: { label: 'Running', tone: 'brand' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  PARTIALLY_COMPLETED: { label: 'Partially completed', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
}

export function EnrichmentJobStatus({ job, loading = false, error = '' }) {
  if (loading && !job) {
    return <p className="enrichment-muted">Loading enrichment status…</p>
  }
  if (error) {
    return (
      <p className="auth-form__error" role="alert">
        {error}
      </p>
    )
  }
  if (!job) return null

  const meta = STATUS_META[job.status] || { label: job.status || 'Unknown', tone: 'neutral' }

  return (
    <div className="enrichment-job" role="status">
      <div className="enrichment-job__head">
        <span className="enrichment-job__label">Enrichment job</span>
        <Badge tone={meta.tone} dot>
          {meta.label}
        </Badge>
      </div>
      <dl className="enrichment-job__meta">
        <div>
          <dt>Source</dt>
          <dd>{job.sourceUrl || 'Unavailable'}</dd>
        </div>
        <div>
          <dt>Started</dt>
          <dd>{job.startedAt ? new Date(job.startedAt).toLocaleString() : 'Not started'}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{job.completedAt ? new Date(job.completedAt).toLocaleString() : 'Not completed'}</dd>
        </div>
        {job.errorCode ? (
          <div>
            <dt>Error</dt>
            <dd>
              {job.errorCode}
              {job.errorMessage ? ` — ${job.errorMessage}` : ''}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  )
}

export default EnrichmentJobStatus
