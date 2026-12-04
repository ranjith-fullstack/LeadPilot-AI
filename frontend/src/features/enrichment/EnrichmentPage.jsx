import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { useOrganization } from '../../context/OrganizationContext'
import { leadsService } from '../leads/services/leadsService'
import { LeadEnrichmentPanel } from './components/LeadEnrichmentPanel'

/**
 * Organization-level entry point for enrichment. It lists real leads from the
 * CRM and opens the same review workspace that is available on a lead detail
 * page. No sample companies or fabricated enrichment values are shown.
 */
export function EnrichmentPage() {
  const { activeOrgId } = useOrganization()
  const [searchParams, setSearchParams] = useSearchParams()
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const selectedId = searchParams.get('leadId') || ''

  useEffect(() => {
    let mounted = true
    if (!activeOrgId) {
      setLeads([])
      setLoading(false)
      return undefined
    }
    setLoading(true)
    setError('')
    leadsService
      .list(activeOrgId, { limit: 100, page: 1, sortBy: 'updatedAt', sortOrder: 'desc' })
      .then((response) => {
        if (!mounted) return
        setLeads(response?.data?.items ?? [])
      })
      .catch((loadError) => {
        if (mounted) setError(loadError?.message || 'Unable to load leads.')
      })
      .finally(() => {
        if (mounted) setLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [activeOrgId])

  const selectedLead = useMemo(
    () => leads.find((lead) => lead.id === selectedId) || null,
    [leads, selectedId],
  )

  function selectLead(value) {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('leadId', value)
    else next.delete('leadId')
    setSearchParams(next, { replace: true })
  }

  const options = leads.map((lead) => ({
    value: lead.id,
    label: `${lead.companyName}${lead.website ? '' : ' — no website on file'}`,
  }))

  return (
    <div className="page">
      <PageHeader
        eyebrow="Intelligence"
        title="Company enrichment"
        description="Collect public website intelligence and review every suggested field before it changes a lead."
        actions={
          <Link className="link" to="/leads">
            Open leads
          </Link>
        }
      />

      <section className="card enrichment-card" aria-label="Choose a lead">
        <Select
          label="Lead to enrich"
          value={selectedId}
          onChange={(event) => selectLead(event.target.value)}
          options={options}
          placeholder="Select a lead"
          hint="Only leads in the active organization are listed."
          disabled={loading || leads.length === 0}
        />
        {!activeOrgId ? (
          <p className="enrichment-muted">Select or create an organization to use enrichment.</p>
        ) : null}
        {error ? (
          <p className="auth-form__error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {loading ? <LoadingSkeleton height={240} /> : null}

      {!loading && leads.length === 0 && activeOrgId ? (
        <EmptyState
          icon={Sparkles}
          title="No leads to enrich yet"
          description="Create or discover a lead first, then return here to collect public website intelligence."
          action={
            <Link className="link" to="/leads/new">
              Create a lead
            </Link>
          }
        />
      ) : null}

      {!loading && !selectedLead && leads.length > 0 ? (
        <EmptyState
          icon={Sparkles}
          title="Choose a lead to review"
          description="Enrichment runs against the company website on the selected lead. Every collected value is shown as a suggestion with its source."
        />
      ) : null}

      {selectedLead ? (
        <LeadEnrichmentPanel
          key={selectedLead.id}
          lead={selectedLead}
          organizationId={activeOrgId}
        />
      ) : null}
    </div>
  )
}

export default EnrichmentPage
