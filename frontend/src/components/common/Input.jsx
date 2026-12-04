import { forwardRef, useId } from 'react'
import { cx } from '../../utils/cx'

/**
 * Text input with label, helper text, error messaging and optional leading
 * icon. Error text is announced and wired through aria-describedby.
 */
export const Input = forwardRef(function Input(
  {
    label,
    hint,
    error,
    id: idProp,
    className,
    leadingIcon: LeadingIcon = null,
    trailing = null,
    required = false,
    wrapperClassName,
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
        <label className="field__label" htmlFor={id}>
          {label}
          {required ? (
            <span className="field__required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div className={cx('field__control', LeadingIcon && 'has-leading')}>
        {LeadingIcon ? (
          <LeadingIcon className="field__leading" size={16} aria-hidden="true" />
        ) : null}
        <input
          ref={ref}
          id={id}
          className={cx('input', className)}
          required={required}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          {...props}
        />
        {trailing ? <div className="field__trailing">{trailing}</div> : null}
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

export default Input
