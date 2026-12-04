import { cx } from '../../utils/cx'

const TONES = ['neutral', 'brand', 'success', 'warning', 'danger', 'info']

export function Badge({
  children,
  tone = 'neutral',
  dot = false,
  className,
  ...props
}) {
  const safeTone = TONES.includes(tone) ? tone : 'neutral'

  return (
    <span
      className={cx('badge', `badge--${safeTone}`, className)}
      {...props}
    >
      {dot ? <span className="badge__dot" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}

export default Badge
