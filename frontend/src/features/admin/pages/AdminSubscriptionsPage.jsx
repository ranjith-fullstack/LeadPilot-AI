import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CreditCard } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Badge } from '../../../components/common/Badge'
import { DataTable } from '../../../components/common/DataTable'
import { Pagination } from '../../../components/common/Pagination'
import { Select } from '../../../components/common/Select'
import { SearchInput } from '../../../components/common/SearchInput'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { date, money, number, statusTone } from '../adminUtils'

export function AdminSubscriptionsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [search, status])

  const { data, loading, error } = useAdminResource(
    () => adminService.subscriptions({ search, status, page, pageSize: 20 }),
    [search, status, page],
  )

  const subscriptions = data?.subscriptions ?? []
  const meta = data?.meta

  const columns = [
    {
      key: 'organization',
      header: 'Organization',
      render: (row) => (
        <div className="admin-entity">
          <span className="admin-entity__mark" aria-hidden="true"><CreditCard size={15} /></span>
          <div>
            <Link to={`/admin/organizations/${row.organization?.id}`} className="admin-link">
              {row.organization?.name || 'Unknown'}
            </Link>
            <small>{row.organization?.slug}</small>
          </div>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (row) => (
        <div className="admin-stack">
          <span>{row.plan?.name || '—'}</span>
          <small>{money(row.plan?.monthlyPrice, row.plan?.currency)}/mo</small>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="admin-stack">
          <Badge tone={statusTone(row.status)} dot>{row.status}</Badge>
          {row.test ? <small>Test subscription</small> : null}
        </div>
      ),
    },
    { key: 'billingInterval', header: 'Interval', render: (row) => (row.billingInterval === 'ANNUAL' ? 'Annual' : 'Monthly') },
    { key: 'currentPeriodEnd', header: 'Renews / ends', render: (row) => date(row.currentPeriodEnd) },
    { key: 'trialEndsAt', header: 'Trial ends', render: (row) => (row.trialEndsAt ? date(row.trialEndsAt) : '—') },
    { key: 'provider', header: 'Provider', render: (row) => <span className="admin-muted">{row.provider}</span> },
  ]

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Commercial"
        title="Subscriptions"
        description="All tenant subscriptions, including internal test accounts (excluded from MRR)."
      />

      <div className="admin-toolbar">
        <SearchInput
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search organization"
          label="Search subscriptions"
        />
        <Select
          label="Status"
          hideLabel
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'TRIAL', label: 'Trial' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'PAST_DUE', label: 'Past due' },
            { value: 'SUSPENDED', label: 'Suspended' },
            { value: 'CANCELLED', label: 'Cancelled' },
            { value: 'EXPIRED', label: 'Expired' },
          ]}
        />
      </div>

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      <div className="admin-card admin-card--flush">
        <DataTable
          columns={columns}
          rows={subscriptions}
          loading={loading}
          pagination={false}
          caption="Subscriptions"
          emptyState={<div className="admin-empty">No subscriptions match this view.</div>}
        />
        {meta && meta.pageCount > 1 ? (
          <div className="admin-card__footer">
            <span className="admin-muted">Page {meta.page} of {meta.pageCount} · {number(meta.total)} subscriptions</span>
            <Pagination page={meta.page} pageCount={meta.pageCount} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  )
}

export default AdminSubscriptionsPage
