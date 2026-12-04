import { cx } from '../../utils/cx'

export function Tooltip({
  children,
  content,
  side = 'top',
  className,
}) {
  if (!content) return children

  return (
    <span className={cx('tip', `tip--${side}`, className)}>
      <span className="tip__bubble" role="tooltip">
        {content}
      </span>
      {children}
    </span>
  )
}

export default Tooltip
