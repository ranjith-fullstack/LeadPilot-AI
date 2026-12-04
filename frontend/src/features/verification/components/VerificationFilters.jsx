import { Filter } from 'lucide-react'
import { Select } from '../../../components/common/Select'
import { STATUS_FILTER_OPTIONS } from '../utils/verification'

/**
 * Filter by technical result. The filter never merges states into "valid" or
 * "invalid"; every status remains selectable.
 */
export function VerificationFilters({ status, onChange, count, total, disabled = false }) {
  return (
    <div className="verification-filters">
      <span className="verification-filters__icon" aria-hidden="true">
        <Filter size={15} />
      </span>
      <Select
        label="Filter by result"
        hideLabel
        value={status}
        onChange={(event) => onChange?.(event.target.value)}
        options={STATUS_FILTER_OPTIONS}
        disabled={disabled}
        wrapperClassName="verification-filters__select"
      />
      {typeof count === 'number' && typeof total === 'number' ? (
        <span className="verification-muted">
          Showing {count} of {total}
        </span>
      ) : null}
    </div>
  )
}

export default VerificationFilters
