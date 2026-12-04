import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { History, MailCheck, RefreshCw, ServerCog } from 'lucide-react'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { VerificationFilters } from './components/VerificationFilters'
import { VerificationHistory } from './components/VerificationHistory'
import { VerificationJobProgress } from './components/VerificationJobProgress'
import { VerificationSummary } from './components/VerificationSummary'
import { useVerificationJob } from './hooks/useVerificationJob'
import { verificationService } from './services/verificationService'
import { formatDate, jobStatusMeta, percent } from './utils/verification'

/**
 * Organization-level verification workspace.
 *
 * Everything shown here is read from the API: the summary counts the latest
 * stored check per lead, the job list shows real queue state, and the result
 * history is persisted PostgreSQL rows. No result is inferred in the browser.
 */
export function VerificationPage() {
  const { activeOrgId } = useOrganization()
  const [searchParams, setSearchParams] = useSearchParams()
  const [summary, setSummary] = useState(null)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [summaryError, setSummaryError] = useState('')
  const [jobs, setJobs] = useState([])
  const [jobsLoading, setJobsLoading] = useState(true)
  const [jobsError, setJobsError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  const selectedJobId = searchParams.get('jobId') || ''

  const loadSummary = useCallback(async () => {
    if (!activeOrgId) {
      setSummary(null)
      setSummaryLoading(false)
      return
    }
    setSummaryLoading(true)
    setSummaryError('')
    try {
      const response = await verificationService.summary(activeOrgId)
      setSummary(response?.data ?? null)
    } catch (error) {
      setSummaryError(error?.message || 'Unable to load the verification summary.')
    } finally {
      setSummaryLoading(false)
    }
  }, [activeOrgId])

  const loadJobs = useCallback(async () => {
    if (!activeOrgId) {
      setJobs([])
      setJobsLoading(false)
      return
    }
    setJobsLoading(true)
    setJobsError('')
    try {
      const response = await verificationService.listJobs(activeOrgId, { limit: 20 })
      setJobs(response?.data?.items ?? [])
    } catch (error) {
      setJobsError(error?.message || 'Unable to load verification jobs.')
    } finally {
      setJobsLoading(false)
    }
  }, [activeOrgId])

  useEffect(() => {
    loadSummary()
    loadJobs()
  }, [loadSummary, loadJobs])

  const { job, items, loading: jobLoading, error: jobError, reload: reloadJob } =
    useVerificationJob(selectedJobId, activeOrgId)

  function selectJob(jobId) {
    const next = new URLSearchParams(searchParams)
    if (jobId) next.set('jobId', jobId)
    else next.delete('jobId')
    setStatusFilter('')
    setActionError('')
    setNotice('')
    setSearchParams(next, { replace: true })
  }

  async function cancelSelectedJob() {
    if (!job || !activeOrgId) return
    setActionError('')
    try {
      await verificationService.cancelJob(job.id, activeOrgId)
      setNotice('Cancellation requested. In-flight DNS lookups may still finish.')
      await Promise.all([reloadJob(), loadJobs()])
    } catch (error) {
      setActionError(error?.message || 'Unable to cancel the job.')
    }
  }

  async function retrySelectedJob() {
    if (!job || !activeOrgId) return
    setActionError('')
    try {
      const response = await verificationService.retryJob(job.id, activeOrgId)
      const nextJobId = response?.data?.jobId
      setNotice('A new verification job was queued for inconclusive or corrected records.')
      await loadJobs()
      await loadSummary()
      if (nextJobId) selectJob(nextJobId)
    } catch (error) {
      setActionError(error?.message || 'Unable to retry the job.')
    }
  }

  const filteredItems = statusFilter
    ? items.filter((item) => item.status === statusFilter)
    : items

  return (
    <div className="page">
      <PageHeader
        eyebrow="Deliverability"
        title="Email verification"
        description="Technical email checks with transparent, per-signal results. Mailbox existence is never confirmed and no email is ever sent."
        actions={
          <Link className="link" to="/leads">
            Verify from leads
          </Link>
        }
      />

      {!activeOrgId ? (
        <EmptyState
          icon={MailCheck}
          title="Select an organization"
          description="Email verification is scoped to an organization. Choose or create one in the workspace switcher."
        />
      ) : (
        <>
          <VerificationSummary
            summary={summary}
            loading={summaryLoading}
            error={summaryError}
          />

          {notice ? (
            <p className="verification-notice" role="status">
              {notice}
            </p>
          ) : null}
          {actionError ? (
            <p className="auth-form__error" role="alert">
              {actionError}
            </p>
          ) : null}

          <section className="card verification-card" aria-label="Verification jobs">
            <div className="verification-card__head">
              <div>
                <h3>
                  <ServerCog size={17} aria-hidden="true" /> Verification jobs
                </h3>
                <p className="verification-muted">
                  Jobs run in the background with bounded DNS concurrency. Select a job to see
                  its stored results.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={RefreshCw}
                onClick={() => {
                  loadJobs()
                  loadSummary()
                }}
                loading={jobsLoading}
              >
                Refresh
              </Button>
            </div>

            {jobsError ? (
              <p className="auth-form__error" role="alert">
                {jobsError}
              </p>
            ) : null}

            {jobsLoading && jobs.length === 0 ? (
              <LoadingSkeleton height={140} />
            ) : jobs.length === 0 ? (
              <EmptyState
                compact
                icon={History}
                title="No verification jobs yet"
                description="Select leads in the leads table and choose Verify emails to queue the first job."
              />
            ) : (
              <ul className="verification-job-list">
                {jobs.map((item) => {
                  const meta = jobStatusMeta(item.status)
                  const progress = percent(item.processedRecords, item.totalRecords)
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`verification-job-list__item ${
                          item.id === selectedJobId ? 'is-active' : ''
                        }`}
                        onClick={() => selectJob(item.id)}
                        aria-pressed={item.id === selectedJobId}
                      >
                        <span className="verification-job-list__main">
                          <Badge tone={meta.tone} dot>
                            {meta.label}
                          </Badge>
                          <span className="verification-muted">
                            {formatDate(item.createdAt)}
                          </span>
                        </span>
                        <span className="verification-job-list__meta">
                          {item.processedRecords || 0}/{item.totalRecords || 0} processed ({progress}%)
                          {' · '}MX {item.mxCount || 0}
                          {' · '}invalid {item.invalidCount || 0}
                          {' · '}unknown {item.unknownCount || 0}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {selectedJobId && jobError ? (
            <p className="auth-form__error" role="alert">
              {jobError}
            </p>
          ) : null}

          {selectedJobId && job ? (
            <VerificationJobProgress
              job={job}
              onCancel={cancelSelectedJob}
              onRetry={retrySelectedJob}
              notice={jobLoading ? 'Refreshing job progress…' : ''}
              error={actionError}
            />
          ) : null}

          {selectedJobId && !jobLoading && !job ? (
            <EmptyState
              icon={History}
              title="Job not found"
              description="The selected verification job is not available in this organization."
            />
          ) : null}

          {selectedJobId && job ? (
            <section className="card verification-card" aria-label="Job results">
              <div className="verification-card__head">
                <div>
                  <h3>
                    <History size={17} aria-hidden="true" /> Stored results
                  </h3>
                  <p className="verification-muted">
                    Every result row is persisted. Filtering never changes the stored data.
                  </p>
                </div>
                <span className="verification-muted">{filteredItems.length} shown</span>
              </div>

              <VerificationFilters
                status={statusFilter}
                onChange={setStatusFilter}
                count={filteredItems.length}
                total={items.length}
              />

              <VerificationHistory
                items={filteredItems}
                showLead
                emptyTitle={statusFilter ? 'No results match this filter' : 'No stored results yet'}
                emptyDescription={
                  statusFilter
                    ? 'Choose another result filter to see other stored checks.'
                    : 'This job has not stored any result rows yet.'
                }
              />
            </section>
          ) : null}
        </>
      )}
    </div>
  )
}

export default VerificationPage
