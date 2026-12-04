import { useEffect, useState } from 'react'
import { Plus, Pencil, Power } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Button } from '../../../components/common/Button'
import { Badge } from '../../../components/common/Badge'
import { Input } from '../../../components/common/Input'
import { Modal } from '../../../components/common/Modal'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { adminService } from '../services/adminService'
import { useAdminResource } from '../useAdminResource'
import { money, number } from '../adminUtils'

const LIMIT_FIELDS = [
  ['maxUsers', 'Max users'],
  ['maxLeads', 'Max leads'],
  ['maxCampaigns', 'Max campaigns'],
  ['maxAiGenerations', 'Max AI generations'],
  ['maxApiRequests', 'Max API requests'],
  ['maxWorkflowExecutions', 'Max workflow executions'],
  ['maxEmailDeliveries', 'Max email deliveries'],
  ['maxStorageMb', 'Max storage (MB)'],
]

const EMPTY = {
  code: '', name: '', description: '', currency: 'USD', monthlyPrice: '', annualPrice: '',
  trialDays: 0, maxUsers: '', maxLeads: '', maxCampaigns: '', maxAiGenerations: '',
  maxApiRequests: '', maxWorkflowExecutions: '', maxEmailDeliveries: '', maxStorageMb: '',
  sortOrder: 0, isActive: true, isPublic: true, featuresText: '',
}

function planToForm(plan) {
  return {
    code: plan.code,
    name: plan.name,
    description: plan.description || '',
    currency: plan.currency || 'USD',
    monthlyPrice: plan.monthlyPrice ?? '',
    annualPrice: plan.annualPrice ?? '',
    trialDays: plan.trialDays ?? 0,
    maxUsers: plan.limits?.users ?? '',
    maxLeads: plan.limits?.leads ?? '',
    maxCampaigns: plan.limits?.campaigns ?? '',
    maxAiGenerations: plan.limits?.aiGenerations ?? '',
    maxApiRequests: plan.limits?.apiRequests ?? '',
    maxWorkflowExecutions: plan.limits?.workflowExecutions ?? '',
    maxEmailDeliveries: plan.limits?.emailDeliveries ?? '',
    maxStorageMb: plan.limits?.storageMb ?? '',
    sortOrder: plan.sortOrder ?? 0,
    isActive: plan.isActive,
    isPublic: plan.isPublic,
    featuresText: (plan.features || []).map((feature) => `${feature.key}|${feature.label}`).join('\n'),
  }
}

