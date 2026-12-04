import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck, Users } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Badge } from '../../../components/common/Badge'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { EmptyState } from '../../../components/common/EmptyState'
import { useOrganization } from '../../../context/OrganizationContext'
import { adminService } from '../services/adminService'
import { roleLabel, titleCase } from '../adminUtils'

export function SettingsPermissionsPage() {
  const { activeOrg } = useOrganization()
  const orgId = activeOrg?.organization?.id
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!orgId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    adminService.permissions(orgId)
      .then((res) => active && setData(res?.data))
      .catch((err) => active && setError(err?.message || 'Unable to load permissions.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [orgId])

  if (!orgId) {
    return (
      <div className="page">
        <PageHeader title="Permissions" description="Select an organization first." />
        <EmptyState
          icon={Users}
          title="No active organization"
          description="Create or join an organization to inspect roles."
          action={<Link to="/organizations" className="btn btn--primary btn--md"><span className="btn__label">View organizations</span></Link>}
        />
      </div>
    )
  }

  const roles = data?.roles ?? []
  const currentRole = data?.currentRole
  const allPermissions = [...new Set(roles.flatMap((role) => role.permissions || []))].sort()

  return (
    <div className="page">
      <PageHeader
        eyebrow="Settings"
        title="Roles & permissions"
        description="Permissions are enforced by the API. This is a read-only view of the effective grants."
        meta={currentRole ? <Badge tone="brand"><ShieldCheck size={11} /> Your role: {roleLabel(currentRole)}</Badge> : null}
      />

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      {loading ? <div className="admin-card"><LoadingSkeleton height={200} /></div> : (
        <div className="admin-card admin-card--flush">
          <div className="admin-permission-scroll">
            <table className="admin-permission-table">
              <thead>
                <tr>
                  <th scope="col">Permission</th>
                  {roles.map((role) => (
                    <th key={role.key} scope="col" className={role.key === currentRole ? 'is-current' : ''}>
                      {role.label || roleLabel(role.key)}
                      <small>{titleCase(role.key)}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {allPermissions.map((permission) => (
                  <tr key={permission}>
                    <th scope="row">{permission}</th>
                    {roles.map((role) => (
                      <td key={`${role.key}-${permission}`} className={role.key === currentRole ? 'is-current' : ''}>
                        {(role.permissions || []).includes(permission)
                          ? <span className="admin-permission-yes" aria-label="Allowed">✓</span>
                          : <span className="admin-permission-no" aria-label="Not allowed">—</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export default SettingsPermissionsPage
