import { Building2, ChevronDown } from 'lucide-react'
import { Dropdown, DropdownItem, DropdownSeparator } from '../common/Dropdown'
import { useOrganization } from '../../context/OrganizationContext'

export function OrganizationSwitcher() {
  const { organizations, activeOrg, activeOrgId, switchOrg } = useOrganization()
  if (organizations.length === 0) return null

  const name = activeOrg?.organization?.name || activeOrg?.name || 'Workspace'

  return (
    <Dropdown
      menuLabel="Organization switcher"
      trigger={
        <button type="button" className="org-switcher" aria-label="Switch organization">
          <Building2 size={15} aria-hidden="true" />
          <span className="org-switcher__name">{name}</span>
          <ChevronDown size={14} aria-hidden="true" />
        </button>
      }
    >
      {organizations.map((m) => {
        const org = m.organization || m
        return (
          <DropdownItem
            key={org.id}
            onSelect={() => switchOrg(org.id)}
            className={org.id === activeOrgId ? 'is-selected' : ''}
          >
            {org.name}
          </DropdownItem>
        )
      })}
      <DropdownSeparator />
      <DropdownItem onSelect={() => (window.location.href = '/organizations/create')}>
        Create organization
      </DropdownItem>
    </Dropdown>
  )
}
