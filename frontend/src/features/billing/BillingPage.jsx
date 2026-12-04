import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { billingService } from './services/billingService'
import {
  AlertTriangle, ArrowUpRight, CalendarClock, CheckCircle2, CreditCard,
  Gauge, RefreshCw, Settings2, ShieldCheck, Sparkles, XCircle, Zap,
} from 'lucide-react'
import './billing.css'

const STATUS_TONE = {
  TRIAL: 'info', ACTIVE: 'success', PAST_DUE: 'warning', SUSPENDED: 'danger', CANCELLED: 'neutral', EXPIRED: 'danger',
}
const INVOICE_TONE = { DRAFT: 'neutral', OPEN: 'warning', PAID: 'success', VOID: 'neutral', UNCOLLECTIBLE: 'danger' }
const PAYMENT_TONE = { PENDING: 'warning', SUCCEEDED: 'success', FAILED: 'danger', REFUNDED: 'brand' }

const METRIC_LABELS = {
  leads: 'Leads created', ai_generations: 'AI requests', campaigns: 'Email campaigns',
  email_deliveries: 'Email deliveries', workflow_executions: 'Workflow executions',
  active_users: 'Active users', api_requests: 'API requests', storage_mb: 'Storage (MB)',
}

function money(value, currency = 'USD') {
  const n = Number(value || 0)
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n) } catch { return `${currency} ${n.toFixed(2)}` }
}
function date(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
}
function dateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d)
}
function titleCase(value) {
  return String(value || '').toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function MetricRow({ meter }) {
  const limit = meter.limit
  const percent = meter.percentage === null ? 0 : Math.min(100, meter.percentage)
  const tone = percent >= 100 ? 'danger' : percent >= 80 ? 'warning' : 'brand'
  return (
    <div className="billing-meter">
      <div className="billing-meter__head">
        <span className="billing-meter__label">{METRIC_LABELS[meter.metric] || meter.metric}</span>
        <span className="billing-meter__value">
          {Number(meter.used).toLocaleString()}{limit === null ? ' / Unlimited' : ` / ${Number(limit).toLocaleString()}`}
        </span>
      </div>
      <div className="billing-meter__track">
        <span className={`billing-meter__fill billing-meter__fill--${tone}`} style={{ width: `${limit === null ? 3 : percent}%` }} />
      </div>
      <div className="billing-meter__foot">
        <span>{limit === null ? 'No limit on this plan' : `${meter.remaining.toLocaleString()} remaining`}</span>
        <span>{limit === null ? '' : `${percent}% used`}</span>
      </div>
    </div>
  )
}

function CancelModal({ open, onClose, onConfirm, busy }) {
  const [reason, setReason] = useState('')
  const [immediate, setImmediate] = useState(false)
  useEffect(() => { if (open) { setReason(''); setImmediate(false) } }, [open])
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Cancel subscription"
      description="Choose when your cancellation should take effect."
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Keep subscription</Button><Button variant="danger" onClick={() => onConfirm({ reason, immediate })} loading={busy}>Cancel subscription</Button></>}
    >
      <div className="billing-form">
        <label className="billing-form__row">
          <input type="checkbox" checked={immediate} onChange={(e) => setImmediate(e.target.checked)} />
          <span><strong>Cancel immediately</strong><br /><small>Access ends now. Otherwise the plan stays active until the current period ends.</small></span>
        </label>
        <label className="billing-form__field">Reason (optional)
          <textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell us why you are cancelling" />
        </label>
      </div>
    </Modal>
  )
}

