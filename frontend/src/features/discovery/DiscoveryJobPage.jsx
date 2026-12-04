import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, ExternalLink, X } from 'lucide-react'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { useOrganization } from '../../context/OrganizationContext'
import { DiscoveryStatusBadge } from './components/DiscoveryStatusBadge'
import { isTerminalJobStatus, useDiscoveryJob } from './hooks/useDiscoveryJob'
import { discoveryService } from './services/discoveryService'

const DUPLICATE_OPTIONS = [
  { value: '', label: 'All records' },
  { value: 'NEW', label: 'New' },
  { value: 'DUPLICATE', label: 'Possible duplicates' },
  { value: 'SAVED', label: 'Saved as lead' },
]

const SAVED_OPTIONS = [
  { value: '', label: 'Saved and unsaved' },
  { value: 'saved', label: 'Saved only' },
  { value: 'unsaved', label: 'Unsaved only' },
]

function formatDate(value) {
  if (!value) return 'Unavailable'
  return new Date(value).toLocaleString()
}

function displayValue(value) {
  if (value === null || value === undefined || value === '') return 'Unavailable'
  return String(value)
}

function DetailField({ label, children }) {
  return (
    <div className="discovery-detail__field">
      <span className="discovery-detail__label">{label}</span>
      <span className="discovery-detail__value">{children}</span>
    </div>
  )
}

