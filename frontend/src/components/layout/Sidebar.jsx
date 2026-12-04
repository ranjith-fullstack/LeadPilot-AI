import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NavLink, Link } from 'react-router-dom'
import { PanelLeftClose } from 'lucide-react'
import { navigationSections, adminNavigationSection } from '../../config/navigation'
import { useAuth } from '../../context/AuthContext'
import { cx } from '../../utils/cx'
import { LogoMark } from '../common/Logo'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'

function NavItem({ item, collapsed, onNavigate }) {
  const itemRef = useRef(null)
  const [tooltip, setTooltip] = useState(null)
  const Icon = item.icon

  const showTooltip = () => {
    if (!collapsed || !itemRef.current) return
    const rect = itemRef.current.getBoundingClientRect()
    setTooltip({ top: rect.top + rect.height / 2, left: rect.right + 12 })
  }

  const hideTooltip = () => setTooltip(null)

  return (
    <li>
      <span
        ref={itemRef}
        className="nav-item-wrap"
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={hideTooltip}
      >
        <NavLink
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx('nav-item', isActive && 'is-active')
          }
          aria-label={collapsed ? item.label : undefined}
        >
          <span className="nav-item__icon" aria-hidden="true">
            <Icon size={18} strokeWidth={1.9} />
          </span>
          <span className="nav-item__label">{item.label}</span>
          {item.tag ? <span className="nav-item__tag">{item.tag}</span> : null}
        </NavLink>
      </span>
      {tooltip && typeof document !== 'undefined'
        ? createPortal(
            <span
              className="nav-tooltip"
              style={{ top: tooltip.top, left: tooltip.left }}
              aria-hidden="true"
            >
              {item.label}
            </span>,
            document.body,
          )
        : null}
    </li>
  )
}

/**
 * Navigation list shared by the desktop sidebar and mobile drawer.
 */
export function SidebarNavigation({ collapsed = false, onNavigate }) {
  const { user } = useAuth()
  const sections = user?.isSuperAdmin
    ? [...navigationSections, adminNavigationSection]
    : navigationSections
  return (
    <nav
      className={cx('sidebar__nav', collapsed && 'is-collapsed')}
      aria-label="Main navigation"
    >
      {sections.map((section) => {
        const labelId = `nav-section-${section.id}`
        return (
          <div className="nav-section" key={section.id}>
            <p className="nav-section__label" id={labelId}>
              {section.label}
            </p>
            <ul className="nav-section__list" aria-labelledby={labelId}>
              {section.items.map((item) => (
                <NavItem
                  item={item}
                  collapsed={collapsed}
                  onNavigate={onNavigate}
                  key={item.to}
                />
              ))}
            </ul>
          </div>
        )
      })}
    </nav>
  )
}

function SidebarBrand({ collapsed, onToggleCollapse }) {
  return (
    <div className="sidebar__brand">
      <Link
        to="/"
        className="brand"
        aria-label="LeadPilot AI — go to overview"
      >
        <LogoMark size={32} className="brand__mark" />
        <span className="brand__text">
          LeadPilot <span className="brand__accent">AI</span>
        </span>
      </Link>
      {!collapsed ? (
        <button
          type="button"
          className="icon-btn icon-btn--ghost icon-btn--sm sidebar__collapse"
          onClick={onToggleCollapse}
          aria-label="Collapse navigation"
          title="Collapse navigation"
        >
          <PanelLeftClose size={17} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

export function Sidebar({ collapsed, onToggleCollapse }) {
  return (
    <aside className="sidebar" aria-label="Primary sidebar">
      <SidebarBrand collapsed={collapsed} onToggleCollapse={onToggleCollapse} />

      <div className="sidebar__workspace">
        <WorkspaceSwitcher collapsed={collapsed} />
      </div>

      <SidebarNavigation collapsed={collapsed} />

      <div className="sidebar__footer">
        <span className="sidebar__footer-mark" aria-hidden="true" />
        <div className="sidebar__footer-text">
          <span>Module 01 · UI foundation</span>
          <span className="sidebar__footer-version">v0.1.0 preview</span>
        </div>
      </div>
    </aside>
  )
}

export default Sidebar
