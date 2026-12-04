import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { orgService } from '../../services/orgService'

export function MembersPage() {
  const { organizationId } = useParams()
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await orgService.listMembers(organizationId)
      setMembers(res?.data ?? [])
    } catch (e) {
      setError(e?.message || 'Unable to load members.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [organizationId])

  async function handleRemove(membershipId) {
    if (!window.confirm('Remove this member?')) return
    try {
      await orgService.removeMember(organizationId, membershipId)
      await load()
    } catch (e) {
      setError(e?.message || 'Unable to remove member.')
    }
  }

  async function handleChangeRole(membershipId, role) {
    try {
      await orgService.changeRole(organizationId, membershipId, role)
      await load()
    } catch (e) {
      setError(e?.message || 'Unable to change role.')
    }
  }

  const columns = [
    {
      key: 'name',
      header: 'Member',
      render: (row) => (
        <span>
          {row.user.firstName} {row.user.lastName}
          <br />
          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{row.user.email}</span>
        </span>
      ),
    },
    { key: 'role', header: 'Role', render: (row) => <Badge tone="brand">{row.role}</Badge> },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <div style={{ display: 'flex', gap: 6 }}>
          <select
            value={row.role}
            onChange={(e) => handleChangeRole(row.id, e.target.value)}
            style={{ fontSize: 12 }}
          >
            <option value="VIEWER">VIEWER</option>
            <option value="MEMBER">MEMBER</option>
            <option value="MANAGER">MANAGER</option>
            <option value="ADMIN">ADMIN</option>
          </select>
          <Button variant="danger" size="sm" onClick={() => handleRemove(row.id)}>
            Remove
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="page">
      <PageHeader eyebrow="Team" title="Members" description="Manage who belongs to this organization." />
      {error && <p className="auth-form__error" role="alert">{error}</p>}
      {loading ? (
        <LoadingSkeleton height={200} />
      ) : members.length === 0 ? (
        <EmptyState title="No members" description="Invite people to collaborate." />
      ) : (
        <DataTable columns={columns} rows={members} getRowId={(r) => r.id} caption="Members" />
      )}
    </div>
  )
}
