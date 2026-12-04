import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { leadsService } from '../leads/services/leadsService'
import { aiEmailService } from '../email/services/aiEmailService'
import { campaignsService } from './services/campaignsService'

const CAMPAIGN_TYPE_OPTIONS = [
  { value: 'WEBSITE_DEVELOPMENT', label: 'Website development' },
  { value: 'WEBSITE_REDESIGN', label: 'Website redesign' },
  { value: 'SEO', label: 'SEO' },
  { value: 'AI_AUTOMATION', label: 'AI automation' },
  { value: 'GENERAL_B2B', label: 'General B2B' },
  { value: 'CUSTOM', label: 'Custom' },
]

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'READY_FOR_REVIEW', label: 'Ready for review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'RUNNING', label: 'Running' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
]

const DAY_OPTIONS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']

export function CampaignsPage() {
  const { activeOrgId } = useOrganization()
  const [campaigns, setCampaigns] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [wizardOpen, setWizardOpen] = useState(false)
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [leads, setLeads] = useState([])
  const [templates, setTemplates] = useState([])
  const [selectedCampaign, setSelectedCampaign] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [preview, setPreview] = useState(null)

  const [form, setForm] = useState({
    name: '',
    description: '',
    objective: '',
    type: 'GENERAL_B2B',
    targetIndustry: '',
    targetLocation: '',
    minLeadScore: '',
    maxLeadScore: '',
    targetCategory: '',
    templateId: '',
    senderIdentity: '',
    timezone: 'UTC',
    leadIds: [],
    startDate: '',
    startTime: '09:00',
    sendingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI'],
    dailyLimit: 50,
    intervalMinutes: 5,
  })

  const loadCampaigns = useCallback(async () => {
    if (!activeOrgId) {
      setCampaigns([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const response = await campaignsService.list(activeOrgId, { status: statusFilter || undefined, search: search || undefined, limit: 50 })
      setCampaigns(response?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load campaigns.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId, statusFilter, search])

  const loadSupporting = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const [leadsResponse, templatesResponse] = await Promise.all([
        leadsService.list(activeOrgId, { page: 1, limit: 100 }),
        aiEmailService.listTemplates(activeOrgId, { limit: 100 }),
      ])
      setLeads(leadsResponse?.data?.items ?? [])
      setTemplates(templatesResponse?.data?.items ?? [])
    } catch {
      // Keep the wizard usable even if supporting data fails.
    }
  }, [activeOrgId])

  useEffect(() => {
    loadCampaigns()
  }, [loadCampaigns])

  useEffect(() => {
    if (wizardOpen) {
      setStep(1)
      loadSupporting()
    }
  }, [wizardOpen, loadSupporting])

  function updateForm(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function toggleLead(id) {
    setForm((current) => ({
      ...current,
      leadIds: current.leadIds.includes(id)
        ? current.leadIds.filter((value) => value !== id)
        : [...current.leadIds, id],
    }))
  }

  function toggleDay(day) {
    setForm((current) => ({
      ...current,
      sendingDays: current.sendingDays.includes(day)
        ? current.sendingDays.filter((value) => value !== day)
        : [...current.sendingDays, day],
    }))
  }

  async function createCampaign() {
    if (!activeOrgId) return
    setSaving(true)
    setError('')
    try {
      const payload = {
        name: form.name,
        description: form.description,
        objective: form.objective,
        type: form.type,
        targetIndustry: form.targetIndustry || undefined,
        targetLocation: form.targetLocation || undefined,
        minLeadScore: form.minLeadScore ? Number(form.minLeadScore) : undefined,
        maxLeadScore: form.maxLeadScore ? Number(form.maxLeadScore) : undefined,
        targetCategory: form.targetCategory || undefined,
        templateId: form.templateId || undefined,
        senderIdentity: form.senderIdentity || undefined,
        timezone: form.timezone,
      }
      const response = await campaignsService.create(activeOrgId, payload)
      const campaign = response?.data?.campaign
      if (form.leadIds.length) {
        await campaignsService.addRecipients(campaign.id, activeOrgId, form.leadIds)
      }
      setWizardOpen(false)
      setNotice('Campaign created. Review and approve it before scheduling.')
      await loadCampaigns()
      if (campaign) openDetail(campaign.id)
    } catch (createError) {
      setError(createError?.message || 'Unable to create campaign.')
    } finally {
      setSaving(false)
    }
  }

  async function openDetail(id) {
    if (!activeOrgId) return
    setDetailLoading(true)
    setError('')
    try {
      const response = await campaignsService.get(id, activeOrgId)
      setSelectedCampaign(response?.data?.campaign ?? null)
      const previewResponse = await campaignsService.preview(id, activeOrgId)
      setPreview(previewResponse?.data ?? null)
    } catch (detailError) {
      setError(detailError?.message || 'Unable to load campaign.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function runAction(action) {
    if (!selectedCampaign || !activeOrgId) return
    setSaving(true)
    setError('')
    try {
      let response
      if (action === 'approve') response = await campaignsService.approve(selectedCampaign.id, activeOrgId)
      if (action === 'schedule') {
        response = await campaignsService.schedule(selectedCampaign.id, activeOrgId, {
          startDate: form.startDate || new Date().toISOString().slice(0, 10),
          startTime: form.startTime,
          timezone: form.timezone,
          sendingDays: form.sendingDays,
          dailyLimit: Number(form.dailyLimit) || 50,
          intervalMinutes: Number(form.intervalMinutes) || 5,
        })
      }
      if (action === 'pause') response = await campaignsService.pause(selectedCampaign.id, activeOrgId)
      if (action === 'resume') response = await campaignsService.resume(selectedCampaign.id, activeOrgId)
      if (action === 'cancel') response = await campaignsService.cancel(selectedCampaign.id, activeOrgId)
      if (response?.data?.campaign) setSelectedCampaign(response.data.campaign)
      setNotice('Campaign updated.')
      await loadCampaigns()
      await openDetail(selectedCampaign.id)
    } catch (actionError) {
      setError(actionError?.message || 'Unable to update campaign.')
    } finally {
      setSaving(false)
    }
  }

  async function removeRecipient(recipientId) {
    if (!selectedCampaign || !activeOrgId) return
    try {
      await campaignsService.removeRecipient(selectedCampaign.id, recipientId, activeOrgId)
      await openDetail(selectedCampaign.id)
    } catch (removeError) {
      setError(removeError?.message || 'Unable to remove recipient.')
    }
  }

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (form.targetIndustry && !(lead.industry || '').toLowerCase().includes(form.targetIndustry.toLowerCase())) return false
      if (form.targetLocation && !(lead.country || '').toLowerCase().includes(form.targetLocation.toLowerCase())) return false
      return true
    })
  }, [leads, form.targetIndustry, form.targetLocation])

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Campaigns" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Outreach"
        title="Campaign management"
        description="Organize leads and email drafts into reviewable campaigns. Campaigns never send email automatically."
        actions={<Button variant="primary" size="sm" onClick={() => setWizardOpen(true)}>New campaign</Button>}
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <Input placeholder="Search campaigns..." value={search} onChange={(event) => setSearch(event.target.value)} style={{ maxWidth: 260 }} />
        <Select hideLabel label="Status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} options={STATUS_OPTIONS} style={{ maxWidth: 200 }} />
      </div>

      {loading ? (
        <LoadingSkeleton height={240} />
      ) : campaigns.length === 0 ? (
        <EmptyState title="No campaigns" description="Create a campaign to organize outreach." />
      ) : (
        <div className="verification-history">
          {campaigns.map((campaign) => (
            <article key={campaign.id} className="verification-history__row">
              <div className="verification-history__main">
                <strong>{campaign.name}</strong>
                <Badge tone="brand">{campaign.status}</Badge>
                <span className="scoring-muted">{campaign.type}</span>
              </div>
              <div className="verification-history__meta">
                <span>Recipients: {campaign._count?.recipients ?? 0}</span>
                <span>Template: {campaign.template?.name || 'None'}</span>
                <span>Timezone: {campaign.timezone}</span>
              </div>
              <div className="verification-actions">
                <Button variant="ghost" size="sm" onClick={() => openDetail(campaign.id)}>View</Button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={wizardOpen} onClose={() => setWizardOpen(false)} title={`Campaign wizard - step ${step} of 5`} size="lg">
        <div className="scoring-dialog">
          {step === 1 ? (
            <>
              <Input label="Campaign name" value={form.name} onChange={(event) => updateForm('name', event.target.value)} />
              <Input label="Description" value={form.description} onChange={(event) => updateForm('description', event.target.value)} />
              <Input label="Objective" value={form.objective} onChange={(event) => updateForm('objective', event.target.value)} />
              <Select label="Campaign type" value={form.type} onChange={(event) => updateForm('type', event.target.value)} options={CAMPAIGN_TYPE_OPTIONS} />
              <Input label="Target industry" value={form.targetIndustry} onChange={(event) => updateForm('targetIndustry', event.target.value)} />
              <Input label="Target location" value={form.targetLocation} onChange={(event) => updateForm('targetLocation', event.target.value)} />
              <Input label="Minimum score" value={form.minLeadScore} onChange={(event) => updateForm('minLeadScore', event.target.value)} />
              <Input label="Maximum score" value={form.maxLeadScore} onChange={(event) => updateForm('maxLeadScore', event.target.value)} />
              <Select label="Target category" value={form.targetCategory} onChange={(event) => updateForm('targetCategory', event.target.value)} options={[{ value: '', label: 'Any' }, { value: 'HOT', label: 'Hot' }, { value: 'HIGH_POTENTIAL', label: 'High potential' }, { value: 'MEDIUM_POTENTIAL', label: 'Medium potential' }, { value: 'LOW_POTENTIAL', label: 'Low potential' }, { value: 'POOR_FIT', label: 'Poor fit' }]} />
              <Select label="Email template" value={form.templateId} onChange={(event) => updateForm('templateId', event.target.value)} options={[{ value: '', label: 'None' }, ...templates.map((template) => ({ value: template.id, label: template.name }))]} />
              <Input label="Sender identity" value={form.senderIdentity} onChange={(event) => updateForm('senderIdentity', event.target.value)} />
              <Input label="Timezone" value={form.timezone} onChange={(event) => updateForm('timezone', event.target.value)} />
            </>
          ) : null}

          {step === 2 ? (
            <>
              <p className="scoring-muted">Select leads for this campaign. Filters are applied to the loaded leads.</p>
              <div className="verification-history" style={{ maxHeight: 320, overflowY: 'auto' }}>
                {filteredLeads.map((lead) => (
                  <label key={lead.id} className="verification-history__row" style={{ cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.leadIds.includes(lead.id)} onChange={() => toggleLead(lead.id)} />
                    <span>{lead.firstName} {lead.lastName} - {lead.companyName}</span>
                    <span className="scoring-muted">{lead.email || 'no email'}</span>
                  </label>
                ))}
              </div>
              <p className="scoring-muted">{form.leadIds.length} selected</p>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <p className="scoring-muted">Choose the email template in step 1. Templates are created in Email Studio.</p>
              <Select label="Email template" value={form.templateId} onChange={(event) => updateForm('templateId', event.target.value)} options={[{ value: '', label: 'None' }, ...templates.map((template) => ({ value: template.id, label: template.name }))]} />
            </>
          ) : null}

          {step === 4 ? (
            <>
              <Input label="Start date" type="date" value={form.startDate} onChange={(event) => updateForm('startDate', event.target.value)} />
              <Input label="Start time" value={form.startTime} onChange={(event) => updateForm('startTime', event.target.value)} />
              <div>
                <p className="scoring-muted">Sending days</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {DAY_OPTIONS.map((day) => (
                    <label key={day}>
                      <input type="checkbox" checked={form.sendingDays.includes(day)} onChange={() => toggleDay(day)} /> {day}
                    </label>
                  ))}
                </div>
              </div>
              <Input label="Daily limit" value={form.dailyLimit} onChange={(event) => updateForm('dailyLimit', event.target.value)} />
              <Input label="Interval minutes" value={form.intervalMinutes} onChange={(event) => updateForm('intervalMinutes', event.target.value)} />
            </>
          ) : null}

          {step === 5 ? (
            <>
              <p><strong>Name:</strong> {form.name}</p>
              <p><strong>Type:</strong> {form.type}</p>
              <p><strong>Recipients:</strong> {form.leadIds.length}</p>
              <p><strong>Template:</strong> {templates.find((template) => template.id === form.templateId)?.name || 'None'}</p>
              <p><strong>Schedule:</strong> {form.startDate || 'Not scheduled'} {form.startTime}</p>
              <p className="scoring-muted">Campaigns are created as drafts. Approval and scheduling are separate, explicit actions.</p>
            </>
          ) : null}

          <div className="scoring-dialog__actions">
            {step > 1 ? <Button variant="ghost" size="sm" onClick={() => setStep((value) => value - 1)}>Back</Button> : null}
            {step < 5 ? <Button variant="primary" size="sm" onClick={() => setStep((value) => value + 1)} disabled={step === 1 && !form.name}>Next</Button> : null}
            {step === 5 ? <Button variant="primary" size="sm" loading={saving} onClick={createCampaign} disabled={!form.name}>Create campaign</Button> : null}
          </div>
        </div>
      </Modal>

      <Modal open={Boolean(selectedCampaign)} onClose={() => { setSelectedCampaign(null); setPreview(null) }} title={selectedCampaign?.name || 'Campaign'} size="lg">
        {detailLoading ? <LoadingSkeleton height={240} /> : null}
        {selectedCampaign ? (
          <div className="scoring-dialog">
            <p><strong>Status:</strong> {selectedCampaign.status}</p>
            <p><strong>Type:</strong> {selectedCampaign.type}</p>
            <p><strong>Timezone:</strong> {selectedCampaign.timezone}</p>
            <p><strong>Recipients:</strong> {selectedCampaign.recipients?.length ?? 0}</p>
            {preview ? (
              <p className="scoring-muted">
                Ready: {preview.readyCount} · Excluded: {preview.excludedCount}
              </p>
            ) : null}

            <div className="verification-history" style={{ maxHeight: 260, overflowY: 'auto' }}>
              {(selectedCampaign.recipients || []).map((recipient) => (
                <div key={recipient.id} className="verification-history__row">
                  <span>{recipient.lead?.firstName} {recipient.lead?.lastName} - {recipient.lead?.companyName}</span>
                  <span className="scoring-muted">{recipient.lead?.email || 'no email'}</span>
                  <Badge tone={recipient.status === 'READY' ? 'info' : 'warning'}>{recipient.status}</Badge>
                  <Button variant="ghost" size="sm" onClick={() => removeRecipient(recipient.id)}>Remove</Button>
                </div>
              ))}
            </div>

            <div className="scoring-dialog__actions">
              {selectedCampaign.status === 'DRAFT' || selectedCampaign.status === 'READY_FOR_REVIEW' ? (
                <Button variant="primary" size="sm" loading={saving} onClick={() => runAction('approve')}>Approve</Button>
              ) : null}
              {selectedCampaign.status === 'APPROVED' ? (
                <Button variant="primary" size="sm" loading={saving} onClick={() => runAction('schedule')}>Schedule</Button>
              ) : null}
              {selectedCampaign.status === 'SCHEDULED' || selectedCampaign.status === 'RUNNING' ? (
                <Button variant="secondary" size="sm" loading={saving} onClick={() => runAction('pause')}>Pause</Button>
              ) : null}
              {selectedCampaign.status === 'PAUSED' ? (
                <Button variant="secondary" size="sm" loading={saving} onClick={() => runAction('resume')}>Resume</Button>
              ) : null}
              {!['COMPLETED', 'CANCELLED'].includes(selectedCampaign.status) ? (
                <Button variant="danger" size="sm" loading={saving} onClick={() => runAction('cancel')}>Cancel</Button>
              ) : null}
            </div>

            <div>
              <h3>Activity</h3>
              <ul className="verification-history">
                {(selectedCampaign.activities || []).map((activity) => (
                  <li key={activity.id} className="verification-history__row">
                    <strong>{activity.action}</strong>
                    <span className="scoring-muted">{activity.description}</span>
                    <span className="scoring-muted">{new Date(activity.createdAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}

export default CampaignsPage