function PlanModal({ open, plan, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setForm(plan ? planToForm(plan) : EMPTY)
    setError('')
  }, [open, plan])

  const set = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setForm((current) => ({ ...current, [key]: value }))
  }

  function parseFeatures() {
    return form.featuresText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const [key, label] = line.split('|')
        return { key: key.trim(), label: (label || key).trim(), included: true, sortOrder: index }
      })
      .filter((feature) => feature.key)
  }

  function payload() {
    const numeric = (value) => (value === '' || value === null ? null : Number(value))
    return {
      name: form.name.trim(),
      description: form.description || undefined,
      currency: form.currency,
      monthlyPrice: Number(form.monthlyPrice || 0),
      annualPrice: Number(form.annualPrice || 0),
      trialDays: Number(form.trialDays || 0),
      maxUsers: numeric(form.maxUsers),
      maxLeads: numeric(form.maxLeads),
      maxCampaigns: numeric(form.maxCampaigns),
      maxAiGenerations: numeric(form.maxAiGenerations),
      maxApiRequests: numeric(form.maxApiRequests),
      maxWorkflowExecutions: numeric(form.maxWorkflowExecutions),
      maxEmailDeliveries: numeric(form.maxEmailDeliveries),
      maxStorageMb: numeric(form.maxStorageMb),
      sortOrder: Number(form.sortOrder || 0),
      isActive: form.isActive,
      isPublic: form.isPublic,
      features: parseFeatures(),
    }
  }

  async function save() {
    if (!form.name.trim()) return setError('Plan name is required.')
    if (!plan && !form.code.trim()) return setError('Plan code is required.')
    setBusy(true)
    setError('')
    try {
      if (plan) await adminService.updatePlan(plan.id, payload())
      else await adminService.createPlan({ ...payload(), code: form.code.trim().toUpperCase() })
      await onSaved?.()
      onClose?.()
    } catch (err) {
      setError(err?.message || 'Unable to save plan.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title={plan ? `Edit ${plan.name}` : 'Create plan'}
      description="Plans control entitlements and usage limits for every tenant."
      size="lg"
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button onClick={save} loading={busy}>{plan ? 'Save plan' : 'Create plan'}</Button></>}
    >
      <div className="admin-form">
        <div className="admin-form-grid">
          {!plan ? <Input label="Plan code" value={form.code} onChange={set('code')} placeholder="GROWTH" required /> : null}
          <Input label="Name" value={form.name} onChange={set('name')} required />
          <Input label="Currency" value={form.currency} onChange={set('currency')} maxLength={3} />
          <Input label="Monthly price" type="number" min="0" step="0.01" value={form.monthlyPrice} onChange={set('monthlyPrice')} />
          <Input label="Annual price" type="number" min="0" step="0.01" value={form.annualPrice} onChange={set('annualPrice')} />
          <Input label="Trial days" type="number" min="0" max="365" value={form.trialDays} onChange={set('trialDays')} />
          <Input label="Sort order" type="number" value={form.sortOrder} onChange={set('sortOrder')} />
        </div>

        <Input label="Description" value={form.description} onChange={set('description')} />

        <fieldset className="admin-fieldset">
          <legend>Usage limits (leave blank for unlimited)</legend>
          <div className="admin-form-grid">
            {LIMIT_FIELDS.map(([key, label]) => (
              <Input key={key} label={label} type="number" min="0" value={form[key]} onChange={set(key)} />
            ))}
          </div>
        </fieldset>

        <label className="admin-form__field">
          Features (one per line, <code>key|label</code>)
          <textarea
            rows={4}
            value={form.featuresText}
            onChange={set('featuresText')}
            placeholder={'workflow_automation|Workflow automation\napi_access|API access'}
          />
        </label>

        <div className="admin-checks">
          <label><input type="checkbox" checked={form.isActive} onChange={set('isActive')} /> Active (available for assignment)</label>
          <label><input type="checkbox" checked={form.isPublic} onChange={set('isPublic')} /> Public (shown on pricing page)</label>
        </div>

        {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
      </div>
    </Modal>
  )
}

export function AdminPlansPage() {
  const [editing, setEditing] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')

  const { data, loading, error, reload } = useAdminResource(() => adminService.plans())
  const plans = data?.plans ?? []

  async function toggle(plan) {
    setBusyId(plan.id)
    setActionError('')
    try {
      await adminService.updatePlan(plan.id, { isActive: !plan.isActive })
      await reload()
    } catch (err) {
      setActionError(err?.message || 'Unable to update plan.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="admin-page">
      <PageHeader
        eyebrow="Commercial"
        title="Plans & entitlements"
        description="Define pricing, trial length, feature grants and usage limits."
        actions={<Button leadingIcon={Plus} onClick={() => { setEditing(null); setModalOpen(true) }}>New plan</Button>}
      />

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
      {actionError ? <p className="admin-alert admin-alert--danger" role="alert">{actionError}</p> : null}

      {loading ? <div className="admin-card"><LoadingSkeleton height={220} /></div> : (
        <div className="admin-plan-grid">
          {plans.map((plan) => (
            <article key={plan.id} className={`admin-plan${plan.isActive ? '' : ' is-inactive'}`}>
              <header className="admin-plan__head">
                <div>
                  <p className="admin-plan__code">{plan.code}</p>
                  <h2>{plan.name}</h2>
                </div>
                <Badge tone={plan.isActive ? 'success' : 'neutral'} dot>{plan.isActive ? 'Active' : 'Inactive'}</Badge>
              </header>
              <p className="admin-plan__price">
                {money(plan.monthlyPrice, plan.currency)}<span>/mo</span>
              </p>
              <p className="admin-plan__meta">
                {money(plan.annualPrice, plan.currency)}/yr · {plan.trialDays}-day trial · {plan.isPublic ? 'Public' : 'Private'}
              </p>
              <ul className="admin-plan__limits">
                <li>Users: {plan.limits?.users === null ? 'Unlimited' : number(plan.limits?.users)}</li>
                <li>Leads: {plan.limits?.leads === null ? 'Unlimited' : number(plan.limits?.leads)}</li>
                <li>Campaigns: {plan.limits?.campaigns === null ? 'Unlimited' : number(plan.limits?.campaigns)}</li>
                <li>Workflow runs: {plan.limits?.workflowExecutions === null ? 'Unlimited' : number(plan.limits?.workflowExecutions)}</li>
              </ul>
              <div className="admin-chip-list">
                {(plan.features || []).length === 0 ? <span className="admin-muted">No feature grants</span> : plan.features.map((feature) => (
                  <span key={feature.key} className="admin-chip">{feature.label || feature.key}</span>
                ))}
              </div>
              <footer className="admin-plan__actions">
                <Button size="sm" variant="ghost" leadingIcon={Pencil} onClick={() => { setEditing(plan); setModalOpen(true) }}>Edit</Button>
                <Button size="sm" variant={plan.isActive ? 'ghost' : 'primary'} leadingIcon={Power} loading={busyId === plan.id} onClick={() => toggle(plan)}>
                  {plan.isActive ? 'Deactivate' : 'Activate'}
                </Button>
              </footer>
            </article>
          ))}
        </div>
      )}

      <PlanModal
        open={modalOpen}
        plan={editing}
        onClose={() => setModalOpen(false)}
        onSaved={reload}
      />
    </div>
  )
}

export default AdminPlansPage
