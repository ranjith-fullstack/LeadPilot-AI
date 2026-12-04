import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft, Building2, CreditCard, Pencil, Play, Pause, Users, Gauge, ScrollText,
} from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Button } from '../../../components/common/Button'
import { Badge } from '../../../components/common/Badge'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { ConfirmDialog } from '../../../components/common/ConfirmDialog'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { DataTable } from '../../../components/common/DataTable'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import {
  date, dateTime, money, number, roleLabel, statusTone, titleCase, userLabel,
} from '../adminUtils'

const METRIC_LABELS = {
  leads: 'Leads created',
  ai_generations: 'AI requests',
  campaigns: 'Email campaigns',
  email_deliveries: 'Email deliveries',
  workflow_executions: 'Workflow executions',
  active_users: 'Active users',
  api_requests: 'API requests',
  storage_mb: 'Storage (MB)',
}

function EditOrganizationModal({ open, org, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open || !org) return
    setForm({
      name: org.name || '',
      website: org.website || '',
      industry: org.industry || '',
      country: org.country || '',
      timezone: org.timezone || 'UTC',
    })
    setError('')
  }, [open, org])

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function save() {
    setBusy(true)
    setError('')
    try {
      await adminService.updateOrganization(org.id, form)
      await onSaved?.()
      onClose?.()
    } catch (err) {
      setError(err?.message || 'Unable to update organization.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Edit organization"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} loading={busy}>Save changes</Button></>}
    >
      <div className="admin-form">
        <Input label="Name" value={form.name} onChange={set('name')} required />
        <Input label="Website" value={form.website} onChange={set('website')} placeholder="https://example.com" />
        <Input label="Industry" value={form.industry} onChange={set('industry')} />
        <Input label="Country" value={form.country} onChange={set('country')} />
        <Input label="Timezone" value={form.timezone} onChange={set('timezone')} placeholder="UTC" />
        {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
      </div>
    </Modal>
  )
}

function SuspendModal({ open, org, onClose, onDone }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setReason('')
      setError('')
    }
  }, [open])

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await adminService.suspendOrganization(org.id, reason || undefined)
      await onDone?.()
      onClose?.()
    } catch (err) {
      setError(err?.message || 'Unable to suspend organization.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Suspend organization"
      description="All tenant members lose access immediately. The subscription is paused and can be restored on reactivation."
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button variant="danger" onClick={confirm} loading={busy}>Suspend organization</Button></>}
    >
      <div className="admin-form">
        <Input label="Reason (optional)" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Billing review, policy violation…" />
        {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
      </div>
    </Modal>
  )
}

