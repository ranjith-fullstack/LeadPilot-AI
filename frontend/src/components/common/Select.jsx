import { forwardRef, useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { cx } from '../../utils/cx'

/**
 * Native select for full keyboard and mobile support, wrapped with the same
 * label / hint / error contract as Input.
 */
export const Select = forwardRef(function Select(
  {
    label,
    hint,
    error,
    id: idProp,
    options = [],
    children,
    placeholder,
    className,
    wrapperClassName,
    required = false,
    hideLabel = false,
    ...props
  },
  ref,
) {
  const autoId = useId()
  const id = idProp || autoId
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = error ? errorId : hint ? hintId : undefined

  return (
    <div className={cx('field', error && 'field--error', wrapperClassName)}>
      {label ? (
        <label
          className={hideLabel ? 'sr-only' : 'field__label'}
          htmlFor={id}
        >
          {label}
          {required ? (
            <span className="field__required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className="select-wrap">
        <select
          ref={ref}
          id={id}
          className={cx('select', className)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          required={required}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
          {children}
        </select>
        <ChevronDown className="select-wrap__chevron" size={16} aria-hidden="true" />
      </div>

      {error ? (
        <p className="field__error" id={errorId} role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
})

export default Select
