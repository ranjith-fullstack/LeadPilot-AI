import { Link } from 'react-router-dom'
import { History } from 'lucide-react'
import { EmptyState } from '../../../components/common/EmptyState'
import { formatBool, formatDate, leadDisplayName } from '../utils/verification'
import { VerificationStatusBadge } from './VerificationStatusBadge'

/**
 * Persisted verification history. Each row is a stored check, not a live or
 * inferred result. Rejected/older checks remain visible so the audit trail is
 * honest.
 */
export function VerificationHistory({
  items = [],
  showLead = false,
  emptyTitle = 'No verification history',
  emptyDescription = 'Run a check to store a technical result for this lead.',
}) {
  if (!items.length) {
    return <EmptyState icon={History} title={emptyTitle} description={emptyDescription} />
  }

  return (
    <div className="verification-history" aria-label="Verification history">
      {items.map((item) => (
        <article key={item.id} className="verification-history__row">
          <div className="verification-history__main">
            {showLead ? (
              <Link className="link" to={`/leads/${item.leadId}?tab=verification`}>
                {leadDisplayName(item.lead)}
              </Link>
            ) : null}
            <span className="verification-history__email">
              {item.normalizedEmail || item.email || 'Unavailable'}
            </span>
            <VerificationStatusBadge status={item.status} />
            <span className="verification-muted">{formatDate(item.checkedAt)}</span>
          </div>
          <div className="verification-history__meta">
            <span>MX: {formatBool(item.hasMxRecords)}</span>
            <span>Disposable: {formatBool(item.isDisposable)}</span>
            <span>Role-based: {formatBool(item.isRoleBased)}</span>
            <span>Mailbox: Unknown</span>
          </div>
          {item.explanation ? (
            <p className="verification-history__explanation">{item.explanation}</p>
          ) : null}
        </article>
      ))}
    </div>
  )
}

export default VerificationHistory
