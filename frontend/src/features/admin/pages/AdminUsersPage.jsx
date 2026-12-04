import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ShieldCheck, UserCog } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Badge } from '../../../components/common/Badge'
import { DataTable } from '../../../components/common/DataTable'
import { Pagination } from '../../../components/common/Pagination'
import { Select } from '../../../components/common/Select'
import { SearchInput } from '../../../components/common/SearchInput'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { dateTime, number, roleLabel, statusTone, titleCase, userLabel } from '../adminUtils'

export function AdminUsersPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') || '')
  const [status, setStatus] = useState('')
  const [role, setRole] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setSearch(params.get('search') || '')
  }, [params])

  useEffect(() => {
    setPage(1)
  }, [search, status, role])

  const { data, loading, error } = useAdminResource(
    () => adminService.users({ search, status, role, page, pageSize: 20 }),
    [search, status, role, page],
  )

  const users = data?.users ?? []
  const meta = data?.meta

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (row) => (
        <div className="admin-entity">
          <span className="admin-entity__mark" aria-hidden="true"><UserCog size={15} /></span>
          <div>
            <span className="admin-entity__name">
              {userLabel(row)}
              {row.isSuperAdmin ? <Badge tone="brand"><ShieldCheck size={11} /> Super admin</Badge> : null}
            </span>
            <small>{row.email}</small>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="admin-stack">
          <Badge tone={statusTone(row.status)} dot>{titleCase(row.status)}</Badge>
          {row.mfaEnabled ? <small>MFA enabled</small> : null}
        </div>
      ),
    },
    {
      key: 'organizations',
      header: 'Organizations',
      render: (row) => (row.memberships?.length ? (
        <div className="admin-chip-list">
          {row.memberships.map((membership) => (
            <span key={membership.id} className="admin-chip">
              {membership.organization?.name || 'Organization'}
              <small>{roleLabel(membership.role)}</small>
            </span>
          ))}
        </div>
      ) : <span className="admin-muted">No memberships</span>),
    },
    { key: 'lastLoginAt', header: 'Last login', render: (row) => (row.lastLoginAt ? dateTime(row.lastLoginAt) : '—') },
    { key: 'createdAt', header: 'Joined', render: (row) => dateTime(row.createdAt) },
  ]

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Accounts"
        title="Users"
        description="Every platform account and the organizations it belongs to."
      />

      <div className="admin-toolbar">
        <SearchInput
          value={search}
          onChange={(event) => {
            const value = event.target.value
            setSearch(value)
            const next = new URLSearchParams(params)
            if (value) next.set('search', value)
            else next.delete('search')
            setParams(next, { replace: true })
          }}
          placeholder="Search name or email"
          label="Search users"
        />
        <Select
          label="Status"
          hideLabel
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'PENDING', label: 'Pending' },
            { value: 'SUSPENDED', label: 'Suspended' },
          ]}
        />
        <Select
          label="Role"
          hideLabel
          value={role}
          onChange={(event) => setRole(event.target.value)}
          options={[
            { value: '', label: 'All roles' },
            { value: 'OWNER', label: 'Organization Owner' },
            { value: 'ADMIN', label: 'Organization Admin' },
            { value: 'MANAGER', label: 'Sales Manager' },
            { value: 'MARKETING_MANAGER', label: 'Marketing Manager' },
            { value: 'MEMBER', label: 'Sales Representative' },
            { value: 'VIEWER', label: 'Read Only' },
          ]}
        />
      </div>

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      <div className="admin-card admin-card--flush">
        <DataTable
          columns={columns}
          rows={users}
          loading={loading}
          pagination={false}
          caption="Platform users"
          emptyState={<div className="admin-empty">No users match this view.</div>}
        />
        {meta && meta.pageCount > 1 ? (
          <div className="admin-card__footer">
            <span className="admin-muted">Page {meta.page} of {meta.pageCount} · {number(meta.total)} users</span>
            <Pagination page={meta.page} pageCount={meta.pageCount} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default AdminUsersPage
