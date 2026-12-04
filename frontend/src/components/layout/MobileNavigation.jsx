import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { LogoMark } from '../common/Logo'
import { SidebarNavigation } from './Sidebar'
import { trapTabKey } from '../../utils/focus'

/**
 * Mobile/tablet navigation drawer. Closes on route selection, overlay click,
 * Escape, and returns focus to the trigger on exit.
 */
export function MobileNavigation({ open, onClose }) {
  const panelRef = useRef(null)
  const previousFocusRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    previousFocusRef.current = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const closeButton = panelRef.current?.querySelector('[data-drawer-close]')
    closeButton?.focus()

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose?.()
      }
      if (event.key === 'Tab') {
        trapTabKey(event, panelRef.current)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      const previous = previousFocusRef.current
      previous?.focus?.()
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="drawer-layer">
      <div className="drawer-overlay" onClick={onClose} aria-hidden="true" />
      <aside
        ref={panelRef}
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Main navigation"
      >
        <div className="drawer__brand">
          <Link
            to="/"
            className="brand"
            onClick={onClose}
            aria-label="LeadPilot AI — go to overview"
          >
            <LogoMark size={30} className="brand__mark" />
            <span className="brand__text">
              LeadPilot <span className="brand__accent">AI</span>
            </span>
          </Link>
          <button
            type="button"
            className="icon-btn icon-btn--ghost"
            onClick={onClose}
            aria-label="Close navigation"
            data-drawer-close
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="drawer__workspace">
          <span className="workspace-pill">
            <span className="workspace-switch__tile" aria-hidden="true">
              LP
            </span>
            <span>
              <span className="workspace-pill__name">LeadPilot Labs</span>
              <span className="workspace-pill__plan">Demo workspace</span>
            </span>
          </span>
        </div>
        <SidebarNavigation onNavigate={onClose} />
        <div className="sidebar__footer drawer__footer">
          <span className="sidebar__footer-mark" aria-hidden="true" />
          <div className="sidebar__footer-text">
            <span>Module 01 · UI foundation</span>
            <span className="sidebar__footer-version">v0.1.0 preview</span>
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  )
}

export default MobileNavigation
