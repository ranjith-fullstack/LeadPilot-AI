import { History } from 'lucide-react'
import { Badge } from '../../../components/common/Badge'
import { EmptyState } from '../../../components/common/EmptyState'
import { fieldLabel, formatDate, formatEnrichmentValue, sourceTypeLabel } from '../utils/enrichment'

const DECISION_META = {
  PENDING: { label: 'Pending', tone: 'info' },
  ACCEPTED: { label: 'Accepted', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'neutral' },
}

function decisionDate(record) {
  return record.acceptedAt || record.collectedAt
}

/**
 * Full field-level audit trail, including rejected suggestions. Accepted values
 * are shown exactly as they were stored, not recomputed from the lead.
 */
export function EnrichmentHistory({ records = [] }) {
  if (records.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No enrichment history"
        description="Collected suggestions and review decisions will be listed here."
      />
    )
  }

  return (
    <div className="enrichment-history" aria-label="Enrichment history">
      {records.map((record) => {
        const meta = DECISION_META[record.verificationStatus] || {
          label: record.verificationStatus,
          tone: 'neutral',
        }
        return (
          <article key={record.id} className="enrichment-history__row">
            <div className="enrichment-history__main">
              <strong>{fieldLabel(record.fieldName)}</strong>
              <Badge tone={meta.tone}>{meta.label}</Badge>
              <span className="enrichment-muted">{sourceTypeLabel(record.sourceType)}</span>
            </div>
            <div className="enrichment-history__values">
              <span>
                <em>Before:</em> {formatEnrichmentValue(record.fieldName, record.oldValue)}
              </span>
              <span>
                <em>Suggested:</em> {formatEnrichmentValue(record.fieldName, record.newValue)}
              </span>
            </div>
            <div className="enrichment-history__meta">
              <span>{formatDate(decisionDate(record))}</span>
              {record.acceptedBy ? (
                <span>
                  by {record.acceptedBy.firstName} {record.acceptedBy.lastName}
                </span>
              ) : null}
              {record.sourceUrl ? (
                <a className="link" href={record.sourceUrl} target="_blank" rel="noreferrer noopener">
                  {record.sourceUrl}
                </a>
              ) : null}
            </div>
          </article>
        )
      })}
    </div>
  )
}

export default EnrichmentHistory
