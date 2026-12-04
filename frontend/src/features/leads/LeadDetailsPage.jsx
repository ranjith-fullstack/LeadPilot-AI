import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Badge } from '../../components/common/Badge'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { LeadEnrichmentPanel } from '../enrichment/components/LeadEnrichmentPanel'
import { LeadScoringPanel } from '../scoring/components/LeadScoringPanel'
import { LeadVerificationPanel } from '../verification/components/LeadVerificationPanel'
import { leadsService } from './services/leadsService'

const TABS = ['overview', 'enrichment', 'verification', 'scoring']

export function LeadDetailsPage() {
  const { id } = useParams()
  const { activeOrgId } = useOrganization()
  const [searchParams, setSearchParams] = useSearchParams()
  const [lead, setLead] = useState(null)
  const [notes, setNotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [noteText, setNoteText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const requestedTab = searchParams.get('tab')
  const tab = TABS.includes(requestedTab) ? requestedTab : 'overview'

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await leadsService.get(id)
      setLead(res?.data?.lead)
      const n = await leadsService.listNotes(id)
      setNotes(n?.data ?? [])
    } catch (e) {
      setError(e?.message || 'Unable to load lead.')
    } finally {
      setLoading(false)
    }
  }

  async function refreshLead() {
    try {
      const res = await leadsService.get(id)
      setLead(res?.data?.lead)
    } catch {
      // The enrichment panel already shows its own error if the refresh fails.
    }
  }

  function switchTab(next) {
    const params = new URLSearchParams(searchParams)
    if (next === 'overview') params.delete('tab')
    else params.set('tab', next)
    setSearchParams(params, { replace: true })
  }

  useEffect(() => { load() }, [id])

  async function handleAddNote(e) {
    e.preventDefault()
    if (!noteText.trim()) return
    setSubmitting(true)
    try {
      await leadsService.createNote(id, noteText)
      setNoteText('')
      await load()
    } catch (e) {
      setError(e?.message || 'Unable to add note.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) return <LoadingSkeleton height={240} />
  if (error) return <p className="auth-form__error" role="alert">{error}</p>
  if (!lead) return <p>Lead not found.</p>

  return (
    <div className="page">
      <PageHeader
        eyebrow="CRM"
        title={[lead.firstName, lead.lastName].filter(Boolean).join(' ') || lead.fullName || lead.companyName}
        description={lead.companyName}
      />
      <nav className="lead-tabs" aria-label="Lead sections">
        <button
          type="button"
          className={`lead-tabs__tab ${tab === 'overview' ? 'is-active' : ''}`}
          onClick={() => switchTab('overview')}
          aria-current={tab === 'overview' ? 'page' : undefined}
        >
          Overview
        </button>
        <button
          type="button"
          className={`lead-tabs__tab ${tab === 'enrichment' ? 'is-active' : ''}`}
          onClick={() => switchTab('enrichment')}
          aria-current={tab === 'enrichment' ? 'page' : undefined}
        >
          Enrichment
        </button>
        <button
          type="button"
          className={`lead-tabs__tab ${tab === 'verification' ? 'is-active' : ''}`}
          onClick={() => switchTab('verification')}
          aria-current={tab === 'verification' ? 'page' : undefined}
        >
          Verification
        </button>
        <button
          type="button"
          className={`lead-tabs__tab ${tab === 'scoring' ? 'is-active' : ''}`}
          onClick={() => switchTab('scoring')}
          aria-current={tab === 'scoring' ? 'page' : undefined}
        >
          Scoring
        </button>
      </nav>

      {tab === 'overview' ? (
        <>
          <div className="card" style={{ padding: 20 }}>
            <p><strong>Email:</strong> {lead.email || '—'}</p>
            <p><strong>Phone:</strong> {lead.phone || '—'}</p>
            <p><strong>Industry:</strong> {lead.industry || '—'}</p>
            <p><strong>Status:</strong> <Badge tone="brand">{lead.status}</Badge></p>
            <p><strong>Source:</strong> {lead.source || '—'}</p>
            <p><strong>Owner:</strong> {lead.owner ? `${lead.owner.firstName} ${lead.owner.lastName}` : '—'}</p>
          </div>

          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ marginTop: 0 }}>Notes</h3>
            <form onSubmit={handleAddNote} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <Input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add a note..." style={{ flex: 1 }} />
              <Button type="submit" variant="primary" loading={submitting}>Add</Button>
            </form>
            {notes.length === 0 ? (
              <p style={{ color: 'var(--color-text-muted)' }}>No notes yet.</p>
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {notes.map((n) => (
                  <li key={n.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--color-divider)' }}>
                    <p style={{ margin: 0 }}>{n.content}</p>
                    <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
                      {n.author ? `${n.author.firstName} ${n.author.lastName}` : 'Unknown'} · {new Date(n.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : tab === 'enrichment' ? (
        <LeadEnrichmentPanel
          lead={lead}
          organizationId={activeOrgId}
          onLeadUpdated={refreshLead}
        />
      ) : tab === 'scoring' ? (
        <LeadScoringPanel lead={lead} organizationId={activeOrgId} />
      ) : (
        <LeadVerificationPanel lead={lead} organizationId={activeOrgId} />
      )}
    </div>
  )
}
