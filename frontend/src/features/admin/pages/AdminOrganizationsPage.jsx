import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, Building2 } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Button } from '../../../components/common/Button'
import { Badge } from '../../../components/common/Badge'
import { DataTable } from '../../../components/common/DataTable'
import { Pagination } from '../../../components/common/Pagination'
import { Modal } from '../../../components/common/Modal'
import { Input } from '../../../components/common/Input'
import { Select } from '../../../components/common/Select'
import { SearchInput } from '../../../components/common/SearchInput'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { date, money, number, statusTone } from '../adminUtils'

function CreateOrganizationModal({ open, onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', ownerEmail: '', planCode: '', billingInterval: 'MONTHLY' })
  const [plans, setPlans] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setForm({ name: '', ownerEmail: '', planCode: '', billingInterval: 'MONTHLY' })
    setError('')
    adminService.plans()
      .then((res) => setPlans(res?.data?.plans ?? []))
      .catch(() => setPlans([]))
  }, [open])

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function submit() {
    if (!form.name.trim()) return setError('Organization name is required.')
    if (!form.ownerEmail.trim()) return setError('Owner email is required.')
    setBusy(true)
    setError('')
    try {
      const res = await adminService.createOrganization({
        name: form.name.trim(),
        ownerEmail: form.ownerEmail.trim(),
        planCode: form.planCode || undefined,
        billingInterval: form.billingInterval,
      })
      onCreated?.(res?.data?.organization)
      onClose?.()
    } catch (err) {
      setError(err?.message || 'Unable to create organization.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Create organization"
      description="The owner must already have a LeadPilot account."
      footer={(
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} loading={busy}>Create organization</Button>
        </>
      )}
    >
      <div className="admin-form">
        <Input label="Organization name" value={form.name} onChange={set('name')} required placeholder="Acme Inc." />
        <Input label="Owner email" type="email" value={form.ownerEmail} onChange={set('ownerEmail')} required placeholder="owner@acme.com" />
        <Select
          label="Plan (optional)"
          value={form.planCode}
          onChange={set('planCode')}
          placeholder="No subscription"
          options={[{ value: '', label: 'No subscription' }, ...plans.map((plan) => ({ value: plan.code, label: `${plan.name} · ${money(plan.monthlyPrice, plan.currency)}/mo` }))]}
        />
        <Select
          label="Billing interval"
          value={form.billingInterval}
          onChange={set('billingInterval')}
          options={[{ value: 'MONTHLY', label: 'Monthly' }, { value: 'ANNUAL', label: 'Annual' }]}
        />
        {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
      </div>
    </Modal>
  )
}

export function AdminOrganizationsPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') || '')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    setSearch(params.get('search') || '')
  }, [params])

  const { data, loading, error, reload } = useAdminResource(
    () => adminService.organizations({ search, status, page, pageSize: 20 }),
    [search, status, page],
  )

  const organizations = data?.organizations ?? []
  const meta = data?.meta

  useEffect(() => {
    setPage(1)
  }, [search, status])

  const columns = [
    {
      key: 'name',
      header: 'Organization',
      render: (row) => (
        <div className="admin-entity">
          <span className="admin-entity__mark" aria-hidden="true"><Building2 size={15} /></span>
          <div>
            <Link to={`/admin/organizations/${row.id}`} className="admin-link">{row.name}</Link>
            <small>{row.slug}</small>
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)} dot>{row.status}</Badge>,
    },
    {
      key: 'owner',
      header: 'Owner',
      render: (row) => (row.owner ? (
        <div className="admin-stack">
          <span>{row.owner.firstName} {row.owner.lastName}</span>
          <small>{row.owner.email}</small>
        </div>
      ) : <span className="admin-muted">—</span>),
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (row) => (row.plan ? (
        <div className="admin-stack">
          <span>{row.plan.name}</span>
          <small>{money(row.plan.monthlyPrice, row.plan.currency)}/mo{row.subscription?.test ? ' · test' : ''}</small>
        </div>
      ) : <span className="admin-muted">None</span>),
    },
    { key: 'members', header: 'Members', align: 'right', render: (row) => number(row.counts?.members) },
    { key: 'leads', header: 'Leads', align: 'right', render: (row) => number(row.counts?.leads) },
    { key: 'createdAt', header: 'Created', render: (row) => date(row.createdAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => <Link to={`/admin/organizations/${row.id}`} className="admin-link">View</Link>,
    },
  ]

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Tenants"
        title="Organizations"
        description="Every tenant on the platform, with plan, owner and usage summary."
        actions={<Button leadingIcon={Plus} onClick={() => setCreating(true)}>New organization</Button>}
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
          placeholder="Search name or slug"
          label="Search organizations"
        />
        <Select
          label="Status"
          hideLabel
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          options={[
            { value: '', label: 'All statuses' },
            { value: 'ACTIVE', label: 'Active' },
            { value: 'SUSPENDED', label: 'Suspended' },
          ]}
        />
      </div>

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      <div className="admin-card admin-card--flush">
        <DataTable
          columns={columns}
          rows={organizations}
          loading={loading}
          pagination={false}
          caption="Organizations"
          emptyState={<div className="admin-empty">No organizations match this view.</div>}
        />
        {meta && meta.pageCount > 1 ? (
          <div className="admin-card__footer">
            <span className="admin-muted">
              Page {meta.page} of {meta.pageCount} · {number(meta.total)} organizations
            </span>
            <Pagination page={meta.page} pageCount={meta.pageCount} onPageChange={setPage} />
          </div>
        ) : null}
      </div>

      <CreateOrganizationModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={reload}
      />
    </div>
  )
}

export default AdminOrganizationsPage
