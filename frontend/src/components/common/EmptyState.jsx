import { Inbox } from 'lucide-react'
import { cx } from '../../utils/cx'

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing here yet',
  description,
  action,
  compact = false,
  className,
}) {
  return (
    <div className={cx('empty-state', compact && 'empty-state--compact', className)}>
      <span className="empty-state__icon" aria-hidden="true">
        <Icon size={compact ? 18 : 22} />
      </span>
      <h3 className="empty-state__title">{title}</h3>
      {description ? (
        <p className="empty-state__description">{description}</p>
      ) : null}
      {action ? <div className="empty-state__action">{action}</div> : null}
    </div>
  )
}

export default EmptyState
