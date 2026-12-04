import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Radar } from 'lucide-react'
import { Button } from '../../components/common/Button'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { DiscoveryStatusBadge } from './components/DiscoveryStatusBadge'
import { discoveryService } from './services/discoveryService'

function formatDate(value) {
  if (!value) return 'Unavailable'
  return new Date(value).toLocaleString()
}

export function DiscoveryJobsPage() {
  const { activeOrgId } = useOrganization()
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true)
    setError('')
    try {
      const response = await discoveryService.listJobs(activeOrgId)
      setJobs(response?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load discovery jobs.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId])

  useEffect(() => {
    load()
  }, [load])

  const columns = [
    { key: 'provider', header: 'Provider' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <DiscoveryStatusBadge status={row.status} />,
    },
    { key: 'totalResults', header: 'Found', render: (row) => row.totalResults },
    { key: 'savedResults', header: 'Saved', render: (row) => row.savedResults },
    { key: 'failedResults', header: 'Failed', render: (row) => row.failedResults },
    { key: 'createdAt', header: 'Created', render: (row) => formatDate(row.createdAt) },
    {
      key: 'completedAt',
      header: 'Finished',
      render: (row) => (row.completedAt ? formatDate(row.completedAt) : 'In progress'),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <Link to={`/discovery/jobs/${row.id}`}>
          <Button variant="ghost" size="sm">Open</Button>
        </Link>
      ),
    },
  ]

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Discovery jobs" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Discovery"
        title="Discovery jobs"
        description="Every discovery run for this organization, including partial and failed jobs."
        actions={
          <div className="discovery-actions">
            <Link to="/discovery"><Button variant="ghost" leadingIcon={ArrowLeft}>New search</Button></Link>
            <Button variant="secondary" leadingIcon={Radar} onClick={load} loading={loading}>Refresh</Button>
          </div>
        }
      />
      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {loading ? (
        <LoadingSkeleton height={240} />
      ) : jobs.length === 0 ? (
        <EmptyState title="No discovery jobs" description="Start a discovery search to see job history here." />
      ) : (
        <DataTable
          columns={columns}
          rows={jobs}
          getRowId={(row) => row.id}
          caption="Discovery job history"
          pageSize={20}
        />
      )}
    </div>
  )
}

export default DiscoveryJobsPage
