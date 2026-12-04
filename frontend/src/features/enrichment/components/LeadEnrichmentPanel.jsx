import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { History, Lightbulb } from 'lucide-react'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { isTerminalEnrichmentStatus, useEnrichmentJob } from '../hooks/useEnrichmentJob'
import { enrichmentService } from '../services/enrichmentService'
import { EnrichmentActionPanel } from './EnrichmentActionPanel'
import { EnrichmentHistory } from './EnrichmentHistory'
import { EnrichmentJobStatus } from './EnrichmentJobStatus'
import { EnrichmentSuggestionList } from './EnrichmentSuggestionList'
import { EnrichmentSummary } from './EnrichmentSummary'
import { WebsiteSnapshot } from './WebsiteSnapshot'

const DEFAULT_FIELDS = ['WEBSITE_METADATA', 'COMPANY_DESCRIPTION', 'PUBLIC_CONTACT']

/**
 * Complete enrichment workspace for one lead: start a job, watch it, review each
 * suggestion with its provenance, accept/reject in bulk, and inspect the audit
 * trail. All state is server-backed; the panel never invents a field value.
 */
export function LeadEnrichmentPanel({ lead, organizationId, onLeadUpdated }) {
  const [snapshot, setSnapshot] = useState(null)
  const [suggestions, setSuggestions] = useState([])
  const [history, setHistory] = useState([])
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [fields, setFields] = useState(DEFAULT_FIELDS)
  const [website, setWebsite] = useState('')
  const [jobId, setJobId] = useState(null)
  const [starting, setStarting] = useState(false)
  const [busy, setBusy] = useState(null)
  const [bulkBusy, setBulkBusy] = useState(false)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [jobHasFinished, setJobHasFinished] = useState(false)
  const mountedRef = useRef(true)
  const settledJobRef = useRef(null)

  const { job, loading: jobLoading, error: jobError } = useEnrichmentJob(jobId, organizationId)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadData = useCallback(async () => {
    if (!lead?.id || !organizationId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setLoadError('')
    try {
      const [historyResponse, suggestionsResponse] = await Promise.all([
        enrichmentService.getHistory(lead.id, organizationId),
        enrichmentService.getSuggestions(lead.id, organizationId),
      ])
      if (!mountedRef.current) return
      const historyData = historyResponse?.data ?? {}
      setHistory(historyData.items ?? [])
      setSnapshot(historyData.snapshot ?? null)
      setJobs(historyData.jobs ?? [])
      setSuggestions(suggestionsResponse?.data?.items ?? [])
      setSelectedIds(new Set())
    } catch (loadFailure) {
      if (mountedRef.current) {
        setLoadError(loadFailure?.message || 'Unable to load enrichment data.')
      }
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [lead?.id, organizationId])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    setWebsite(lead?.website || lead?.domain || '')
    setFields(DEFAULT_FIELDS)
    setJobId(null)
    setJobHasFinished(false)
    settledJobRef.current = null
    setNotice('')
    setActionError('')
    setBusy(null)
    setSelectedIds(new Set())
  }, [lead?.id, lead?.website, lead?.domain])

  // When a job reaches a terminal state, reload persisted suggestions and the
  // snapshot once. Polling itself stops inside useEnrichmentJob.
  useEffect(() => {
    if (!job || !isTerminalEnrichmentStatus(job.status)) return
    if (settledJobRef.current === job.id) return
    settledJobRef.current = job.id

    if (job.status === 'COMPLETED' || job.status === 'PARTIALLY_COMPLETED') {
      setJobHasFinished(true)
      setNotice(
        job.status === 'PARTIALLY_COMPLETED'
          ? 'Enrichment finished with a partial result. Only explicitly published values were collected.'
          : 'Enrichment finished. Review the suggestions below before accepting anything.',
      )
      loadData()
    } else {
      setActionError(job.errorMessage || 'Enrichment failed. Existing lead data was not changed.')
      loadData()
    }
  }, [job, loadData])

  const running = Boolean(job && (job.status === 'QUEUED' || job.status === 'RUNNING'))
  const retryable = Boolean(jobHasFinished && job && ['FAILED', 'CANCELLED'].includes(job.status))

  const startEnrichment = useCallback(async () => {
    if (!lead?.id || !organizationId) return
    setStarting(true)
    setActionError('')
    setNotice('')
    try {
      const response = await enrichmentService.start(lead.id, organizationId, {
        fields,
        website: website.trim() || undefined,
      })
      const createdJobId = response?.data?.jobId ?? null
      setJobId(createdJobId)
      setJobHasFinished(false)
      settledJobRef.current = null
      setNotice('Enrichment queued. The website is validated before any request is sent.')
    } catch (startFailure) {
      setActionError(startFailure?.message || 'Unable to start enrichment.')
    } finally {
      if (mountedRef.current) setStarting(false)
    }
  }, [lead?.id, organizationId, fields, website])

  function toggleField(value) {
    setFields((current) =>
      current.includes(value) ? current.filter((field) => field !== value) : [...current, value],
    )
  }

  function toggleSelected(recordId) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(recordId)) next.delete(recordId)
      else next.add(recordId)
      return next
    })
  }

  function toggleAll(checked) {
    setSelectedIds(checked ? new Set(suggestions.map((suggestion) => suggestion.id)) : new Set())
  }

  async function decide(record, action) {
    if (!organizationId) return
    setBusy({ id: record.id, action })
    setActionError('')
    setNotice('')
    try {
      if (action === 'accept') {
        await enrichmentService.accept(record.id, organizationId)
        setNotice(`${record.fieldName} was accepted and the lead was updated.`)
        if (onLeadUpdated) await onLeadUpdated()
      } else {
        await enrichmentService.reject(record.id, organizationId)
        setNotice(`${record.fieldName} was rejected. The existing lead value is unchanged.`)
      }
      await loadData()
    } catch (decisionFailure) {
      setActionError(decisionFailure?.message || 'Unable to record the decision.')
    } finally {
      if (mountedRef.current) setBusy(null)
    }
  }

  async function bulkAccept(recordIds) {
    if (!organizationId || recordIds.length === 0) return
    setBulkBusy(true)
    setActionError('')
    setNotice('')
    try {
      const response = await enrichmentService.bulkAccept(organizationId, recordIds)
      const accepted = response?.data?.accepted ?? 0
      const failed = response?.data?.failed ?? 0
      setNotice(
        failed > 0
          ? `${accepted} suggestion${accepted === 1 ? '' : 's'} accepted, ${failed} failed. Review the remaining items.`
          : `${accepted} suggestion${accepted === 1 ? '' : 's'} accepted and applied to the lead.`,
      )
      await loadData()
      if (accepted > 0 && onLeadUpdated) await onLeadUpdated()
    } catch (bulkFailure) {
      setActionError(bulkFailure?.message || 'Unable to accept the selected suggestions.')
    } finally {
      if (mountedRef.current) setBulkBusy(false)
    }
  }

  const websiteHint = useMemo(() => {
    if (lead?.website || lead?.domain) return ''
    return 'This lead has no website on file. Enter the company website or domain to run enrichment.'
  }, [lead?.website, lead?.domain])

  if (loading && history.length === 0 && suggestions.length === 0) {
    return <LoadingSkeleton height={280} />
  }

  return (
    <div className="enrichment-panel">
      {loadError ? (
        <p className="auth-form__error" role="alert">
          {loadError}
        </p>
      ) : null}

      <EnrichmentSummary
        suggestions={suggestions}
        history={history}
        snapshot={snapshot}
        jobs={jobs}
      />

      <div className="enrichment-panel__grid">
        <EnrichmentActionPanel
          website={website}
          onWebsiteChange={setWebsite}
          fields={fields}
          onToggleField={toggleField}
          onStart={startEnrichment}
          onRetry={startEnrichment}
          busy={starting || running}
          job={job}
          notice={websiteHint || notice}
          error={actionError}
        />

        <div className="enrichment-panel__side">
          <EnrichmentJobStatus job={job} loading={jobLoading} error={jobError} />
          {running ? (
            <p className="enrichment-muted" role="status">
              Checking the company website. Results are saved as suggestions, not applied to the lead.
            </p>
          ) : null}
          {retryable ? (
            <p className="enrichment-muted">
              The previous run did not complete. A retry creates a new job and leaves the lead untouched.
            </p>
          ) : null}
          <WebsiteSnapshot snapshot={snapshot} />
        </div>
      </div>

      <section className="card enrichment-card" aria-label="Suggested changes">
        <div className="enrichment-card__head">
          <div>
            <h3>
              <Lightbulb size={17} aria-hidden="true" /> Suggested changes
            </h3>
            <p className="enrichment-muted">
              Suggestions never overwrite the lead automatically. Accepting a value records the decision and updates
              the lead in one transaction.
            </p>
          </div>
        </div>
        <EnrichmentSuggestionList
          suggestions={suggestions}
          selectedIds={selectedIds}
          onToggle={toggleSelected}
          onToggleAll={toggleAll}
          onAccept={(record) => decide(record, 'accept')}
          onReject={(record) => decide(record, 'reject')}
          onBulkAccept={bulkAccept}
          busyRecordId={busy?.id ?? null}
          busyAction={busy?.action ?? null}
          bulkBusy={bulkBusy}
        />
      </section>

      <section className="card enrichment-card" aria-label="Enrichment history">
        <div className="enrichment-card__head">
          <div>
            <h3>
              <History size={17} aria-hidden="true" /> Enrichment history
            </h3>
            <p className="enrichment-muted">
              Every collected value and review decision, including rejected suggestions.
            </p>
          </div>
        </div>
        <EnrichmentHistory records={history} />
      </section>
    </div>
  )
}

export default LeadEnrichmentPanel
