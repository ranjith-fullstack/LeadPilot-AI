import { cx } from '../../utils/cx'

function initialsFromName(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const STATUS_LABELS = {
  online: 'Online',
  away: 'Away',
  busy: 'Busy',
  offline: 'Offline',
}

export function Avatar({
  name = '',
  src,
  size = 'md',
  status,
  className,
}) {
  return (
    <span
      className={cx('avatar', `avatar--${size}`, className)}
      title={name || undefined}
    >
      {src ? (
        <img className="avatar__image" src={src} alt={name} />
      ) : (
        <span className="avatar__initials" aria-hidden="true">
          {initialsFromName(name)}
        </span>
      )}
      {!src && name ? <span className="sr-only">{name}</span> : null}
      {status ? (
        <span
          className={cx('avatar__status', `avatar__status--${status}`)}
          title={STATUS_LABELS[status]}
        >
          <span className="sr-only">{STATUS_LABELS[status]}</span>
        </span>
      ) : null}
    </span>
  )
}

export default Avatar
