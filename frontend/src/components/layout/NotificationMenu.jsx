import { Link } from 'react-router-dom'
import {
  Bell,
  PauseCircle,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react'
import { Badge } from '../common/Badge'
import {
  Dropdown,
  useDropdownClose,
} from '../common/Dropdown'

const DEMO_ALERTS = [
  {
    id: 'alert-1',
    icon: UserPlus,
    tone: 'brand',
    title: 'New high-intent lead',
    description: 'Northstar Labs matched your ideal customer profile.',
    time: '12m ago',
    unread: true,
  },
  {
    id: 'alert-2',
    icon: Sparkles,
    tone: 'success',
    title: 'Enrichment completed',
    description: '24 demo contacts gained verified work emails.',
    time: '1h ago',
    unread: true,
  },
  {
    id: 'alert-3',
    icon: PauseCircle,
    tone: 'warning',
    title: 'Sequence paused',
    description: 'A campaign preview paused after three bounces.',
    time: 'Yesterday',
    unread: false,
  },
]

function NotificationPanel() {
  const closeMenu = useDropdownClose()

  return (
    <div className="notification-panel">
      <header className="notification-panel__header">
        <div>
          <div className="notification-panel__title-row">
            <h2 className="type-card">Notifications</h2>
            <Badge tone="warning">Preview</Badge>
          </div>
          <p className="type-caption">Sample alerts demonstrate this surface.</p>
        </div>
        <button
          type="button"
          className="icon-btn icon-btn--ghost icon-btn--sm"
          onClick={() => closeMenu?.()}
          aria-label="Close notifications"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </header>

      <ul className="notification-list">
        {DEMO_ALERTS.map((alert) => {
          const Icon = alert.icon
          return (
            <li
              className="notification-item"
              key={alert.id}
              data-unread={alert.unread || undefined}
            >
              <span
                className={`notification-item__icon notification-item__icon--${alert.tone}`}
                aria-hidden="true"
              >
                <Icon size={16} />
              </span>
              <div className="notification-item__body">
                <p className="notification-item__title">{alert.title}</p>
                <p className="notification-item__description">
                  {alert.description}
                </p>
                <p className="notification-item__time">{alert.time}</p>
              </div>
              {alert.unread ? (
                <span className="notification-item__unread">
                  <span className="sr-only">Unread</span>
                </span>
              ) : null}
            </li>
          )
        })}
      </ul>

      <footer className="notification-panel__footer">
        <p>Live alerts connect with the CRM API in a later module.</p>
        <Link
          to="/settings"
          className="link notification-panel__link"
          onClick={() => closeMenu?.()}
        >
          Notification settings
        </Link>
      </footer>
    </div>
  )
}

export function NotificationMenu() {
  return (
    <Dropdown
      menuRole="dialog"
      menuLabel="Notifications preview"
      align="end"
      menuClassName="dropdown__menu--panel"
      trigger={
        <button
          type="button"
          className="icon-btn icon-btn--ghost notification-trigger"
          aria-label="Notifications, 3 sample alerts"
        >
          <Bell size={18} aria-hidden="true" />
          <span className="notification-trigger__dot" aria-hidden="true" />
        </button>
      }
    >
      <NotificationPanel />
    </Dropdown>
  )
}

export default NotificationMenu
