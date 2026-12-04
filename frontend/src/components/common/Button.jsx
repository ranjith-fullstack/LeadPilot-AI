import { cx } from '../../utils/cx'

/**
 * The single button primitive for LeadPilot. Variants share sizing, spacing
 * and motion so actions read consistently across every surface.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  leadingIcon: LeadingIcon = null,
  trailingIcon: TrailingIcon = null,
  className,
  disabled = false,
  type = 'button',
  fullWidth = false,
  ...props
}) {
  return (
    <button
      type={type}
      className={cx(
        'btn',
        `btn--${variant}`,
        `btn--${size}`,
        fullWidth && 'btn--block',
        loading && 'is-loading',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      {...props}
    >
      {loading ? (
        <span className="btn__spinner" aria-hidden="true" />
      ) : (
        LeadingIcon && (
          <LeadingIcon className="btn__icon" size={16} aria-hidden="true" />
        )
      )}
      <span className="btn__label">{children}</span>
      {!loading && TrailingIcon && (
        <TrailingIcon className="btn__icon" size={16} aria-hidden="true" />
      )}
    </button>
  )
}

export default Button
