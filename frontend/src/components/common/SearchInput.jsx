import { forwardRef } from 'react'
import { Search, X } from 'lucide-react'
import { cx } from '../../utils/cx'

/**
 * Search affordance with a clear action. The input's accessible name comes
 * from `label`, which stays visually hidden when the UI already provides
 * context.
 */
export const SearchInput = forwardRef(function SearchInput(
  {
    value = '',
    onChange,
    onClear,
    label = 'Search',
    placeholder = 'Search…',
    shortcut,
    className,
    onKeyDown,
    ...props
  },
  ref,
) {
  const handleClear = () => {
    onClear?.()
    onChange?.({ target: { value: '' } })
  }

  return (
    <div className={cx('search-input', className)}>
      <Search className="search-input__icon" size={16} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        className="search-input__field"
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={label}
        {...props}
      />
      {value ? (
        <button
          type="button"
          className="search-input__clear"
          onClick={handleClear}
          aria-label="Clear search"
        >
          <X size={14} aria-hidden="true" />
        </button>
      ) : shortcut ? (
        <kbd className="search-input__kbd">{shortcut}</kbd>
      ) : null}
    </div>
  )
})

export default SearchInput