export function AdminOrganizationDetailPage() {
  const { id } = useParams()
  const [tab, setTab] = useState('overview')
  const [editing, setEditing] = useState(false)
  const [suspending, setSuspending] = useState(false)
  const [reactivating, setReactivating] = useState(false)
  const [actionError, setActionError] = useState('')

  const { data, loading, error, reload } = useAdminResource(
    () => adminService.organization(id),
    [id],
  )

  const org = data?.organization
  const members = data?.members ?? []
  const invoices = data?.invoices ?? []
  const payments = data?.payments ?? []
  const events = data?.events ?? []
  const metrics = data?.usage?.metrics ?? []

  const memberColumns = useMemo(() => [
    {
      key: 'user',
      header: 'Member',
      render: (row) => (
        <div className="admin-stack">
          <span>{userLabel(row.user)}</span>
          <small>{row.user?.email}</small>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => <Badge tone="brand">{roleLabel(row.role)}</Badge>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)} dot>{titleCase(row.status)}</Badge>,
    },
    { key: 'joinedAt', header: 'Joined', render: (row) => date(row.joinedAt) },
    {
      key: 'lastLogin',
      header: 'Last login',
      render: (row) => (row.user?.lastLoginAt ? dateTime(row.user.lastLoginAt) : '—'),
    },
  ], [])

  async function reactivate() {
    setReactivating(true)
    setActionError('')
    try {
      await adminService.reactivateOrganization(id)
      await reload()
    } catch (err) {
      setActionError(err?.message || 'Unable to reactivate organization.')
    } finally {
      setReactivating(false)
    }
  }

  if (loading && !data) {
    return <div className="admin-card"><LoadingSkeleton height={260} /></div>
  }

  if (error || !org) {
    return (
      <div className="admin-page">
        <PageHeader title="Organization" />
        <p className="admin-alert admin-alert--danger" role="alert">{error || 'Organization not found.'}</p>
        <Link to="/admin/organizations" className="admin-link">← Back to organizations</Link>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <div className="admin-breadcrumb">
        <Link to="/admin/organizations"><ArrowLeft size={14} aria-hidden="true" /> Organizations</Link>
      </div>

      <PageHeader
        eyebrow={`Tenant · ${org.slug}`}
        title={org.name}
        description={`Created ${date(org.createdAt)} · ${org.members ? number(org.counts?.members) : ''} members`}
        meta={<Badge tone={statusTone(org.status)} dot>{org.status}</Badge>}
        actions={(
          <div className="admin-actions">
            <Button variant="ghost" leadingIcon={Pencil} onClick={() => setEditing(true)}>Edit</Button>
            {org.status === 'SUSPENDED' ? (
              <Button variant="primary" leadingIcon={Play} onClick={reactivate} loading={reactivating}>Reactivate</Button>
            ) : (
              <Button variant="danger" leadingIcon={Pause} onClick={() => setSuspending(true)}>Suspend</Button>
            )}
          </div>
        )}
      />

      {actionError ? <p className="admin-alert admin-alert--danger" role="alert">{actionError}</p> : null}
      {org.status === 'SUSPENDED' ? (
        <p className="admin-alert admin-alert--warning">
          This tenant is suspended{org.suspendedReason ? `: ${org.suspendedReason}` : '.'} Members cannot sign in to the workspace.
        </p>
      ) : null}

      <div className="admin-tabs" role="tablist" aria-label="Organization sections">
        {[
          { key: 'overview', label: 'Overview', icon: Building2 },
          { key: 'members', label: `Members (${members.length})`, icon: Users },
          { key: 'billing', label: 'Billing', icon: CreditCard },
          { key: 'usage', label: 'Usage', icon: Gauge },
          { key: 'events', label: 'Events', icon: ScrollText },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              className={`admin-tab${tab === item.key ? ' is-active' : ''}`}
              onClick={() => setTab(item.key)}
            >
              <Icon size={15} aria-hidden="true" />
              {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'overview' ? (
        <div className="admin-grid-2">
          <section className="admin-card">
            <h2>Profile</h2>
            <dl className="admin-details">
              <div><dt>Name</dt><dd>{org.name}</dd></div>
              <div><dt>Slug</dt><dd>{org.slug}</dd></div>
              <div><dt>Website</dt><dd>{org.website || '—'}</dd></div>
              <div><dt>Industry</dt><dd>{org.industry || '—'}</dd></div>
              <div><dt>Country</dt><dd>{org.country || '—'}</dd></div>
              <div><dt>Timezone</dt><dd>{org.timezone || 'UTC'}</dd></div>
              <div><dt>Owner</dt><dd>{data.owner ? `${userLabel(data.owner)} · ${data.owner.email}` : '—'}</dd></div>
              <div><dt>Members</dt><dd>{number(org.counts?.members)}</dd></div>
              <div><dt>Leads</dt><dd>{number(org.counts?.leads)}</dd></div>
              <div><dt>Campaigns</dt><dd>{number(org.counts?.campaigns)}</dd></div>
              <div><dt>Deals</dt><dd>{number(org.counts?.deals)}</dd></div>
              <div><dt>Workflows</dt><dd>{number(org.counts?.workflows)}</dd></div>
            </dl>
          </section>

          <section className="admin-card">
            <h2>Subscription</h2>
            {data.subscription ? (
              <>
                <div className="admin-subscription-head">
                  <div>
                    <strong>{data.subscription.plan?.name || 'Custom plan'}</strong>
                    <p className="admin-muted">{data.subscription.billingInterval === 'ANNUAL' ? 'Annual' : 'Monthly'} billing</p>
                  </div>
                  <Badge tone={statusTone(data.subscription.status)} dot>{data.subscription.status}</Badge>
                </div>
                <dl className="admin-details">
                  <div><dt>Price</dt><dd>{money(data.subscription.plan?.monthlyPrice, data.subscription.plan?.currency)}/mo</dd></div>
                  <div><dt>Period</dt><dd>{date(data.subscription.currentPeriodStart)} → {date(data.subscription.currentPeriodEnd)}</dd></div>
                  <div><dt>Trial ends</dt><dd>{date(data.subscription.trialEndsAt)}</dd></div>
                  <div><dt>Provider</dt><dd>{data.subscription.provider}{data.subscription.test ? ' · test' : ''}</dd></div>
                </dl>
                <Link to="/admin/subscriptions" className="admin-link">View all subscriptions</Link>
              </>
            ) : (
              <p className="admin-muted">No subscription assigned.</p>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'members' ? (
        <section className="admin-card admin-card--flush">
          <DataTable columns={memberColumns} rows={members} loading={loading} caption="Organization members" pageSize={10} />
        </section>
      ) : null}

      {tab === 'billing' ? (
        <div className="admin-stack-lg">
          <section className="admin-card admin-card--flush">
            <div className="admin-card__head"><h2>Invoices</h2></div>
            <DataTable
              columns={[
                { key: 'invoiceNumber', header: 'Invoice', render: (row) => row.invoiceNumber },
                { key: 'status', header: 'Status', render: (row) => <Badge tone={statusTone(row.status)} dot>{row.status}</Badge> },
                { key: 'total', header: 'Total', align: 'right', render: (row) => money(row.total, row.currency) },
                { key: 'period', header: 'Period', render: (row) => `${date(row.periodStart)} – ${date(row.periodEnd)}` },
                { key: 'paidAt', header: 'Paid', render: (row) => (row.paidAt ? date(row.paidAt) : '—') },
              ]}
              rows={invoices}
              pagination={false}
              caption="Subscription invoices"
              emptyState={<div className="admin-empty">No invoices yet.</div>}
            />
          </section>

          <section className="admin-card admin-card--flush">
            <div className="admin-card__head"><h2>Payments</h2></div>
            <DataTable
              columns={[
                { key: 'status', header: 'Status', render: (row) => <Badge tone={statusTone(row.status)} dot>{row.status}</Badge> },
                { key: 'amount', header: 'Amount', align: 'right', render: (row) => money(row.amount, row.currency) },
                { key: 'provider', header: 'Provider' },
                { key: 'method', header: 'Method', render: (row) => row.method || '—' },
                { key: 'paymentDate', header: 'Date', render: (row) => date(row.paymentDate || row.createdAt) },
                { key: 'failureReason', header: 'Failure', render: (row) => row.failureReason || '—' },
              ]}
              rows={payments}
              pagination={false}
              caption="Subscription payments"
              emptyState={<div className="admin-empty">No payments yet.</div>}
            />
          </section>
        </div>
      ) : null}

      {tab === 'usage' ? (
        <section className="admin-card">
          <div className="admin-card__head">
            <div>
              <h2>Billing period usage</h2>
              <p>{date(data.usage?.periodStart)} – {date(data.usage?.periodEnd)}</p>
            </div>
          </div>
          {metrics.length === 0 ? <p className="admin-muted">No usage recorded.</p> : (
            <ul className="admin-meter-list">
              {metrics.map((meter) => {
                const limit = meter.limit
                const percent = meter.percentage === null ? 0 : Math.min(100, meter.percentage)
                return (
                  <li key={meter.metric} className="admin-meter">
                    <div className="admin-meter__head">
                      <span>{METRIC_LABELS[meter.metric] || meter.metric}</span>
                      <span>{number(meter.used)}{limit === null ? ' / Unlimited' : ` / ${number(limit)}`}</span>
                    </div>
                    <div className="admin-meter__track">
                      <span
                        className={`admin-meter__fill${percent >= 100 ? ' is-danger' : percent >= 80 ? ' is-warning' : ''}`}
                        style={{ width: `${limit === null ? 3 : percent}%` }}
                      />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'events' ? (
        <section className="admin-card">
          <h2>Subscription events</h2>
          {events.length === 0 ? <p className="admin-muted">No events recorded.</p> : (
            <ul className="admin-activity-list">
              {events.map((event) => (
                <li key={event.id}>
                  <span className="admin-activity-list__dot" aria-hidden="true" />
                  <div>
                    <strong>{titleCase(event.type)}</strong>
                    <p>{event.description}{event.actor ? ` · ${userLabel(event.actor)}` : ''}</p>
                  </div>
                  <time>{dateTime(event.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <EditOrganizationModal open={editing} org={org} onClose={() => setEditing(false)} onSaved={reload} />
      <SuspendModal open={suspending} org={org} onClose={() => setSuspending(false)} onDone={reload} />
      <ConfirmDialog
        open={reactivating}
        onClose={() => setReactivating(false)}
        onConfirm={async () => { await reactivate(); setReactivating(false) }}
        title="Reactivate organization"
        description="Members will regain access and the paused subscription will resume."
        confirmLabel="Reactivate"
        tone="primary"
        loading={reactivating}
      />
    </div>
  )
}

export default AdminOrganizationDetailPage