function PlanEditor({ open, plan, orgId, onClose, onSaved }) {
  const [form, setForm] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!open || !plan) return
    setForm({
      monthlyPrice: plan.monthlyPrice,
      annualPrice: plan.annualPrice,
      trialDays: plan.trialDays,
      maxUsers: plan.limits?.users ?? '',
      maxLeads: plan.limits?.leads ?? '',
      maxCampaigns: plan.limits?.campaigns ?? '',
      maxAiGenerations: plan.limits?.aiGenerations ?? '',
      maxApiRequests: plan.limits?.apiRequests ?? '',
      maxWorkflowExecutions: plan.limits?.workflowExecutions ?? '',
      maxEmailDeliveries: plan.limits?.emailDeliveries ?? '',
      maxStorageMb: plan.limits?.storageMb ?? '',
    })
    setError('')
  }, [open, plan])
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  async function save() {
    setBusy(true); setError('')
    try {
      const numeric = ['monthlyPrice', 'annualPrice', 'trialDays', 'maxUsers', 'maxLeads', 'maxCampaigns', 'maxAiGenerations', 'maxApiRequests', 'maxWorkflowExecutions', 'maxEmailDeliveries', 'maxStorageMb']
      const body = {}
      for (const key of numeric) {
        if (form[key] === '' || form[key] === null || form[key] === undefined) body[key] = key.startsWith('max') ? null : 0
        else body[key] = Number(form[key])
      }
      await billingService.updatePlan(orgId, plan.id, body)
      onSaved?.()
      onClose()
    } catch (e) { setError(e?.message || 'Unable to update plan.') } finally { setBusy(false) }
  }
  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={plan ? `Edit ${plan.name}` : 'Edit plan'}
      description="Administrators can adjust prices and usage limits. Changes apply to all organizations on this plan."
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} loading={busy}>Save plan</Button></>}
    >
      <div className="billing-form billing-form--grid">
        <label className="billing-form__field">Monthly price<input type="number" min="0" step="0.01" value={form.monthlyPrice ?? ''} onChange={set('monthlyPrice')} /></label>
        <label className="billing-form__field">Annual price<input type="number" min="0" step="0.01" value={form.annualPrice ?? ''} onChange={set('annualPrice')} /></label>
        <label className="billing-form__field">Trial days<input type="number" min="0" value={form.trialDays ?? ''} onChange={set('trialDays')} /></label>
        <label className="billing-form__field">User limit<input type="number" min="0" placeholder="Unlimited" value={form.maxUsers ?? ''} onChange={set('maxUsers')} /></label>
        <label className="billing-form__field">Lead limit<input type="number" min="0" placeholder="Unlimited" value={form.maxLeads ?? ''} onChange={set('maxLeads')} /></label>
        <label className="billing-form__field">Campaign limit<input type="number" min="0" placeholder="Unlimited" value={form.maxCampaigns ?? ''} onChange={set('maxCampaigns')} /></label>
        <label className="billing-form__field">AI generations<input type="number" min="0" placeholder="Unlimited" value={form.maxAiGenerations ?? ''} onChange={set('maxAiGenerations')} /></label>
        <label className="billing-form__field">API requests<input type="number" min="0" placeholder="Unlimited" value={form.maxApiRequests ?? ''} onChange={set('maxApiRequests')} /></label>
        <label className="billing-form__field">Workflow runs<input type="number" min="0" placeholder="Unlimited" value={form.maxWorkflowExecutions ?? ''} onChange={set('maxWorkflowExecutions')} /></label>
        <label className="billing-form__field">Email deliveries<input type="number" min="0" placeholder="Unlimited" value={form.maxEmailDeliveries ?? ''} onChange={set('maxEmailDeliveries')} /></label>
        <label className="billing-form__field">Storage (MB)<input type="number" min="0" placeholder="Unlimited" value={form.maxStorageMb ?? ''} onChange={set('maxStorageMb')} /></label>
      </div>
      {error ? <div className="billing-alert billing-alert--danger">{error}</div> : null}
    </Modal>
  )
}

