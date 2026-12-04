import { useCallback, useEffect, useRef, useState } from 'react'
import { History, MailCheck } from 'lucide-react'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { useLeadVerifications } from '../hooks/useLeadVerifications'
import { useVerificationJob } from '../hooks/useVerificationJob'
import { verificationService } from '../services/verificationService'
import { isTerminalJobStatus } from '../utils/verification'
import { VerificationDetails } from './VerificationDetails'
import { VerificationFilters } from './VerificationFilters'
import { VerificationHistory } from './VerificationHistory'
import { VerificationJobProgress } from './VerificationJobProgress'

/**
 * Complete verification workspace for one lead. Results are always reloaded
 * from the server after a job reaches a terminal state.
 */
export function LeadVerificationPanel({ lead, organizationId }) {
  const [statusFilter, setStatusFilter] = useState('')
  const [jobId, setJobId] = useState(null)
  const [starting, setStarting] = useState(false)
  const [cancelBusy, setCancelBusy] = useState(false)
  const [retryBusy, setRetryBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const settledJobRef = useRef(null)

  const {
    items,
    latest,
    total,
    originalEmail,
    loading,
    error: historyError,
    reload: reloadHistory,
  } = useLeadVerifications(lead?.id, organizationId, { status: statusFilter })

  const {
    job,
    loading: jobLoading,
    error: jobError,
  } = useVerificationJob(jobId, organizationId)

  useEffect(() => {
    setStatusFilter('')
    setJobId(null)
    setActionError('')
    setNotice('')
    settledJobRef.current = null
  }, [lead?.id])

  useEffect(() => {
    if (!job || !isTerminalJobStatus(job.status)) return
    if (settledJobRef.current === job.id) return
    settledJobRef.current = job.id

    if (job.status === 'COMPLETED' || job.status === 'PARTIALLY_COMPLETED') {
      setNotice(
        job.status === 'PARTIALLY_COMPLETED'
          ? 'Verification finished with partial results. Review failed records before retrying.'
          : 'Verification finished. Results are stored below.',
      )
      reloadHistory()
    } else if (job.status === 'FAILED') {
      setActionError(job.errorMessage || 'Verification failed. No lead data was changed.')
      reloadHistory()
    } else if (job.status === 'CANCELLED') {
      setNotice('Verification job cancelled. Partial results, if any, remain in history.')
      reloadHistory()
    }
  }, [job, reloadHistory])

  const startVerification = useCallback(async () => {
    if (!lead?.id || !organizationId) return
    if (!lead.email || !String(lead.email).trim()) {
      setActionError('Add an email address to this lead before verifying it.')
      return
    }

    setStarting(true)
    setActionError('')
    setNotice('')
    try {
      const response = await verificationService.verifyLead(lead.id, organizationId)
      setJobId(response?.data?.jobId ?? null)
      settledJobRef.current = null
      setNotice('Verification queued. Syntax, domain and MX checks will run in a bounded job.')
    } catch (startError) {
      setActionError(startError?.message || 'Unable to start verification.')
    } finally {
      setStarting(false)
    }
  }, [lead?.id, lead?.email, organizationId])

  const cancelJob = useCallback(async () => {
    if (!job || !organizationId) return
    setCancelBusy(true)
    setActionError('')
    try {
      await verificationService.cancelJob(job.id, organizationId)
      setNotice('Cancellation requested. In-flight DNS lookups may still finish.')
    } catch (cancelError) {
      setActionError(cancelError?.message || 'Unable to cancel the job.')
    } finally {
      setCancelBusy(false)
    }
  }, [job, organizationId])

  const retryJob = useCallback(async () => {
    if (!job || !organizationId) return
    setRetryBusy(true)
    setActionError('')
    try {
      const response = await verificationService.retryJob(job.id, organizationId)
      setJobId(response?.data?.jobId ?? null)
      settledJobRef.current = null
      setNotice('A new verification job was created for inconclusive or corrected records.')
    } catch (retryError) {
      setActionError(retryError?.message || 'Unable to retry verification.')
    } finally {
      setRetryBusy(false)
    }
  }, [job, organizationId])

  const jobRunning = Boolean(job && ['QUEUED', 'RUNNING'].includes(job.status))
  const busy = starting || jobRunning

  if (loading && !latest && items.length === 0) {
    return <LoadingSkeleton height={260} />
  }

  return (
    <div className="verification-panel">
      {historyError ? (
        <p className="auth-form__error" role="alert">
          {historyError}
        </p>
      ) : null}

      <VerificationDetails
        record={latest}
        leadEmail={originalEmail || lead?.email}
        busy={busy}
        notice={notice}
        error={actionError || jobError}
        onCheckAgain={startVerification}
        disabled={jobRunning}
      />

      {job ? (
        <VerificationJobProgress
          job={job}
          onCancel={cancelJob}
          onRetry={retryJob}
          cancelBusy={cancelBusy}
          retryBusy={retryBusy}
          error={jobError}
          notice={jobLoading ? 'Refreshing job progress…' : ''}
        />
      ) : null}

      <section className="card verification-card" aria-label="Verification history">
        <div className="verification-card__head">
          <div>
            <h3>
              <History size={17} aria-hidden="true" /> Check history
            </h3>
            <p className="verification-muted">
              Every stored check remains visible, including older results and failures.
            </p>
          </div>
          <span className="verification-muted">
            <MailCheck size={13} aria-hidden="true" /> {total} stored check{total === 1 ? '' : 's'}
          </span>
        </div>

        <VerificationFilters
          status={statusFilter}
          onChange={setStatusFilter}
          count={items.length}
          total={total}
        />

        <VerificationHistory
          items={items}
          emptyTitle={statusFilter ? 'No checks match this filter' : 'No verification history'}
          emptyDescription={
            statusFilter
              ? 'Choose another result filter or run a new check.'
              : 'Run a verification check to store the first technical result for this lead.'
          }
        />
      </section>
    </div>
  )
}

export default LeadVerificationPanel
