import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { orgService } from '../../services/orgService'

export function OrganizationsPage() {
  const { organizations, refresh, switchOrg } = useOrganization()
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    refresh().finally(() => setLoading(false))
  }, [refresh])

  return (
    <div className="page">
      <PageHeader
        eyebrow="Workspace"
        title="Organizations"
        description="Manage the workspaces you belong to. Switch the active organization from the top bar."
        actions={
          <Button variant="primary" onClick={() => (window.location.href = '/organizations/create')}>
            Create organization
          </Button>
        }
      />
      {loading ? (
        <LoadingSkeleton height={120} />
      ) : organizations.length === 0 ? (
        <EmptyState
          title="No organizations yet"
          description="Create your first workspace to start collaborating."
          action={
            <Link to="/organizations/create">
              <Button variant="primary">Create organization</Button>
            </Link>
          }
        />
      ) : (
        <div className="org-list">
          {organizations.map((m) => {
            const org = m.organization || m
            return (
              <div key={org.id} className="card org-list__item">
                <div className="org-list__main">
                  <h3 className="org-list__name">{org.name}</h3>
                  <p className="org-list__meta">
                    {org.industry || 'No industry'} · {m.role}
                  </p>
                </div>
                <div className="org-list__actions">
                  <Button variant="secondary" size="sm" onClick={() => switchOrg(org.id)}>
                    Switch
                  </Button>
                  <Link to={`/organizations/${org.id}/settings`}>
                    <Button variant="ghost" size="sm">Settings</Button>
                  </Link>
                  <Link to={`/organizations/${org.id}/members`}>
                    <Button variant="ghost" size="sm">Members</Button>
                  </Link>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