export function DiscoveryJobPage() {
  const { jobId } = useParams()
  const { activeOrgId } = useOrganization()
  const { job, loading: jobLoading, error: jobError, reload: reloadJob } = useDiscoveryJob(jobId, activeOrgId)

  const [results, setResults] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 })
  const [resultsLoading, setResultsLoading] = useState(false)
  const [resultsError, setResultsError] = useState('')
  const [search, setSearch] = useState('')
  const [duplicateStatus, setDuplicateStatus] = useState('')
  const [savedStatus, setSavedStatus] = useState('')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [savingId, setSavingId] = useState(null)
  const [bulkSaving, setBulkSaving] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [notice, setNotice] = useState('')
  const [actionError, setActionError] = useState('')
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const loadResults = useCallback(async () => {
    if (!jobId || !activeOrgId) return
    setResultsError('')
    try {
      const response = await discoveryService.getResults(jobId, activeOrgId, {
        page,
        limit: 20,
        search: search || undefined,
        duplicateStatus: duplicateStatus || undefined,
        savedStatus: savedStatus || undefined,
      })
      if (!mountedRef.current) return
      setResults(response?.data?.items ?? [])
      setPagination(response?.data?.pagination ?? { page, limit: 20, total: 0, totalPages: 1 })
    } catch (loadError) {
      if (mountedRef.current) setResultsError(loadError?.message || 'Unable to load discovery results.')
    }
  }, [jobId, activeOrgId, page, search, duplicateStatus, savedStatus])

  useEffect(() => {
    let active = true
    let timer
    setResultsLoading(true)

    async function tick() {
      await loadResults()
      if (!active) return
      setResultsLoading(false)
      if (job && !isTerminalJobStatus(job.status)) {
        timer = window.setTimeout(tick, 2000)
      }
    }

    tick()

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [loadResults, job?.status])

  const terminal = job ? isTerminalJobStatus(job.status) : false
  const pageRows = results

  function toggleSelected(id) {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function togglePageSelection() {
    setSelectedIds((current) => {
      const next = new Set(current)
      const selectable = pageRows.filter((row) => !row.savedAsLeadId).map((row) => row.id)
      const allSelected = selectable.length > 0 && selectable.every((id) => next.has(id))
      selectable.forEach((id) => {
        if (allSelected) next.delete(id)
        else next.add(id)
      })
      return next
    })
  }

  async function handleSave(resultId) {
    setSavingId(resultId)
    setActionError('')
    setNotice('')
    try {
      const response = await discoveryService.saveAsLead(resultId, activeOrgId)
      const data = response?.data
      setNotice(
        data?.alreadySaved
          ? 'This result was already saved. No duplicate lead was created.'
          : data?.linkedToExisting
            ? 'Linked to an existing lead with matching details.'
            : 'Lead created from this discovery result.',
      )
      await loadResults()
      if (detail?.id === resultId) {
        const refreshed = await discoveryService.getResult(resultId, activeOrgId)
        if (mountedRef.current) setDetail(refreshed?.data?.result ?? null)
      }
    } catch (saveError) {
      setActionError(saveError?.message || 'Unable to save this result as a lead.')
    } finally {
      setSavingId(null)
    }
  }

  async function handleBulkSave() {
    if (selectedIds.size === 0) return
    setBulkSaving(true)
    setActionError('')
    setNotice('')
    try {
      const response = await discoveryService.bulkSave(activeOrgId, Array.from(selectedIds))
      const data = response?.data
      setNotice(
        `${data?.success ?? 0} lead${data?.success === 1 ? '' : 's'} created, ${data?.alreadySaved ?? 0} already saved, ${data?.failed ?? 0} failed.`,
      )
      setSelectedIds(new Set())
      await loadResults()
    } catch (saveError) {
      setActionError(saveError?.message || 'Bulk save failed.')
    } finally {
      setBulkSaving(false)
    }
  }

  async function handleCancel() {
    setCancelling(true)
    setActionError('')
    try {
      await discoveryService.cancelJob(jobId, activeOrgId)
      await reloadJob()
      await loadResults()
    } catch (cancelError) {
      setActionError(cancelError?.message || 'Unable to cancel this job.')
    } finally {
      setCancelling(false)
    }
  }

  async function openDetail(resultId) {
    setDetailLoading(true)
    setActionError('')
    try {
      const response = await discoveryService.getResult(resultId, activeOrgId)
      if (mountedRef.current) setDetail(response?.data?.result ?? null)
    } catch (detailError) {
      if (mountedRef.current) setActionError(detailError?.message || 'Unable to load result details.')
    } finally {
      if (mountedRef.current) setDetailLoading(false)
    }
  }

  const columns = [
    {
      key: 'select',
      header: 'Select',
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.businessName}`}
          checked={selectedIds.has(row.id)}
          disabled={Boolean(row.savedAsLeadId)}
          onChange={() => toggleSelected(row.id)}
        />
      ),
    },
    {
      key: 'businessName',
      header: 'Business',
      render: (row) => (
        <button type="button" className="discovery-link-button" onClick={() => openDetail(row.id)}>
          {row.businessName}
        </button>
      ),
    },
    {
      key: 'location',
      header: 'Location',
      render: (row) => [row.city, row.state, row.country].filter(Boolean).join(', ') || 'Unavailable',
    },
    { key: 'industry', header: 'Industry', render: (row) => row.industry || 'Unavailable' },
    {
      key: 'website',
      header: 'Website',
      render: (row) =>
        row.website ? (
          <a href={row.website} target="_blank" rel="noreferrer" className="discovery-link">
            {row.domain || row.website}
          </a>
        ) : (
          'Unavailable'
        ),
    },
    {
      key: 'contact',
      header: 'Public contact',
      render: (row) => (
        <span>
          {row.publicEmail || 'No email'}
          <br />
          <span className="discovery-muted">{row.publicPhone || 'No phone'}</span>
        </span>
      ),
    },
    {
      key: 'duplicateStatus',
      header: 'Dedupe',
      render: (row) => (
        <span>
          <Badge tone={row.duplicateStatus === 'DUPLICATE' ? 'warning' : row.duplicateStatus === 'SAVED' ? 'success' : 'neutral'}>
            {row.duplicateStatus}
          </Badge>
          {row.duplicateReason ? <span className="discovery-reason">{row.duplicateReason}</span> : null}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (row) =>
        row.savedAsLeadId ? (
          <Link to={`/leads/${row.savedAsLeadId}`}>
            <Button variant="ghost" size="sm">Open lead</Button>
          </Link>
        ) : (
          <Button
            variant="secondary"
            size="sm"
            loading={savingId === row.id}
            disabled={savingId === row.id}
            onClick={() => handleSave(row.id)}
          >
            Save lead
          </Button>
        ),
    },
  ]

  if (!activeOrgId) {
    return (
      <div className="page">
        <PageHeader title="Discovery job" description="Select an organization to view discovery results." />
      </div>
    )
  }

  if (jobLoading && !job) {
    return (
      <div className="page">
        <PageHeader title="Discovery job" description="Loading job progress..." />
        <LoadingSkeleton height={220} />
      </div>
    )
  }

  if (jobError && !job) {
    return (
      <div className="page">
        <PageHeader title="Discovery job" description="The job could not be loaded." />
        <p className="auth-form__error" role="alert">{jobError}</p>
        <Link to="/discovery"><Button variant="secondary">Back to discovery</Button></Link>
      </div>
    )
  }

  if (!job) {
    return (
      <div className="page">
        <PageHeader title="Discovery job" description="Job not found." />
        <EmptyState title="Job not found" description="This job does not exist or belongs to another organization." />
      </div>
    )
  }

  return (
    <div className="page discovery-job-page">
      <PageHeader
        eyebrow={`Discovery · ${job.provider}`}
        title={`Job ${job.id.slice(0, 8)}`}
        description="Progress updates automatically and stops when the job reaches a terminal status."
        actions={
          <div className="discovery-actions">
            <Link to="/discovery"><Button variant="ghost" leadingIcon={ArrowLeft}>New search</Button></Link>
            {!terminal ? (
              <Button variant="danger" loading={cancelling} onClick={handleCancel}>Cancel job</Button>
            ) : null}
          </div>
        }
        meta={
          <div className="discovery-meta">
            <DiscoveryStatusBadge status={job.status} />
            <span>Created {formatDate(job.createdAt)}</span>
            <span>Started {formatDate(job.startedAt)}</span>
            <span>Finished {formatDate(job.completedAt)}</span>
          </div>
        }
      />

      {job.status === 'FAILED' ? (
        <div className="discovery-alert discovery-alert--danger" role="alert">
          <strong>Discovery failed.</strong>
          <span>{job.errorMessage || 'The provider did not return a usable response.'}</span>
        </div>
      ) : null}
      {job.status === 'PARTIALLY_COMPLETED' && job.errorMessage ? (
        <div className="discovery-alert discovery-alert--warning" role="status">
          <strong>Partially completed.</strong>
          <span>{job.errorMessage}</span>
        </div>
      ) : null}
      {job.status === 'CANCELLED' ? (
        <div className="discovery-alert" role="status">
          <strong>Job cancelled.</strong>
          <span>Results collected before cancellation remain available below.</span>
        </div>
      ) : null}
      {notice ? <div className="discovery-alert discovery-alert--success" role="status">{notice}</div> : null}
      {actionError ? <p className="auth-form__error" role="alert">{actionError}</p> : null}

      <section className="discovery-stats" aria-label="Job progress">
        <div className="card discovery-stat">
          <span className="discovery-stat__label">Status</span>
          <span className="discovery-stat__value"><DiscoveryStatusBadge status={job.status} /></span>
        </div>
        <div className="card discovery-stat">
          <span className="discovery-stat__label">Found</span>
          <span className="discovery-stat__value">{job.totalResults}</span>
        </div>
        <div className="card discovery-stat">
          <span className="discovery-stat__label">Processed</span>
          <span className="discovery-stat__value">{job.processedResults}</span>
        </div>
        <div className="card discovery-stat">
          <span className="discovery-stat__label">Saved</span>
          <span className="discovery-stat__value">{job.savedResults}</span>
        </div>
        <div className="card discovery-stat">
          <span className="discovery-stat__label">Failed</span>
          <span className="discovery-stat__value">{job.failedResults}</span>
        </div>
      </section>

      {!terminal ? (
        <div className="discovery-progress" role="progressbar" aria-label="Discovery job running">
          <div className="discovery-progress__bar" />
        </div>
      ) : null}

      <section className="card discovery-results" aria-label="Discovery results">
        <div className="discovery-results__header">
          <div>
            <h2 className="discovery-form__title">Results</h2>
            <p className="discovery-muted">
              {pagination.total} record{pagination.total === 1 ? '' : 's'} · provenance is kept for every record.
            </p>
          </div>
          <div className="discovery-results__actions">
            <Input
              aria-label="Search results"
              placeholder="Search business name"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value)
                setPage(1)
              }}
              style={{ maxWidth: 220 }}
            />
            <Select
              hideLabel
              label="Duplicate status"
              value={duplicateStatus}
              onChange={(event) => {
                setDuplicateStatus(event.target.value)
                setPage(1)
              }}
              options={DUPLICATE_OPTIONS}
              style={{ maxWidth: 180 }}
            />
            <Select
              hideLabel
              label="Saved status"
              value={savedStatus}
              onChange={(event) => {
                setSavedStatus(event.target.value)
                setPage(1)
              }}
              options={SAVED_OPTIONS}
              style={{ maxWidth: 180 }}
            />
          </div>
        </div>

        {selectedIds.size > 0 ? (
          <div className="discovery-bulk">
            <span>{selectedIds.size} selected</span>
            <Button variant="secondary" size="sm" onClick={() => setSelectedIds(new Set())}>Clear</Button>
            <Button variant="primary" size="sm" loading={bulkSaving} onClick={handleBulkSave}>
              Save selected as leads
            </Button>
          </div>
        ) : null}

        {resultsError ? <p className="auth-form__error" role="alert">{resultsError}</p> : null}

        {resultsLoading && results.length === 0 ? (
          <LoadingSkeleton height={200} />
        ) : results.length === 0 ? (
          <EmptyState
            title={terminal ? 'No records found' : 'Waiting for results'}
            description={
              terminal
                ? job.status === 'FAILED'
                  ? 'The job failed before any records could be stored.'
                  : 'Try a different source or broaden the criteria.'
                : 'The provider is still working. Results appear as soon as they are stored.'
            }
          />
        ) : (
          <>
            <div className="discovery-select-all">
              <label>
                <input
                  type="checkbox"
                  checked={
                    pageRows.length > 0 &&
                    pageRows.filter((row) => !row.savedAsLeadId).length > 0 &&
                    pageRows.filter((row) => !row.savedAsLeadId).every((row) => selectedIds.has(row.id))
                  }
                  onChange={togglePageSelection}
                />{' '}
                Select unsaved on this page
              </label>
            </div>
            <DataTable
              columns={columns}
              rows={pageRows}
              getRowId={(row) => row.id}
              caption="Discovery results"
              pageSize={20}
              pagination={false}
            />
            <div className="discovery-pagination">
              <span className="discovery-muted">
                Page {pagination.page} of {pagination.totalPages || 1} · {pagination.total} total
              </span>
              <div className="discovery-actions">
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= (pagination.totalPages || 1)}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      {detailLoading ? <LoadingSkeleton height={180} /> : null}

      {detail ? (
        <aside className="card discovery-detail" aria-label="Discovery result details">
          <div className="discovery-detail__header">
            <div>
              <h2 className="discovery-form__title">{detail.businessName}</h2>
              <p className="discovery-muted">
                <Badge tone={detail.duplicateStatus === 'DUPLICATE' ? 'warning' : detail.duplicateStatus === 'SAVED' ? 'success' : 'neutral'}>
                  {detail.duplicateStatus}
                </Badge>{' '}
                {detail.duplicateReason || 'No duplicate match recorded.'}
                {detail.duplicateConfidence ? ` · confidence ${Math.round(detail.duplicateConfidence * 100)}%` : ''}
              </p>
            </div>
            <Button variant="ghost" size="sm" aria-label="Close details" onClick={() => setDetail(null)}>
              <X size={16} />
            </Button>
          </div>

          <div className="discovery-detail__grid">
            <DetailField label="Provider">{detail.provider}</DetailField>
            <DetailField label="External ID">{displayValue(detail.externalId)}</DetailField>
            <DetailField label="Website">
              {detail.website ? (
                <a href={detail.website} target="_blank" rel="noreferrer" className="discovery-link">
                  {detail.website} <ExternalLink size={12} />
                </a>
              ) : 'Unavailable'}
            </DetailField>
            <DetailField label="Domain">{displayValue(detail.domain)}</DetailField>
            <DetailField label="Industry">{displayValue(detail.industry)}</DetailField>
            <DetailField label="Category">{displayValue(detail.businessCategory)}</DetailField>
            <DetailField label="Address">{displayValue(detail.address)}</DetailField>
            <DetailField label="City">{displayValue(detail.city)}</DetailField>
            <DetailField label="State">{displayValue(detail.state)}</DetailField>
            <DetailField label="Country">{displayValue(detail.country)}</DetailField>
            <DetailField label="Public email">{displayValue(detail.publicEmail)}</DetailField>
            <DetailField label="Public phone">{displayValue(detail.publicPhone)}</DetailField>
            <DetailField label="Source URL">
              {detail.sourceUrl ? (
                /^https?:\/\//i.test(detail.sourceUrl) ? (
                  <a href={detail.sourceUrl} target="_blank" rel="noreferrer" className="discovery-link">
                    {detail.sourceUrl} <ExternalLink size={12} />
                  </a>
                ) : detail.sourceUrl
              ) : 'Unavailable'}
            </DetailField>
            <DetailField label="Discovered">{formatDate(detail.discoveredAt)}</DetailField>
          </div>

          <div className="discovery-detail__actions">
            {detail.savedAsLeadId ? (
              <Link to={`/leads/${detail.savedAsLeadId}`}>
                <Button variant="secondary">Open saved lead</Button>
              </Link>
            ) : (
              <Button
                variant="primary"
                loading={savingId === detail.id}
                onClick={() => handleSave(detail.id)}
              >
                Save as lead
              </Button>
            )}
          </div>

          {detail.rawData ? (
            <details className="discovery-raw">
              <summary>Provider payload (provenance)</summary>
              <pre>{JSON.stringify(detail.rawData, null, 2)}</pre>
            </details>
          ) : null}
        </aside>
      ) : null}
    </div>
  )
}

export default DiscoveryJobPage
