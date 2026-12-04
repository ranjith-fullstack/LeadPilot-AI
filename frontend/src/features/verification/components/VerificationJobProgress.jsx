import { Ban, RefreshCw, ServerCog } from 'lucide-react'
import { Badge } from '../../../components/common/Badge'
import { Button } from '../../../components/common/Button'
import { formatDate, jobStatusMeta, percent } from '../utils/verification'

/**
 * Live job progress. Counts come from the server after every processed record;
 * the browser only renders the persisted progress.
 */
export function VerificationJobProgress({
  job,
  onCancel,
  onRetry,
  cancelBusy = false,
  retryBusy = false,
  error = '',
  notice = '',
}) {
  if (!job) return null

  const meta = jobStatusMeta(job.status)
  const progress = percent(job.processedRecords, job.totalRecords)
  const running = job.status === 'QUEUED' || job.status === 'RUNNING'
  const terminal = !running
  const errors = job.errorSummary?.errors || []

  return (
    <section className="card verification-card" aria-label="Verification job progress">
      <div className="verification-card__head">
        <div>
          <h3>Verification job</h3>
          <p className="verification-muted">
            Created {formatDate(job.createdAt)}
            {job.completedAt ? ` · finished ${formatDate(job.completedAt)}` : ''}
          </p>
        </div>
        <Badge tone={meta.tone} dot>
          {meta.label}
        </Badge>
      </div>

      <div
        className="verification-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={job.totalRecords || 0}
        aria-valuenow={job.processedRecords || 0}
        aria-label="Verification progress"
      >
        <div className="verification-progress__bar" style={{ width: `${progress}%` }} />
      </div>
      <div className="verification-progress__meta">
        <span>
          {job.processedRecords || 0} of {job.totalRecords || 0} processed ({progress}%)
        </span>
        <span>Failed: {job.failedCount || 0}</span>
      </div>

      <div className="verification-job-counts">
        <span>Syntax valid: {job.validSyntaxCount || 0}</span>
        <span>Domain has MX: {job.mxCount || 0}</span>
        <span>Invalid: {job.invalidCount || 0}</span>
        <span>Unknown: {job.unknownCount || 0}</span>
      </div>

      {job.errorMessage ? (
        <p className="verification-inline-error" role="status">
          {job.errorMessage}
        </p>
      ) : null}

      {errors.length > 0 ? (
        <details className="verification-job-errors">
          <summary>{errors.length} record issue(s)</summary>
          <ul>
            {errors.slice(0, 20).map((item, index) => (
              <li key={`${item.leadId}-${index}`}>
                <code>{item.code}</code> {item.message}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {notice ? <p className="verification-notice" role="status">{notice}</p> : null}
      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

      <div className="verification-actions">
        {running ? (
          <Button
            variant="ghost"
            leadingIcon={Ban}
            loading={cancelBusy}
            onClick={() => onCancel?.(job)}
          >
            Cancel job
          </Button>
        ) : null}
        {terminal ? (
          <Button
            variant="secondary"
            leadingIcon={RefreshCw}
            loading={retryBusy}
            onClick={() => onRetry?.(job)}
          >
            Retry inconclusive checks
          </Button>
        ) : null}
        <span className="verification-muted">
          <ServerCog size={13} aria-hidden="true" /> Results are persisted in PostgreSQL.
        </span>
      </div>
    </section>
  )
}

export default VerificationJobProgress
