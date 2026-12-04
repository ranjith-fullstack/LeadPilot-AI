import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  Building2,
  CreditCard,
  Gauge,
  Layers,
  LayoutDashboard,
  LogOut,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { Button } from '../../components/common/Button'
import { useAuth } from '../../context/AuthContext'
import { adminService } from './services/adminService'
import { userLabel } from './adminUtils'
import './admin.css'

const NAV = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/organizations', label: 'Organizations', icon: Building2 },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
  { to: '/admin/plans', label: 'Plans', icon: Layers },
  { to: '/admin/usage', label: 'Usage', icon: Gauge },
  { to: '/admin/audit-logs', label: 'Audit logs', icon: ScrollText },
  { to: '/admin/system-health', label: 'System health', icon: Activity },
]

function AdminSearch() {
  const navigate = useNavigate()
  const [term, setTerm] = useState('')
  const [results, setResults] = useState(null)
  const [open, setOpen] = useState(false)
  const boxRef = useRef(null)
  const timer = useRef(null)

  useEffect(() => {
    function onClick(event) {
      if (boxRef.current && !boxRef.current.contains(event.target)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current)
    const value = term.trim()
    if (value.length < 2) {
      setResults(null)
      return undefined
    }
    timer.current = setTimeout(async () => {
      try {
        const res = await adminService.search(value)
        setResults(res?.data ?? { organizations: [], users: [] })
        setOpen(true)
      } catch {
        setResults(null)
      }
    }, 250)
    return () => timer.current && clearTimeout(timer.current)
  }, [term])

  function submit(event) {
    event.preventDefault()
    const value = term.trim()
    if (!value) return
    setOpen(false)
    navigate(`/admin/organizations?search=${encodeURIComponent(value)}`)
  }

  const organizations = results?.organizations ?? []
  const users = results?.users ?? []

  return (
    <div className="admin-search" ref={boxRef}>
      <form className="admin-search__form" onSubmit={submit} role="search">
        <Search size={15} aria-hidden="true" />
        <input
          className="admin-search__input"
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          onFocus={() => results && setOpen(true)}
          placeholder="Search organizations or users"
          aria-label="Global search"
        />
      </form>
      {open && results ? (
        <div className="admin-search__results">
          {organizations.length === 0 && users.length === 0 ? (
            <p className="admin-search__empty">No matches</p>
          ) : null}
          {organizations.length > 0 ? (
            <div className="admin-search__group">
              <p className="admin-search__label">Organizations</p>
              {organizations.map((org) => (
                <Link
                  key={org.id}
                  to={`/admin/organizations/${org.id}`}
                  className="admin-search__item"
                  onClick={() => setOpen(false)}
                >
                  <Building2 size={14} aria-hidden="true" />
                  <span>{org.name}</span>
                  <small>{org.status}</small>
                </Link>
              ))}
            </div>
          ) : null}
          {users.length > 0 ? (
            <div className="admin-search__group">
              <p className="admin-search__label">Users</p>
              {users.map((user) => (
                <Link
                  key={user.id}
                  to={`/admin/users?search=${encodeURIComponent(user.email)}`}
                  className="admin-search__item"
                  onClick={() => setOpen(false)}
                >
                  <Users size={14} aria-hidden="true" />
                  <span>{userLabel(user)}</span>
                  <small>{user.email}</small>
                </Link>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function AdminLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()

  const current = NAV.find((item) => location.pathname.startsWith(item.to))

  async function handleLogout() {
    await logout()
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link to="/admin/dashboard" className="admin-brand">
          <span className="admin-brand__mark" aria-hidden="true">
            <ShieldCheck size={20} />
          </span>
          <span>
            LeadPilot <strong>Platform</strong>
            <small>Super admin console</small>
          </span>
        </Link>

        <nav className="admin-nav" aria-label="Platform administration">
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `admin-nav__item${isActive ? ' is-active' : ''}`}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="admin-sidebar__footer">
          <Link to="/" className="admin-nav__item">
            <ArrowLeft size={17} aria-hidden="true" />
            <span>Back to workspace</span>
          </Link>
          <p className="admin-sidebar__env">Platform administration</p>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div>
            <p className="admin-topbar__eyebrow">Platform</p>
            <h1 className="admin-topbar__title">{current?.label || 'Administration'}</h1>
          </div>
          <div className="admin-topbar__actions">
            <AdminSearch />
            <div className="admin-account">
              <span className="admin-account__avatar" aria-hidden="true">
                {(user?.firstName?.[0] || user?.email?.[0] || 'A').toUpperCase()}
              </span>
              <span className="admin-account__meta">
                <strong>{userLabel(user)}</strong>
                <small>{user?.email}</small>
              </span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout} title="Sign out">
              <LogOut size={15} aria-hidden="true" />
            </Button>
          </div>
        </header>

        <main className="admin-content" key={location.pathname}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default AdminLayout
