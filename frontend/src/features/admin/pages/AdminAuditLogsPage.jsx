import { useEffect, useState } from 'react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Badge } from '../../../components/common/Badge'
import { DataTable } from '../../../components/common/DataTable'
import { Pagination } from '../../../components/common/Pagination'
import { Input } from '../../../components/common/Input'
import { Select } from '../../../components/common/Select'
import { SearchInput } from '../../../components/common/SearchInput'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { dateTime, number, titleCase, userLabel } from '../adminUtils'

const SCOPES = [
  { value: 'platform', label: 'Platform audit' },
  { value: 'organization', label: 'Organization audit' },
  { value: 'login', label: 'Login history' },
]

export function AdminAuditLogsPage() {
  const [scope, setScope] = useState('platform')
  const [search, setSearch] = useState('')
  const [organizationId, setOrganizationId] = useState('')
  const [success, setSuccess] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [scope, search, organizationId, success])

  const { data, loading, error } = useAdminResource(
    () => adminService.auditLogs({
      scope: scope === 'login' ? undefined : scope,
      type: scope === 'login' ? 'login' : undefined,
      organizationId: scope === 'organization' ? organizationId : undefined,
      action: scope === 'login' ? undefined : search || undefined,
      search: scope === 'login' ? search || undefined : undefined,
      success: scope === 'login' && success ? success : undefined,
      page,
      pageSize: 25,
    }),
    [scope, search, organizationId, success, page],
  )

  const logs = data?.logs ?? []
  const meta = data?.meta

  const columns = scope === 'login'
    ? [
        { key: 'email', header: 'Account', render: (row) => (
          <div className="admin-stack">
            <span>{row.email}</span>
            <small>{row.user ? userLabel(row.user) : 'Unknown user'}</small>
          </div>
        ) },
        { key: 'success', header: 'Result', render: (row) => <Badge tone={row.success ? 'success' : 'danger'} dot>{row.success ? 'Success' : 'Failed'}</Badge> },
        { key: 'reason', header: 'Reason', render: (row) => (row.reason ? titleCase(row.reason) : '—') },
        { key: 'ipAddress', header: 'IP', render: (row) => row.ipAddress || '—' },
        { key: 'createdAt', header: 'When', render: (row) => dateTime(row.createdAt) },
      ]
    : [
        { key: 'action', header: 'Action', render: (row) => (
          <div className="admin-stack">
            <strong>{titleCase(row.action)}</strong>
            <small>{row.resourceType}{row.resourceId ? ` · ${row.resourceId.slice(0, 8)}…` : ''}</small>
          </div>
        ) },
        { key: 'actor', header: 'Actor', render: (row) => (row.actor ? (
          <div className="admin-stack">
            <span>{userLabel(row.actor)}</span>
            <small>{row.actor.email}</small>
          </div>
        ) : <span className="admin-muted">System</span>) },
        ...(scope === 'platform' ? [{ key: 'organizationId', header: 'Organization', render: (row) => (row.organizationId ? `${row.organizationId.slice(0, 8)}…` : '—') }] : []),
        { key: 'ipAddress', header: 'IP', render: (row) => row.ipAddress || '—' },
        { key: 'createdAt', header: 'When', render: (row) => dateTime(row.createdAt) },
      ]

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Security"
        title="Audit logs"
        description="Platform administration actions, tenant activity and authentication history."
      />

      <div className="admin-toolbar admin-toolbar--wrap">
        <Select
          label="Log type"
          hideLabel
          value={scope}
          onChange={(event) => setScope(event.target.value)}
          options={SCOPES}
        />
        {scope === 'organization' ? (
          <Input
            label="Organization ID"
            value={organizationId}
            onChange={(event) => setOrganizationId(event.target.value)}
            placeholder="Organization UUID"
          />
        ) : null}
        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={scope === 'login' ? 'Search email' : 'Filter by action'}
          label="Search audit logs"
        />
        {scope === 'login' ? (
          <Select
            label="Result"
            hideLabel
            value={success}
            onChange={(event) => setSuccess(event.target.value)}
            options={[
              { value: '', label: 'All results' },
              { value: 'true', label: 'Successful' },
              { value: 'false', label: 'Failed' },
            ]}
          />
        ) : null}
      </div>

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
      {scope === 'organization' && !organizationId ? (
        <p className="admin-alert admin-alert--info">Enter an organization ID to view its tenant audit trail.</p>
      ) : null}

      <div className="admin-card admin-card--flush">
        <DataTable
          columns={columns}
          rows={logs}
          loading={loading}
          pagination={false}
          caption="Audit logs"
          emptyState={<div className="admin-empty">No audit entries match this view.</div>}
        />
        {meta && meta.pageCount > 1 ? (
          <div className="admin-card__footer">
            <span className="admin-muted">Page {meta.page} of {meta.pageCount} · {number(meta.total)} entries</span>
            <Pagination page={meta.page} pageCount={meta.pageCount} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default AdminAuditLogsPage
