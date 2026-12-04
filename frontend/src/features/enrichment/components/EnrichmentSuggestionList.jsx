import { CheckCheck, Lightbulb } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { EmptyState } from '../../../components/common/EmptyState'
import { EnrichmentSuggestionCard } from './EnrichmentSuggestionCard'

/**
 * Review queue for pending enrichment suggestions. Selection supports a
 * deliberate bulk acceptance, and each card can still be accepted or rejected
 * individually.
 */
export function EnrichmentSuggestionList({
  suggestions = [],
  selectedIds = new Set(),
  onToggle,
  onToggleAll,
  onAccept,
  onReject,
  onBulkAccept,
  busyRecordId = null,
  busyAction = null,
  bulkBusy = false,
}) {
  if (suggestions.length === 0) {
    return (
      <EmptyState
        icon={Lightbulb}
        title="No suggestions to review"
        description="Run enrichment to collect public company information. Every suggestion will appear here for review."
      />
    )
  }

  const allSelected = suggestions.every((suggestion) => selectedIds.has(suggestion.id))

  return (
    <div className="enrichment-suggestions">
      <div className="enrichment-suggestions__toolbar">
        <label className="enrichment-suggestions__select-all">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={() => onToggleAll?.(!allSelected)}
            aria-label="Select all pending suggestions"
          />
          <span>
            {selectedIds.size} of {suggestions.length} selected
          </span>
        </label>
        <Button
          size="sm"
          variant="primary"
          leadingIcon={CheckCheck}
          loading={bulkBusy}
          disabled={selectedIds.size === 0 || bulkBusy}
          onClick={() => onBulkAccept?.(Array.from(selectedIds))}
        >
          Accept selected
        </Button>
      </div>

      <div className="enrichment-suggestions__list">
        {suggestions.map((suggestion) => (
          <EnrichmentSuggestionCard
            key={suggestion.id}
            record={suggestion}
            selected={selectedIds.has(suggestion.id)}
            onToggle={onToggle}
            onAccept={onAccept}
            onReject={onReject}
            busy={busyRecordId === suggestion.id ? busyAction : false}
          />
        ))}
      </div>
    </div>
  )
}

export default EnrichmentSuggestionList
