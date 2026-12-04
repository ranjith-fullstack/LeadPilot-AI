import { cx } from '../../utils/cx'
import { Tooltip } from './Tooltip'

/**
 * A 1:1 icon action. `label` is required because icon-only controls must have
 * an accessible name. Set `tooltip` for the visual affordance.
 */
export function IconButton({
  children,
  label,
  variant = 'ghost',
  size = 'md',
  tooltip,
  className,
  type = 'button',
  ...props
}) {
  const button = (
    <button
      type={type}
      className={cx(
        'icon-btn',
        `icon-btn--${variant}`,
        `icon-btn--${size}`,
        className,
      )}
      aria-label={label}
      {...props}
    >
      {children}
    </button>
  )

  return tooltip ? (
    <Tooltip content={tooltip} side="bottom">
      {button}
    </Tooltip>
  ) : (
    button
  )
}

export default IconButton
