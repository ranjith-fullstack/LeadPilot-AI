import { MailCheck, RefreshCw } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import {
  confidenceLabel,
  formatBool,
  formatDate,
  mailboxExistenceLabel,
} from '../utils/verification'
import { VerificationExplanation } from './VerificationExplanation'
import { VerificationStatusBadge } from './VerificationStatusBadge'

function DetailRow({ label, children }) {
  return (
    <div className="verification-detail">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/**
 * Full persisted result for the latest check. Original and normalized values
 * are shown side by side so normalization is never hidden.
 */
export function VerificationDetails({
  record,
  leadEmail,
  busy = false,
  notice = '',
  error = '',
  onCheckAgain,
  disabled = false,
}) {
  const hasEmail = Boolean(leadEmail && String(leadEmail).trim())
  const uncertain = record && ['DNS_TEMPORARY_FAILURE', 'UNKNOWN'].includes(record.status)

  if (!record) {
    return (
      <section className="card verification-card" aria-label="Email verification details">
        <div className="verification-card__head">
          <div>
            <h3>Email verification</h3>
            <p className="verification-muted">
              No email check has been stored for this lead yet.
            </p>
          </div>
          <MailCheck size={18} aria-hidden="true" />
        </div>

        <p className="verification-muted">
          {hasEmail
            ? 'Running a check validates syntax, domain format, disposable and role signals, and MX records. It never confirms that a mailbox exists.'
            : 'This lead has no email address. Add an email to the lead before running verification.'}
        </p>

        {notice ? <p className="verification-notice" role="status">{notice}</p> : null}
        {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

        <div className="verification-actions">
          <Button
            leadingIcon={MailCheck}
            loading={busy}
            disabled={disabled || !hasEmail}
            onClick={() => onCheckAgain?.()}
          >
            Check email
          </Button>
        </div>
      </section>
    )
  }

  return (
    <section className="card verification-card" aria-label="Email verification details">
      <div className="verification-card__head">
        <div>
          <h3>Email verification</h3>
          <p className="verification-muted">
            Last checked {formatDate(record.checkedAt)}
          </p>
        </div>
        <VerificationStatusBadge status={record.status} />
      </div>

      <dl className="verification-detail-grid">
        <DetailRow label="Original email">{record.email || 'Unavailable'}</DetailRow>
        <DetailRow label="Normalized email">{record.normalizedEmail || 'Unavailable'}</DetailRow>
        <DetailRow label="Syntax">{formatBool(record.syntaxValid)}</DetailRow>
        <DetailRow label="Domain format">{formatBool(record.domainValid)}</DetailRow>
        <DetailRow label="MX records">{formatBool(record.hasMxRecords)}</DetailRow>
        <DetailRow label="Disposable domain">{formatBool(record.isDisposable)}</DetailRow>
        <DetailRow label="Role-based">
          {formatBool(record.isRoleBased)}
          {record.rolePattern ? ` (${record.rolePattern}@)` : ''}
        </DetailRow>
        <DetailRow label="Mailbox existence">{mailboxExistenceLabel(record.mailboxExistence)}</DetailRow>
        <DetailRow label="Confidence">{confidenceLabel(record.confidence)}</DetailRow>
        {record.mxHost ? <DetailRow label="First MX host">{record.mxHost}</DetailRow> : null}
        {record.dnsErrorCode ? <DetailRow label="DNS error code">{record.dnsErrorCode}</DetailRow> : null}
      </dl>

      <VerificationExplanation
        explanation={record.explanation}
        confidence={record.confidence}
        mailboxExistence={record.mailboxExistence}
      />

      {notice ? <p className="verification-notice" role="status">{notice}</p> : null}
      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

      <div className="verification-actions">
        <Button
          variant="secondary"
          leadingIcon={RefreshCw}
          loading={busy}
          disabled={disabled || !hasEmail}
          onClick={() => onCheckAgain?.()}
        >
          {uncertain ? 'Retry check' : 'Check again'}
        </Button>
      </div>
    </section>
  )
}

export default VerificationDetails
