import { AlertTriangle, Sparkles } from 'lucide-react'
import { formatEnrichmentValue } from '../utils/enrichment'

/**
 * Shows the reviewer the exact conflict. A populated lead field is never
 * replaced automatically; the suggested value only becomes the lead value after
 * an explicit acceptance.
 */
export function FieldConflictView({ fieldName, oldValue, newValue }) {
  const hasExisting = oldValue !== null && oldValue !== undefined && String(oldValue).trim() !== ''

  return (
    <div className="field-conflict">
      <div className="field-conflict__column">
        <span className="field-conflict__label">
          {hasExisting ? (
            <>
              <AlertTriangle size={13} aria-hidden="true" /> Existing value (kept until accepted)
            </>
          ) : (
            'Current value'
          )}
        </span>
        <p className="field-conflict__value">
          {hasExisting ? formatEnrichmentValue(fieldName, oldValue) : 'Empty'}
        </p>
      </div>
      <div className="field-conflict__column field-conflict__column--suggested">
        <span className="field-conflict__label">
          <Sparkles size={13} aria-hidden="true" /> Suggested value
        </span>
        <p className="field-conflict__value">{formatEnrichmentValue(fieldName, newValue)}</p>
      </div>
    </div>
  )
}

export default FieldConflictView
