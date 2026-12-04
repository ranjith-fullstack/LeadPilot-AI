import { Building2, ChevronDown, Plus } from 'lucide-react'
import {
  Dropdown,
  DropdownItem,
  DropdownLabel,
  DropdownSeparator,
} from '../common/Dropdown'

/**
 * Workspace identity for the demo. Switching and creation are intentionally
 * disabled until account services exist.
 */
export function WorkspaceSwitcher({ collapsed = false }) {
  return (
    <Dropdown
      className="workspace-switcher"
      menuLabel="Workspace menu"
      trigger={
        <button
          type="button"
          className="workspace-switch"
          aria-label="Switch workspace — LeadPilot Labs demo workspace"
        >
          <span className="workspace-switch__tile" aria-hidden="true">
            LP
          </span>
          <span className="workspace-switch__meta">
            <span className="workspace-switch__name">LeadPilot Labs</span>
            <span className="workspace-switch__plan">Demo workspace</span>
          </span>
          <ChevronDown
            className="workspace-switch__chevron"
            size={15}
            aria-hidden="true"
          />
        </button>
      }
    >
      <div className="workspace-menu__heading">
        <span className="workspace-switch__tile" aria-hidden="true">
          LP
        </span>
        <div>
          <p className="workspace-menu__name">LeadPilot Labs</p>
          <p className="workspace-menu__plan">Demo workspace · Module 01</p>
        </div>
      </div>
      <DropdownSeparator />
      <DropdownLabel>Workspaces</DropdownLabel>
      <DropdownItem icon={Building2} selected closeOnSelect={false}>
        LeadPilot Labs
      </DropdownItem>
      <DropdownItem
        icon={Plus}
        disabled
        description="Available after account setup"
      >
        Create workspace
      </DropdownItem>
      <p className="workspace-menu__note">
        Workspace switching connects to your account in a later module.
      </p>
    </Dropdown>
  )
}

export default WorkspaceSwitcher
