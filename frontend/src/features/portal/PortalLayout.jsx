import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Building2, FileText, LayoutDashboard, LogOut, MessageSquare, Receipt, User } from 'lucide-react'
import { usePortalAuth } from './PortalAuthContext'
import './portal.css'

const nav = [
  { to: '/portal/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/portal/proposals', label: 'Proposals', icon: FileText },
  { to: '/portal/invoices', label: 'Invoices', icon: Receipt },
  { to: '/portal/projects', label: 'Projects', icon: Building2 },
  { to: '/portal/messages', label: 'Messages', icon: MessageSquare },
  { to: '/portal/profile', label: 'Profile', icon: User },
]

export function PortalLayout() {
  const { account, logout } = usePortalAuth()
  const navigate = useNavigate()
  return (
    <div className="portal-shell">
      <aside className="portal-sidebar">
        <div className="portal-brand"><div className="portal-brand__mark">LP</div><div><strong>LeadPilot</strong><span>Customer Portal</span></div></div>
        <nav className="portal-nav">{nav.map((item) => { const Icon = item.icon; return <NavLink key={item.to} to={item.to} className={({ isActive }) => `portal-nav__item ${isActive ? 'is-active' : ''}`}><Icon size={16} />{item.label}</NavLink> })}</nav>
        <div className="portal-sidebar__footer">
          <div className="portal-user"><strong>{account?.name || account?.email}</strong><span>{account?.company || account?.email}</span></div>
          <button type="button" className="portal-nav__item" onClick={async () => { await logout(); navigate('/portal/login') }}><LogOut size={16} />Sign out</button>
        </div>
      </aside>
      <main className="portal-main"><Outlet /></main>
    </div>
  )
}
export default PortalLayout
