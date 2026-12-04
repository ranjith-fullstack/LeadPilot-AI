import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { usePersistentBoolean } from '../../hooks/usePersistentBoolean'
import { MobileNavigation } from './MobileNavigation'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

const SIDEBAR_KEY = 'leadpilot:sidebar-collapsed'

/**
 * Responsive application shell: persistent sidebar on desktop, drawer on
 * tablet/mobile. The collapsed preference is remembered per device.
 */
export function AppLayout() {
  const location = useLocation()
  const [collapsed, , toggleCollapsed] = usePersistentBoolean(SIDEBAR_KEY, false)
  const [mobileOpen, setMobileOpen] = useState(false)

  const closeMobile = useCallback(() => setMobileOpen(false), [])
  const openMobile = useCallback(() => setMobileOpen(true), [])

  // Always close the drawer after a route change.
  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  return (
    <div className="app-shell" data-collapsed={collapsed}>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapsed}
      />

      <MobileNavigation open={mobileOpen} onClose={closeMobile} />

      <div className="app-main">
        <Topbar
          collapsed={collapsed}
          onToggleCollapse={toggleCollapsed}
          onOpenMobile={openMobile}
        />

        <main
          id="main-content"
          className="app-content"
          tabIndex={-1}
          key={location.pathname}
        >
          <Outlet />
        </main>

        <footer className="app-footer">
          <span>LeadPilot AI · Module 01 UI foundation</span>
          <span className="app-footer__note">
            Demo workspace · not connected to production data
          </span>
        </footer>
      </div>
    </div>
  )
}

export default AppLayout
