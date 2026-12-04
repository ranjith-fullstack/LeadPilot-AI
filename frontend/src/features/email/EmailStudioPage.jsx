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
import { aiEmailService } from './services/aiEmailService'

const EMAIL_TYPE_OPTIONS = [
  { value: 'WEBSITE_DEVELOPMENT', label: 'Website development' },
  { value: 'WEBSITE_REDESIGN', label: 'Website redesign' },
  { value: 'SEO', label: 'SEO' },
  { value: 'AI_AUTOMATION', label: 'AI automation' },
  { value: 'CRM_AUTOMATION', label: 'CRM automation' },
  { value: 'GENERAL_INTRODUCTION', label: 'General introduction' },
  { value: 'FOLLOW_UP', label: 'Follow-up' },
  { value: 'CUSTOM', label: 'Custom outreach' },
]

const TONE_OPTIONS = [
  { value: 'PROFESSIONAL', label: 'Professional' },
  { value: 'FRIENDLY', label: 'Friendly' },
  { value: 'CONSULTATIVE', label: 'Consultative' },
]

const LENGTH_OPTIONS = [
  { value: 'SHORT', label: 'Short' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'DETAILED', label: 'Detailed' },
]

const CTA_OPTIONS = [
  { value: 'reply', label: 'Reply' },
  { value: 'call', label: 'Call' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'link', label: 'Link' },
]

const VARIATION_LABELS = {
  DIRECT_CONCISE: 'Direct and concise',
  PERSONALIZED_CONSULTATIVE: 'Personalized and consultative',
  FRIENDLY_CONVERSATIONAL: 'Friendly and conversational',
}

