import { useNavigate } from 'react-router-dom'
import { ChevronDown, Info, LogOut, Settings, UserRound } from 'lucide-react'
import { Avatar } from '../common/Avatar'
import { useAuth } from '../../context/AuthContext'
import {
  Dropdown,
  DropdownHeader,
  DropdownItem,
  DropdownSeparator,
} from '../common/Dropdown'

export function UserMenu({ onAbout }) {
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const name = user ? `${user.firstName} ${user.lastName}` : 'Alex Morgan'
  const email = user?.email || 'alex@leadpilot.demo'

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <Dropdown
      menuLabel="Account menu"
      trigger={
        <button
          type="button"
          className="user-menu__trigger"
          aria-label="Open account menu"
        >
          <Avatar name={name} size="sm" status="online" />
          <span className="user-menu__meta">
            <span className="user-menu__name">{name}</span>
            <span className="user-menu__role">{user?.status || 'Active'}</span>
          </span>
          <ChevronDown
            className="user-menu__chevron"
            size={14}
            aria-hidden="true"
          />
        </button>
      }
    >
      <DropdownHeader>
        <div className="user-menu__header">
          <Avatar name={name} size="lg" status="online" />
          <div className="user-menu__header-text">
            <p className="user-menu__header-name">{name}</p>
            <p className="user-menu__header-email">{email}</p>
          </div>
        </div>
      </DropdownHeader>
      <DropdownSeparator />
      <DropdownItem
        icon={UserRound}
        description="Profile editing is not wired up"
        disabled
      >
        My profile
      </DropdownItem>
      <DropdownItem
        icon={Settings}
        onSelect={() => navigate('/settings')}
      >
        Settings
      </DropdownItem>
      <DropdownItem icon={Info} onSelect={onAbout}>
        About this build
      </DropdownItem>
      <DropdownSeparator />
      <DropdownItem icon={LogOut} onSelect={handleLogout}>
        Sign out
      </DropdownItem>
    </Dropdown>
  )
}

export default UserMenu