export function BillingPage() {
  const navigate = useNavigate()
  const { activeOrg, activeOrgId } = useOrganization()
  const [dashboard, setDashboard] = useState(null)
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [actionBusy, setActionBusy] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [editPlan, setEditPlan] = useState(null)

  const isAdmin = ['ADMIN', 'OWNER'].includes(activeOrg?.role)

  const load = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true); setError('')
    try {
      const res = await billingService.dashboard(activeOrgId)
      setDashboard(res?.data ?? null)
    } catch (e) { setError(e?.message || 'Unable to load billing information.') } finally { setLoading(false) }
  }, [activeOrgId])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!activeOrgId || !isAdmin) return
    billingService.plans(true, activeOrgId).then((res) => setPlans(res?.data?.plans ?? [])).catch(() => setPlans([]))
  }, [activeOrgId, isAdmin])

  const subscription = dashboard?.subscription
  const status = subscription?.status
  const usage = dashboard?.usage || []

  const trialDaysLeft = useMemo(() => {
    if (!subscription?.trialEndsAt) return null
    return Math.ceil((new Date(subscription.trialEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
  }, [subscription])

  async function runAction(key, fn, success) {
    setActionBusy(key); setNotice(''); setError('')
    try { await fn(); setNotice(success); await load() } catch (e) { setError(e?.message || 'Action failed.') } finally { setActionBusy('') }
  }

  if (!activeOrgId) {
    return <div className="billing-page"><EmptyState title="No active organization" description="Create or select an organization to manage billing." /></div>
  }

  if (loading && !dashboard) {
    return <div className="billing-page"><PageHeader eyebrow="Billing" title="Subscription & billing" /><LoadingSkeleton rows={6} /></div>
  }

  return (
    <div className="billing-page">
      <PageHeader
        eyebrow="Billing"
        title="Subscription & billing"
        description="Manage your plan, monitor usage, and review invoices and payments."
        actions={<><Button variant="ghost" leadingIcon={RefreshCw} onClick={load} loading={loading}>Refresh</Button><Button leadingIcon={CreditCard} onClick={() => navigate('/billing/plans')}>Change plan</Button></>}
      />

      {error ? <div className="billing-alert billing-alert--danger">{error}</div> : null}
      {notice ? <div className="billing-alert billing-alert--success">{notice}</div> : null}

      {status === 'PAST_DUE' ? (
        <div className="billing-alert billing-alert--danger">
          <AlertTriangle size={18} />
          <div><strong>Payment failed.</strong> Your subscription is past due. Update the payment method or reactivate within {dashboard?.gracePeriodDays || 7} days to avoid suspension.</div>
          <Button size="sm" onClick={() => runAction('reactivate', () => billingService.reactivate(activeOrgId, {}), 'Subscription reactivated.')} loading={actionBusy === 'reactivate'}>Reactivate</Button>
        </div>
      ) : null}
      {['SUSPENDED', 'EXPIRED', 'CANCELLED'].includes(status) ? (
        <div className="billing-alert billing-alert--warning">
          <XCircle size={18} />
          <div><strong>Subscription {titleCase(status).toLowerCase()}.</strong> Feature access is restricted until the plan is reactivated.</div>
          <Button size="sm" onClick={() => runAction('reactivate', () => billingService.reactivate(activeOrgId, {}), 'Subscription reactivated.')} loading={actionBusy === 'reactivate'}>Reactivate</Button>
        </div>
      ) : null}
      {subscription?.cancelAtPeriodEnd ? (
        <div className="billing-alert billing-alert--warning">
          <CalendarClock size={18} />
          <div><strong>Cancellation scheduled.</strong> Access continues until {date(subscription.currentPeriodEnd)}.</div>
          <Button size="sm" onClick={() => runAction('reactivate', () => billingService.reactivate(activeOrgId, {}), 'Cancellation undone.')} loading={actionBusy === 'reactivate'}>Undo cancellation</Button>
        </div>
      ) : null}
      {status === 'TRIAL' && trialDaysLeft !== null && trialDaysLeft >= 0 ? (
        <div className="billing-alert billing-alert--info">
          <Sparkles size={18} />
          <div><strong>Trial active.</strong> {trialDaysLeft} day{trialDaysLeft === 1 ? '' : 's'} remaining. Ends {date(subscription.trialEndsAt)}.</div>
          <Button size="sm" onClick={() => navigate('/billing/plans')}>Pick a plan</Button>
        </div>
      ) : null}

      <div className="billing-summary">
        <div className="billing-card billing-summary__plan">
          <div className="billing-card__head">
            <div><p className="eyebrow">Current plan</p><h2>{subscription?.plan?.name || 'No plan'}</h2></div>
            <Badge tone={STATUS_TONE[status] || 'neutral'} dot>{titleCase(status || 'none')}</Badge>
          </div>
          <div className="billing-summary__price">
            {money(subscription?.billingInterval === 'ANNUAL' ? subscription?.plan?.annualPrice : subscription?.plan?.monthlyPrice, subscription?.currency)}
            <span>/{subscription?.billingInterval === 'ANNUAL' ? 'year' : 'month'}</span>
          </div>
          <dl className="billing-facts">
            <div><dt>Billing cycle</dt><dd>{titleCase(subscription?.billingInterval || 'MONTHLY')}</dd></div>
            <div><dt>{status === 'TRIAL' ? 'Trial ends' : 'Renews'}</dt><dd>{date(status === 'TRIAL' ? subscription?.trialEndsAt : subscription?.currentPeriodEnd)}</dd></div>
            <div><dt>Provider</dt><dd>{titleCase(subscription?.provider || 'manual')}{dashboard?.entitlements?.usable ? '' : ' · inactive'}</dd></div>
            <div><dt>Pending change</dt><dd>{subscription?.pendingPlan?.planCode ? `${subscription.pendingPlan.planCode} on ${date(subscription.pendingPlan.effectiveAt)}` : 'None'}</dd></div>
          </dl>
          <div className="billing-summary__actions">
            <Button variant="secondary" size="sm" onClick={() => navigate('/billing/plans')} leadingIcon={ArrowUpRight}>Upgrade / downgrade</Button>
            {subscription?.cancelAtPeriodEnd ? null : <Button variant="ghost" size="sm" onClick={() => setCancelOpen(true)}>Cancel subscription</Button>}
            <Button variant="ghost" size="sm" onClick={() => runAction('renew', () => billingService.renew(activeOrgId, { simulatePayment: true }), 'Subscription renewed (test billing).')} loading={actionBusy === 'renew'}>Renew now</Button>
          </div>
        </div>

        <div className="billing-card billing-summary__features">
          <div className="billing-card__head"><div><p className="eyebrow">Entitlements</p><h2>What is included</h2></div><Badge tone={dashboard?.entitlements?.usable ? 'success' : 'danger'}>{dashboard?.entitlements?.usable ? 'Active' : 'Restricted'}</Badge></div>
          <ul className="billing-feature-list">
            {['canCreateLead', 'canGenerateAI', 'canCreateCampaign', 'canUseWorkflowAutomation', 'canInviteTeamMember', 'canUseAdvancedAnalytics', 'canUseApi'].map((key) => {
              const enabled = dashboard?.entitlements?.checks?.[key]
              const labels = { canCreateLead: 'Create leads', canGenerateAI: 'Generate AI content', canCreateCampaign: 'Create campaigns', canUseWorkflowAutomation: 'Workflow automation', canInviteTeamMember: 'Invite team members', canUseAdvancedAnalytics: 'Advanced analytics', canUseApi: 'API access' }
              return <li key={key} className={enabled ? 'is-on' : 'is-off'}>{enabled ? <CheckCircle2 size={15} /> : <XCircle size={15} />}<span>{labels[key]}</span></li>
            })}
          </ul>
          <p className="billing-muted">Checks are enforced by the backend, not just hidden in the UI.</p>
        </div>
      </div>

      <section className="billing-card">
        <div className="billing-card__head"><div><p className="eyebrow">Usage</p><h2>This billing period</h2></div><Badge tone="neutral"><Gauge size={13} /> {date(subscription?.currentPeriodStart)} – {date(subscription?.currentPeriodEnd)}</Badge></div>
        <div className="billing-meters">
          {usage.map((meter) => <MetricRow key={meter.metric} meter={meter} />)}
        </div>
      </section>

      <div className="billing-columns">
        <section className="billing-card">
          <div className="billing-card__head"><div><p className="eyebrow">Billing history</p><h2>Invoices</h2></div><Badge tone="neutral">{dashboard?.invoices?.length || 0}</Badge></div>
          {!dashboard?.invoices?.length ? <p className="billing-muted">No subscription invoices yet.</p> : (
            <div className="billing-table-wrap">
              <table className="billing-table">
                <thead><tr><th>Invoice</th><th>Period</th><th>Total</th><th>Status</th></tr></thead>
                <tbody>
                  {dashboard.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td><strong>{inv.invoiceNumber}</strong><span className="billing-table__sub">{date(inv.issuedAt)}</span></td>
                      <td>{date(inv.periodStart)} – {date(inv.periodEnd)}</td>
                      <td>{money(inv.total, inv.currency)}</td>
                      <td><Badge tone={INVOICE_TONE[inv.status] || 'neutral'}>{titleCase(inv.status)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="billing-card">
          <div className="billing-card__head"><div><p className="eyebrow">Payment history</p><h2>Payments</h2></div><Badge tone="neutral">{dashboard?.payments?.length || 0}</Badge></div>
          {!dashboard?.payments?.length ? <p className="billing-muted">No payments recorded.</p> : (
            <div className="billing-table-wrap">
              <table className="billing-table">
                <thead><tr><th>Date</th><th>Invoice</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {dashboard.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{date(p.paymentDate || p.createdAt)}<span className="billing-table__sub">{titleCase(p.method || p.provider)}</span></td>
                      <td>{p.invoiceNumber || '—'}</td>
                      <td>{money(p.amount, p.currency)}</td>
                      <td><Badge tone={PAYMENT_TONE[p.status] || 'neutral'}>{titleCase(p.status)}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="billing-card">
        <div className="billing-card__head"><div><p className="eyebrow">Available plans</p><h2>Change your plan</h2></div><Button variant="ghost" size="sm" onClick={() => navigate('/billing/plans')}>Full comparison</Button></div>
        <div className="billing-mini-plans">
          {(dashboard?.availableUpgrades || []).map((p) => (
            <div key={p.id} className="billing-mini-plan">
              <div><strong>{p.name}</strong><span>{money(p.monthlyPrice, p.currency)}/mo</span></div>
              <Button size="sm" variant="secondary" onClick={() => navigate('/billing/plans')} leadingIcon={ArrowUpRight}>Upgrade</Button>
            </div>
          ))}
          {(dashboard?.availableDowngrades || []).map((p) => (
            <div key={p.id} className="billing-mini-plan">
              <div><strong>{p.name}</strong><span>{money(p.monthlyPrice, p.currency)}/mo</span></div>
              <Button size="sm" variant="ghost" onClick={() => navigate('/billing/plans')}>Downgrade</Button>
            </div>
          ))}
          {!dashboard?.availableUpgrades?.length && !dashboard?.availableDowngrades?.length ? <p className="billing-muted">No other plans are available.</p> : null}
        </div>
      </section>

      <section className="billing-card">
        <div className="billing-card__head"><div><p className="eyebrow">Audit</p><h2>Subscription activity</h2></div><Badge tone="neutral">{dashboard?.events?.length || 0}</Badge></div>
        {!dashboard?.events?.length ? <p className="billing-muted">No subscription events yet.</p> : (
          <ul className="billing-timeline">
            {dashboard.events.map((e) => (
              <li key={e.id}>
                <span className="billing-timeline__icon"><Zap size={14} /></span>
                <div><strong>{e.description || titleCase(e.type)}</strong><span>{titleCase(e.type)} · {dateTime(e.createdAt)}{e.actor?.name ? ` · ${e.actor.name}` : ''}</span></div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {isAdmin ? (
        <section className="billing-card">
          <div className="billing-card__head"><div><p className="eyebrow">Admin</p><h2>Plan configuration</h2><p className="billing-muted">Edit prices and limits for the plan catalogue.</p></div><Badge tone="brand"><Settings2 size={13} /> Admin only</Badge></div>
          <div className="billing-admin-plans">
            {plans.map((p) => (
              <div key={p.id} className="billing-admin-plan">
                <div><strong>{p.name}</strong><span>{money(p.monthlyPrice, p.currency)}/mo · {Number(p.annualPrice).toLocaleString()} {p.currency}/yr</span></div>
                <Button size="sm" variant="ghost" onClick={() => setEditPlan(p)}>Edit</Button>
              </div>
            ))}
            {!plans.length ? <p className="billing-muted">No plans available.</p> : null}
          </div>
        </section>
      ) : null}

      <p className="billing-footnote"><ShieldCheck size={14} /> Billing operations are idempotent, webhooks are signature-verified, and no automatic charge occurs without explicit authorization.</p>

      <CancelModal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        busy={actionBusy === 'cancel'}
        onConfirm={async ({ reason, immediate }) => {
          await runAction('cancel', () => billingService.cancel(activeOrgId, { reason, immediate }), immediate ? 'Subscription cancelled.' : 'Cancellation scheduled for period end.')
          setCancelOpen(false)
        }}
      />
      <PlanEditor
        open={Boolean(editPlan)}
        plan={editPlan}
        orgId={activeOrgId}
        onClose={() => setEditPlan(null)}
        onSaved={() => { setNotice('Plan updated.'); billingService.plans(true, activeOrgId).then((res) => setPlans(res?.data?.plans ?? [])).catch(() => {}) }}
      />
    </div>
  )
}

export default BillingPage