export function EmailStudioPage() {
  const { activeOrgId } = useOrganization()
  const [leads, setLeads] = useState([])
  const [selectedLeadId, setSelectedLeadId] = useState('')
  const [drafts, setDrafts] = useState([])
  const [selectedDraftId, setSelectedDraftId] = useState('')
  const [variations, setVariations] = useState([])
  const [activeVariation, setActiveVariation] = useState('DIRECT_CONCISE')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [controls, setControls] = useState({
    emailType: 'GENERAL_INTRODUCTION',
    tone: 'PROFESSIONAL',
    length: 'MEDIUM',
    language: 'English',
    serviceOffering: '',
    ctaStyle: 'reply',
    senderIdentity: '',
    customInstructions: '',
    campaignObjective: '',
    useAi: false,
  })
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [templateSaving, setTemplateSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [previewOpen, setPreviewOpen] = useState(false)
  const [templateOpen, setTemplateOpen] = useState(false)
  const [templateName, setTemplateName] = useState('')

  const selectedLead = useMemo(() => leads.find((lead) => lead.id === selectedLeadId) || null, [leads, selectedLeadId])
  const selectedDraft = useMemo(() => drafts.find((draft) => draft.id === selectedDraftId) || null, [drafts, selectedDraftId])

  const loadLeads = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await leadsService.list(activeOrgId, { page: 1, limit: 100 })
      setLeads(response?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load leads.')
    }
  }, [activeOrgId])

  const loadDrafts = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await aiEmailService.listDrafts(activeOrgId, { leadId: selectedLeadId || undefined, limit: 50 })
      const items = response?.data?.items ?? []
      setDrafts(items)
      if (items.length && !selectedDraftId) setSelectedDraftId(items[0].id)
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load drafts.')
    }
  }, [activeOrgId, selectedLeadId, selectedDraftId])

  const loadTemplates = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await aiEmailService.listTemplates(activeOrgId, { limit: 50 })
      setTemplates(response?.data?.items ?? [])
    } catch {
      setTemplates([])
    }
  }, [activeOrgId])

  const loadSettings = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await aiEmailService.getSettings(activeOrgId)
      const settings = response?.data?.settings
      if (settings) {
        setControls((current) => ({
          ...current,
          tone: settings.defaultTone || current.tone,
          length: settings.defaultLength || current.length,
          language: settings.defaultLanguage || current.language,
          emailType: settings.defaultServiceType || current.emailType,
          ctaStyle: settings.defaultCtaStyle || current.ctaStyle,
          senderIdentity: settings.senderIdentity || current.senderIdentity,
          customInstructions: settings.customInstructions || current.customInstructions,
        }))
      }
    } catch {
      // Settings are optional.
    }
  }, [activeOrgId])

  useEffect(() => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    Promise.all([loadLeads(), loadSettings(), loadTemplates()])
      .finally(() => setLoading(false))
  }, [activeOrgId, loadLeads, loadSettings, loadTemplates])

  useEffect(() => {
    if (activeOrgId) loadDrafts()
  }, [activeOrgId, selectedLeadId, loadDrafts])

  function updateControl(key, value) {
    setControls((current) => ({ ...current, [key]: value }))
  }

  async function generate() {
    if (!activeOrgId) return
    setGenerating(true)
    setError('')
    setNotice('')
    try {
      const response = await aiEmailService.generate(activeOrgId, {
        leadId: selectedLeadId || null,
        ...controls,
      })
      const data = response?.data ?? {}
      setVariations(data.variations ?? [])
      setDrafts(data.drafts ?? [])
      if (data.drafts?.length) setSelectedDraftId(data.drafts[0].id)
      const first = data.variations?.[0]
      if (first) {
        setActiveVariation(first.variationType)
        setSubject(first.subject)
        setBody(first.body)
      }
      setNotice(`Generated ${data.variations?.length ?? 0} variations using ${data.method === 'AI_ASSISTED' ? 'Ollama' : 'rule-based fallback'}.`)
    } catch (generateError) {
      setError(generateError?.message || 'Unable to generate email.')
    } finally {
      setGenerating(false)
    }
  }

  function chooseVariation(type) {
    const variation = variations.find((item) => item.variationType === type)
    const draft = drafts.find((item) => item.variationType === type)
    setActiveVariation(type)
    if (variation) {
      setSubject(variation.subject)
      setBody(variation.body)
    }
    if (draft) setSelectedDraftId(draft.id)
  }

  async function saveDraft() {
    if (!selectedDraftId || !activeOrgId) return
    setSaving(true)
    setError('')
    try {
      const response = await aiEmailService.updateDraft(selectedDraftId, activeOrgId, {
        subject,
        body,
        status: 'DRAFT',
      })
      setNotice('Draft saved.')
      setDrafts((current) => current.map((draft) => (draft.id === selectedDraftId ? response?.data?.draft ?? draft : draft)))
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save draft.')
    } finally {
      setSaving(false)
    }
  }

  async function regenerate() {
    if (!selectedDraftId || !activeOrgId) return
    setGenerating(true)
    setError('')
    setNotice('')
    try {
      const response = await aiEmailService.regenerateDraft(selectedDraftId, activeOrgId, controls)
      const data = response?.data ?? {}
      setVariations(data.variations ?? [])
      setDrafts(data.drafts ?? [])
      if (data.drafts?.length) setSelectedDraftId(data.drafts[0].id)
      const first = data.variations?.[0]
      if (first) {
        setActiveVariation(first.variationType)
        setSubject(first.subject)
        setBody(first.body)
      }
      setNotice('Regenerated.')
    } catch (regenerateError) {
      setError(regenerateError?.message || 'Unable to regenerate.')
    } finally {
      setGenerating(false)
    }
  }

  async function saveAsTemplate() {
    if (!activeOrgId) return
    setTemplateSaving(true)
    setError('')
    try {
      await aiEmailService.createTemplate(activeOrgId, {
        name: templateName || `Template ${new Date().toLocaleDateString()}`,
        subject,
        body,
        tone: controls.tone,
        length: controls.length,
        language: controls.language,
        serviceType: controls.emailType,
        ctaStyle: controls.ctaStyle,
        senderIdentity: controls.senderIdentity || null,
      })
      setTemplateOpen(false)
      setTemplateName('')
      setNotice('Template saved.')
      await loadTemplates()
    } catch (templateError) {
      setError(templateError?.message || 'Unable to save template.')
    } finally {
      setTemplateSaving(false)
    }
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`)
      setNotice('Copied to clipboard.')
    } catch {
      setError('Clipboard is not available in this browser.')
    }
  }

  if (!activeOrgId) {
    return (
      <div className="page">
        <PageHeader title="Email Studio" description="Select an organization." />
      </div>
    )
  }

  if (loading) return <LoadingSkeleton height={320} />

  return (
    <div className="page">
      <PageHeader
        eyebrow="Outreach"
        title="AI Email Studio"
        description="Personalized outreach drafts with transparent, editable AI assistance. Emails are never sent automatically."
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <div className="email-studio-layout">
        <aside className="email-studio__lead" aria-label="Lead information">
          <h3>Lead</h3>
          <Select
            label="Lead"
            value={selectedLeadId}
            onChange={(event) => setSelectedLeadId(event.target.value)}
            options={[
              { value: '', label: 'No specific lead' },
              ...leads.map((lead) => ({
                value: lead.id,
                label: `${lead.firstName || ''} ${lead.lastName || ''}`.trim() || lead.companyName,
              })),
            ]}
          />
          {selectedLead ? (
            <div className="email-studio__lead-card">
              <p><strong>{selectedLead.companyName}</strong></p>
              <p>{selectedLead.industry || 'Industry unknown'}</p>
              <p>{selectedLead.website || 'No website'}</p>
              <p>{selectedLead.email || 'No email'}</p>
              <p>{selectedLead.companyDescription || 'No description'}</p>
            </div>
          ) : (
            <p className="scoring-muted">Select a lead to personalize the draft.</p>
          )}

          <h3>Drafts</h3>
          <Select
            label="Saved draft"
            value={selectedDraftId}
            onChange={(event) => {
              const draft = drafts.find((item) => item.id === event.target.value)
              setSelectedDraftId(event.target.value)
              if (draft) {
                setSubject(draft.subject)
                setBody(draft.body)
              }
            }}
            options={[
              { value: '', label: 'New draft' },
              ...drafts.map((draft) => ({ value: draft.id, label: draft.title || draft.subject })),
            ]}
          />

          <h3>Templates</h3>
          {templates.length === 0 ? (
            <p className="scoring-muted">No templates yet.</p>
          ) : (
            <ul className="email-studio__template-list">
              {templates.map((template) => (
                <li key={template.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSubject(template.subject)
                      setBody(template.body)
                      setNotice('Template loaded. Review before saving.')
                    }}
                  >
                    {template.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="email-studio__editor" aria-label="Email editor">
          <div className="email-studio__controls">
            <Select label="Email type" value={controls.emailType} onChange={(event) => updateControl('emailType', event.target.value)} options={EMAIL_TYPE_OPTIONS} />
            <Select label="Tone" value={controls.tone} onChange={(event) => updateControl('tone', event.target.value)} options={TONE_OPTIONS} />
            <Select label="Length" value={controls.length} onChange={(event) => updateControl('length', event.target.value)} options={LENGTH_OPTIONS} />
            <Input label="Language" value={controls.language} onChange={(event) => updateControl('language', event.target.value)} />
            <Input label="Service offering" value={controls.serviceOffering} onChange={(event) => updateControl('serviceOffering', event.target.value)} placeholder="Website development" />
            <Select label="CTA style" value={controls.ctaStyle} onChange={(event) => updateControl('ctaStyle', event.target.value)} options={CTA_OPTIONS} />
            <Input label="Sender identity" value={controls.senderIdentity} onChange={(event) => updateControl('senderIdentity', event.target.value)} />
            <Input label="Campaign objective" value={controls.campaignObjective} onChange={(event) => updateControl('campaignObjective', event.target.value)} />
            <label className="scoring-dialog__option">
              <input type="checkbox" checked={controls.useAi} onChange={(event) => updateControl('useAi', event.target.checked)} />
              <span><strong>Use Ollama</strong><small>Falls back to deterministic generation.</small></span>
            </label>
            <Input label="Custom instructions" value={controls.customInstructions} onChange={(event) => updateControl('customInstructions', event.target.value)} />
          </div>

          <div className="email-studio__actions">
            <Button variant="primary" size="sm" loading={generating} onClick={generate}>
              Generate 3 variations
            </Button>
            <Button variant="secondary" size="sm" loading={generating} onClick={regenerate} disabled={!selectedDraftId}>
              Regenerate
            </Button>
            <Button variant="secondary" size="sm" loading={saving} onClick={saveDraft} disabled={!selectedDraftId}>
              Save draft
            </Button>
            <Button variant="secondary" size="sm" onClick={copyEmail}>
              Copy
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPreviewOpen(true)}>
              Preview
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setTemplateOpen(true)}>
              Save as template
            </Button>
          </div>

          {variations.length ? (
            <div className="email-studio__variations" role="tablist" aria-label="Variations">
              {variations.map((variation) => (
                <button
                  key={variation.variationType}
                  type="button"
                  role="tab"
                  aria-selected={activeVariation === variation.variationType}
                  className={`email-studio__variation ${activeVariation === variation.variationType ? 'is-active' : ''}`}
                  onClick={() => chooseVariation(variation.variationType)}
                >
                  {VARIATION_LABELS[variation.variationType] || variation.variationType}
                </button>
              ))}
            </div>
          ) : null}

          <Input label="Subject" value={subject} onChange={(event) => setSubject(event.target.value)} />
          <textarea
            className="email-studio__body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={16}
            aria-label="Email body"
          />

          <div className="email-studio__counts">
            <span>{body.split(/\s+/).filter(Boolean).length} words</span>
            <span>{body.length} characters</span>
            <span>Mailbox existence is never confirmed; review before sending.</span>
          </div>
        </main>

        <aside className="email-studio__suggestions" aria-label="AI personalization suggestions">
          <h3>Personalization suggestions</h3>
          {variations.length === 0 ? (
            <p className="scoring-muted">Generate a draft to see variation notes.</p>
          ) : (
            <ul>
              {variations.map((variation) => (
                <li key={variation.variationType}>
                  <strong>{VARIATION_LABELS[variation.variationType]}</strong>
                  <p className="scoring-muted">{variation.subject}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="scoring-muted">
            Safety: website content is treated as untrusted data. Never send without human review.
          </p>
        </aside>
      </div>

      <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Email preview" size="lg">
        <div className="email-preview">
          <p><strong>Subject:</strong> {subject}</p>
          <pre>{body}</pre>
        </div>
      </Modal>

      <Modal open={templateOpen} onClose={() => setTemplateOpen(false)} title="Save as template" size="md">
        <div className="scoring-dialog">
          <Input label="Template name" value={templateName} onChange={(event) => setTemplateName(event.target.value)} />
          <div className="scoring-dialog__actions">
            <Button variant="ghost" size="sm" onClick={() => setTemplateOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" loading={templateSaving} onClick={saveAsTemplate}>Save</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default EmailStudioPage
