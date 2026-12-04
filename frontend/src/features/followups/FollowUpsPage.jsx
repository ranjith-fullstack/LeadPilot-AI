import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { useOrganization } from '../../context/OrganizationContext'
import { followupsService } from './services/followupsService'

export function FollowUpsPage() {
  const { activeOrgId } = useOrganization()
  const [rules, setRules] = useState([])
  const [executions, setExecutions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState({ name: '', delayDays: 3, maxFollowUps: 1, requireApproval: true, autoSend: false })

  const load = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [rulesResponse, executionsResponse] = await Promise.all([
        followupsService.listRules(activeOrgId),
        followupsService.listExecutions(activeOrgId, { limit: 50 }),
      ])
      setRules(rulesResponse?.data?.items ?? [])
      setExecutions(executionsResponse?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load follow-ups.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId])

  useEffect(() => {
    load()
  }, [load])

  async function createRule() {
    if (!activeOrgId || !form.name) return
    try {
      await followupsService.createRule(activeOrgId, {
        name: form.name,
        delayDays: Number(form.delayDays) || 3,
        maxFollowUps: Number(form.maxFollowUps) || 1,
        requireApproval: form.requireApproval,
        autoSend: form.autoSend,
      })
      setForm({ name: '', delayDays: 3, maxFollowUps: 1, requireApproval: true, autoSend: false })
      setNotice('Follow-up rule created.')
      await load()
    } catch (createError) {
      setError(createError?.message || 'Unable to create rule.')
    }
  }

  async function approve(id) {
    if (!activeOrgId) return
    try {
      await followupsService.approveExecution(id, activeOrgId)
      setNotice('Follow-up approved.')
      await load()
    } catch (approveError) {
      setError(approveError?.message || 'Unable to approve follow-up.')
    }
  }

  async function cancel(id) {
    if (!activeOrgId) return
    try {
      await followupsService.cancelExecution(id, activeOrgId)
      setNotice('Follow-up cancelled.')
      await load()
    } catch (cancelError) {
      setError(cancelError?.message || 'Unable to cancel follow-up.')
    }
  }

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Follow-up automation" description="Select an organization." /></div>
  }

  if (loading) return <LoadingSkeleton height={240} />

  return (
    <div className="page">
      <PageHeader
        eyebrow="Automation"
        title="Follow-up automation"
        description="Rule-based follow-up scheduling. Follow-ups require approval unless auto-send is explicitly enabled."
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <section className="card scoring-card" aria-label="Create follow-up rule">
        <h3>Create rule</h3>
        <div className="email-studio__controls">
          <Input label="Rule name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <Input label="Delay days" value={form.delayDays} onChange={(event) => setForm({ ...form, delayDays: event.target.value })} />
          <Input label="Max follow-ups" value={form.maxFollowUps} onChange={(event) => setForm({ ...form, maxFollowUps: event.target.value })} />
        </div>
        <label className="scoring-dialog__option">
          <input type="checkbox" checked={form.requireApproval} onChange={(event) => setForm({ ...form, requireApproval: event.target.checked })} />
          <span><strong>Require approval</strong><small>Recommended.</small></span>
        </label>
        <label className="scoring-dialog__option">
          <input type="checkbox" checked={form.autoSend} onChange={(event) => setForm({ ...form, autoSend: event.target.checked })} />
          <span><strong>Auto-send when approved</strong><small>Disabled by default.</small></span>
        </label>
        <div className="scoring-dialog__actions">
          <Button variant="primary" size="sm" onClick={createRule} disabled={!form.name}>Create rule</Button>
        </div>
      </section>

      <section className="card scoring-card" aria-label="Follow-up rules">
        <h3>Rules</h3>
        {rules.length === 0 ? <EmptyState compact title="No rules" description="Create a follow-up rule to get started." /> : (
          <div className="verification-history">
            {rules.map((rule) => (
              <article key={rule.id} className="verification-history__row">
                <strong>{rule.name}</strong>
                <span className="scoring-muted">Delay: {rule.delayDays} days</span>
                <span className="scoring-muted">Max: {rule.maxFollowUps}</span>
                <span className="scoring-muted">{rule.requireApproval ? 'Approval required' : 'No approval'}</span>
                <span className="scoring-muted">{rule.autoSend ? 'Auto-send enabled' : 'Manual send'}</span>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="card scoring-card" aria-label="Follow-up executions">
        <h3>Executions</h3>
        {executions.length === 0 ? <EmptyState compact title="No executions" description="Follow-ups appear here when scheduled." /> : (
          <div className="verification-history">
            {executions.map((execution) => (
              <article key={execution.id} className="verification-history__row">
                <strong>{execution.status}</strong>
                <span className="scoring-muted">Lead: {execution.leadId}</span>
                <span className="scoring-muted">Scheduled: {new Date(execution.scheduledFor).toLocaleString()}</span>
                {execution.skipReason ? <span className="scoring-muted">Reason: {execution.skipReason}</span> : null}
                <div className="verification-actions">
                  {execution.status === 'PENDING_APPROVAL' || execution.status === 'SCHEDULED' ? (
                    <>
                      <Button variant="primary" size="sm" onClick={() => approve(execution.id)}>Approve</Button>
                      <Button variant="danger" size="sm" onClick={() => cancel(execution.id)}>Cancel</Button>
                    </>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

export default FollowUpsPage
