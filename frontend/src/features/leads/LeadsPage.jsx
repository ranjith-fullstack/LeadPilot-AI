import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { MailCheck, X } from 'lucide-react'
import { Button } from '../../components/common/Button'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { BulkVerificationDialog } from '../verification/components/BulkVerificationDialog'
import { VerificationJobProgress } from '../verification/components/VerificationJobProgress'
import { useVerificationJob } from '../verification/hooks/useVerificationJob'
import { verificationService } from '../verification/services/verificationService'
import { isTerminalJobStatus } from '../verification/utils/verification'
import { leadsService } from './services/leadsService'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUALIFIED', label: 'Qualified' },
  { value: 'UNQUALIFIED', label: 'Unqualified' },
  { value: 'CONVERTED', label: 'Converted' },
  { value: 'LOST', label: 'Lost' },
]

export function LeadsPage() {
  const { activeOrgId } = useOrganization()
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState([])
  const [dialogOpen, setDialogOpen] = useState(false)
  const [starting, setStarting] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')
  const [jobId, setJobId] = useState(null)

  const load = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true)
    setError('')
    try {
      const res = await leadsService.list(activeOrgId, { page, limit: 20, search, status })
      setItems(res?.data?.items ?? [])
      setPagination(res?.data?.pagination ?? { page, limit: 20, total: 0, totalPages: 0 })
    } catch (e) {
      setError(e?.message || 'Unable to load leads.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId, page, search, status])

  useEffect(() => {
    load()
  }, [load])

  // Clear the selection when the visible page changes so a bulk action never
  // silently includes leads the user can no longer see.
  useEffect(() => {
    setSelectedIds([])
  }, [page, search, status, activeOrgId])

  const { job, loading: jobLoading, error: jobError } = useVerificationJob(jobId, activeOrgId)

  useEffect(() => {
    if (!job || !isTerminalJobStatus(job.status)) return
    if (job.status === 'COMPLETED') {
      setNotice('Verification finished. Open the verification workspace to review every stored result.')
    } else if (job.status === 'PARTIALLY_COMPLETED') {
      setNotice('Verification finished with partial results. Leads without an email or with failures are reported in the job.')
    } else if (job.status === 'FAILED') {
      setActionError(job.errorMessage || 'Verification failed. No lead data was changed.')
    } else if (job.status === 'CANCELLED') {
      setNotice('Verification job cancelled. Any completed checks remain in history.')
    }
  }, [job])

  const selectedLeads = useMemo(
    () => items.filter((item) => selectedIds.includes(item.id)),
    [items, selectedIds],
  )

  const allOnPageSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id))

  function toggleLead(id) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id],
    )
  }

  function toggleAllOnPage() {
    setSelectedIds(allOnPageSelected ? [] : items.map((item) => item.id))
  }

  async function startBulkVerification(leads) {
    if (!activeOrgId) return
    setStarting(true)
    setActionError('')
    setNotice('')
    try {
      const response = await verificationService.bulkVerify(
        activeOrgId,
        leads.map((lead) => lead.id),
      )
      setJobId(response?.data?.jobId ?? null)
      setDialogOpen(false)
      setSelectedIds([])
      setNotice('Verification job queued. Progress is shown below and persisted in PostgreSQL.')
    } catch (startError) {
      setActionError(startError?.message || 'Unable to start verification.')
    } finally {
      setStarting(false)
    }
  }

  const columns = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          checked={allOnPageSelected}
          onChange={toggleAllOnPage}
          aria-label="Select all leads on this page"
        />
      ),
      width: 44,
      render: (row) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(row.id)}
          onChange={() => toggleLead(row.id)}
          aria-label={`Select ${row.companyName || row.email || 'lead'}`}
        />
      ),
    },
    {
      key: 'name',
      header: 'Lead',
      render: (row) => (
        <span>
          {[row.firstName, row.lastName].filter(Boolean).join(' ') || row.fullName || '—'}
          <br />
          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>{row.companyName}</span>
        </span>
      ),
    },
    { key: 'email', header: 'Email', render: (row) => row.email || '—' },
    { key: 'status', header: 'Status', render: (row) => <Badge tone="brand">{row.status}</Badge> },
    { key: 'source', header: 'Source', render: (row) => row.source || '—' },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <Link to={`/leads/${row.id}`}>
          <Button variant="ghost" size="sm">View</Button>
        </Link>
      ),
    },
  ]

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Leads" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="CRM"
        title="Leads"
        description="Manage and track your leads."
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            <Link to="/leads/new"><Button variant="primary">Create lead</Button></Link>
          </div>
        }
      />
      {error && <p className="auth-form__error" role="alert">{error}</p>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Input placeholder="Search leads..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} style={{ maxWidth: 260 }} />
        <Select
          hideLabel
          label="Status"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1) }}
          options={STATUS_OPTIONS}
          style={{ maxWidth: 180 }}
        />
      </div>

      {selectedIds.length > 0 ? (
        <div className="verification-bulk-bar" role="region" aria-label="Bulk actions">
          <span>
            <strong>{selectedIds.length}</strong> lead{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="verification-bulk-bar__actions">
            <Button
              variant="primary"
              size="sm"
              leadingIcon={MailCheck}
              onClick={() => {
                setActionError('')
                setNotice('')
                setDialogOpen(true)
              }}
            >
              Verify emails
            </Button>
            <Button variant="ghost" size="sm" leadingIcon={X} onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      {notice ? <p className="verification-notice" role="status">{notice}</p> : null}
      {actionError ? <p className="auth-form__error" role="alert">{actionError}</p> : null}

      {job ? (
        <VerificationJobProgress
          job={job}
          onCancel={async () => {
            try {
              await verificationService.cancelJob(job.id, activeOrgId)
              setNotice('Cancellation requested. In-flight DNS lookups may still finish.')
            } catch (cancelError) {
              setActionError(cancelError?.message || 'Unable to cancel the job.')
            }
          }}
          onRetry={async () => {
            try {
              const response = await verificationService.retryJob(job.id, activeOrgId)
              setJobId(response?.data?.jobId ?? null)
              setNotice('A new verification job was queued.')
            } catch (retryError) {
              setActionError(retryError?.message || 'Unable to retry the job.')
            }
          }}
          notice={jobLoading ? 'Refreshing job progress…' : ''}
          error={jobError}
        />
      ) : null}

      {loading ? (
        <LoadingSkeleton height={240} />
      ) : items.length === 0 ? (
        <EmptyState title="No leads" description="Create or import leads to get started." />
      ) : (
        <>
          <DataTable columns={columns} rows={items} getRowId={(r) => r.id} caption="Leads" pageSize={20} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
              Page {pagination.page} of {pagination.totalPages || 1} · {pagination.total} total
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Previous
              </Button>
              <Button variant="secondary" size="sm" disabled={page >= (pagination.totalPages || 1)} onClick={() => setPage((p) => p + 1)}>
                Next
              </Button>
            </div>
          </div>
        </>
      )}

      <BulkVerificationDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        leads={selectedLeads}
        onConfirm={startBulkVerification}
        loading={starting}
        error={actionError}
      />

      {job ? (
        <p className="verification-muted">
          <Link className="link" to={`/verification?jobId=${job.id}`}>
            Open this job in the verification workspace
          </Link>
          {' '}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(`/verification?jobId=${job.id}`)}
          >
            View all results
          </Button>
        </p>
      ) : null}
    </div>
  )
}

export default LeadsPage
