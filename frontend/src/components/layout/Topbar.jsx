import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  Info,
  Keyboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react'
import { navigationItems } from '../../config/navigation'
import { Breadcrumbs } from '../common/Breadcrumbs'
import { Button } from '../common/Button'
import {
  Dropdown,
  DropdownItem,
  DropdownSeparator,
} from '../common/Dropdown'
import { IconButton } from '../common/IconButton'
import { LogoMark } from '../common/Logo'
import { Modal } from '../common/Modal'
import { GlobalSearch } from './GlobalSearch'
import { NotificationMenu } from './NotificationMenu'
import { ThemeMenu } from './ThemeMenu'
import { UserMenu } from './UserMenu'
import { OrganizationSwitcher } from './OrganizationSwitcher'

function ShortcutList() {
  const shortcuts = [
    { keys: ['Ctrl', 'K'], label: 'Focus global search' },
    { keys: ['Esc'], label: 'Close a dialog, menu or drawer' },
    { keys: ['Tab'], label: 'Move to the next control' },
    { keys: ['Shift', 'Tab'], label: 'Move to the previous control' },
    { keys: ['↑', '↓'], label: 'Move through menu items' },
    { keys: ['Enter'], label: 'Activate the focused control' },
  ]

  return (
    <dl className="shortcut-list">
      {shortcuts.map((shortcut) => (
        <div className="shortcut-list__row" key={shortcut.label}>
          <dt>{shortcut.label}</dt>
          <dd>
            {shortcut.keys.map((key) => (
              <kbd className="kbd" key={key}>
                {key}
              </kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function Topbar({
  collapsed,
  onToggleCollapse,
  onOpenMobile,
}) {
  const location = useLocation()
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false)

  const currentItem = navigationItems.find(
    (item) => item.to === location.pathname,
  )
  const breadcrumbItems = currentItem
    ? [
        { label: currentItem.section.label },
        { label: currentItem.label },
      ]
    : [{ label: 'Page not found' }]

  return (
    <header className="topbar">
      <div className="topbar__bar">
        <div className="topbar__left">
          <IconButton
            className="topbar__mobile-menu"
            label="Open navigation"
            onClick={onOpenMobile}
          >
            <Menu size={19} aria-hidden="true" />
          </IconButton>

          <IconButton
            className="topbar__collapse"
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={onToggleCollapse}
            tooltip={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <PanelLeftOpen size={18} aria-hidden="true" />
            ) : (
              <PanelLeftClose size={18} aria-hidden="true" />
            )}
          </IconButton>

          <Breadcrumbs items={breadcrumbItems} className="topbar__breadcrumbs" />
        </div>

        <div className="topbar__right">
          <OrganizationSwitcher />
          <GlobalSearch className="topbar__search" />

          <IconButton
            className="topbar__search-toggle"
            label={mobileSearchOpen ? 'Close search' : 'Open search'}
            onClick={() => setMobileSearchOpen((value) => !value)}
            aria-expanded={mobileSearchOpen}
          >
            {mobileSearchOpen ? (
              <X size={18} aria-hidden="true" />
            ) : (
              <Search size={18} aria-hidden="true" />
            )}
          </IconButton>

          <NotificationMenu />
          <ThemeMenu />

          <Dropdown
            className="topbar__help"
            menuLabel="Help menu"
            trigger={
              <button
                type="button"
                className="icon-btn icon-btn--ghost"
                aria-label="Help"
                title="Help"
              >
                <span className="help-trigger__glyph" aria-hidden="true">
                  ?
                </span>
              </button>
            }
          >
            <DropdownItem
              icon={Keyboard}
              description="Keys that work in this build"
              onSelect={() => setShortcutsOpen(true)}
            >
              Keyboard shortcuts
            </DropdownItem>
            <DropdownItem
              icon={Info}
              description="Module 01 status and scope"
              onSelect={() => setAboutOpen(true)}
            >
              About this build
            </DropdownItem>
            <DropdownSeparator />
            <p className="help-menu__note">
              LeadPilot AI · UI foundation preview
            </p>
          </Dropdown>

          <span className="topbar__divider" aria-hidden="true" />
          <UserMenu onAbout={() => setAboutOpen(true)} />
        </div>
      </div>

      {mobileSearchOpen ? (
        <div className="topbar__mobile-panel">
          <GlobalSearch
            autoFocus
            onDismiss={() => setMobileSearchOpen(false)}
          />
          <IconButton
            label="Close search"
            onClick={() => setMobileSearchOpen(false)}
          >
            <X size={18} aria-hidden="true" />
          </IconButton>
        </div>
      ) : null}

      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard shortcuts"
        description="Navigation and controls are fully keyboard-operable."
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setShortcutsOpen(false)}>
            Close
          </Button>
        }
      >
        <ShortcutList />
      </Modal>

      <Modal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        title="About LeadPilot AI"
        description="A preview of the product interface, built as a standalone design system."
        footer={
          <Button variant="secondary" onClick={() => setAboutOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="about-modal">
          <div className="about-modal__brand">
            <LogoMark size={40} title="LeadPilot AI" />
            <div>
              <p className="about-modal__name">LeadPilot AI</p>
              <p className="type-caption">Module 01 · UI foundation · v0.1.0</p>
            </div>
          </div>
          <p className="type-small">
            This build delivers the design tokens, component library, responsive
            application shell and navigable page set for LeadPilot AI.
          </p>
          <ul className="about-modal__list">
            <li>Semantic light and dark themes with saved preference</li>
            <li>Accessible, reusable interface components</li>
            <li>Persistent, collapsible navigation and mobile drawer</li>
            <li>Dashboard preview populated with clearly labelled demo data</li>
          </ul>
          <p className="about-modal__note">
            No authentication, live CRM data or AI endpoints are connected in
            this module. Those capabilities arrive in later modules.
          </p>
        </div>
      </Modal>
    </header>
  )
}

export default Topbar
