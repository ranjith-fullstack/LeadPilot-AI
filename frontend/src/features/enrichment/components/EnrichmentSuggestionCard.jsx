import { Check, X } from 'lucide-react'
import { Badge } from '../../../components/common/Badge'
import { Button } from '../../../components/common/Button'
import { fieldLabel } from '../utils/enrichment'
import { FieldConflictView } from './FieldConflictView'
import { SourceCitation } from './SourceCitation'

/**
 * One reviewable suggestion. Accept and reject are real backend actions; while
 * either is in flight both buttons are disabled for that record.
 */
export function EnrichmentSuggestionCard({
  record,
  selected = false,
  onToggle,
  onAccept,
  onReject,
  busy = false,
  selectable = true,
}) {
  return (
    <article className={`enrichment-suggestion ${selected ? 'is-selected' : ''}`}>
      <div className="enrichment-suggestion__head">
        <label className="enrichment-suggestion__select">
          {selectable ? (
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggle?.(record.id)}
              aria-label={`Select ${fieldLabel(record.fieldName)} suggestion`}
            />
          ) : null}
          <span>
            <strong>{fieldLabel(record.fieldName)}</strong>
            <Badge tone={record.oldValue ? 'warning' : 'info'}>
              {record.oldValue ? 'Conflict' : 'Empty field'}
            </Badge>
          </span>
        </label>
        <div className="enrichment-suggestion__actions">
          <Button
            size="sm"
            variant="secondary"
            leadingIcon={Check}
            loading={busy === 'accept'}
            disabled={busy !== false}
            onClick={() => onAccept?.(record)}
          >
            Accept
          </Button>
          <Button
            size="sm"
            variant="ghost"
            leadingIcon={X}
            loading={busy === 'reject'}
            disabled={busy !== false}
            onClick={() => onReject?.(record)}
          >
            Reject
          </Button>
        </div>
      </div>

      <FieldConflictView
        fieldName={record.fieldName}
        oldValue={record.oldValue}
        newValue={record.newValue}
      />

      <SourceCitation
        sourceUrl={record.sourceUrl}
        sourceType={record.sourceType}
        confidence={record.confidence}
        collectedAt={record.collectedAt}
      />
    </article>
  )
}

export default EnrichmentSuggestionCard
