import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Radar } from 'lucide-react'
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
import { discoveryService } from './services/discoveryService'
import { parseCsv, parseManualLines } from './utils/parseSources'

const PROVIDERS = [
  { value: 'MANUAL', label: 'Manual entry' },
  { value: 'CSV', label: 'CSV upload or paste' },
  { value: 'WEBSITE', label: 'Business websites' },
  { value: 'OPEN_DATA', label: 'Open data (operator configured)' },
]

const WEBSITE_OPTIONS = [
  { value: 'ANY', label: 'Any website status' },
  { value: 'WITH_WEBSITE', label: 'Has a website' },
  { value: 'WITHOUT_WEBSITE', label: 'No website' },
]

const EMPTY_FORM = {
  provider: 'MANUAL',
  country: '',
  state: '',
  city: '',
  industry: '',
  businessCategory: '',
  keywords: '',
  websiteAvailability: 'ANY',
}

function formatDate(value) {
  if (!value) return 'Unavailable'
  return new Date(value).toLocaleString()
}

export function DiscoveryPage() {
  const { activeOrgId } = useOrganization()
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY_FORM)
  const [sourceText, setSourceText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [providers, setProviders] = useState([])
  const [jobs, setJobs] = useState([])
  const [jobsLoading, setJobsLoading] = useState(false)
  const [health, setHealth] = useState(null)

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  useEffect(() => {
    let mounted = true
    discoveryService
      .listProviders()
      .then((response) => {
        if (mounted) setProviders(response?.data ?? [])
      })
      .catch(() => {
        if (mounted) setProviders([])
      })
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    let mounted = true
    if (!activeOrgId) return undefined
    setJobsLoading(true)
    discoveryService
      .listJobs(activeOrgId)
      .then((response) => {
        if (mounted) setJobs(response?.data?.items ?? [])
      })
      .catch(() => {
        if (mounted) setJobs([])
      })
      .finally(() => {
        if (mounted) setJobsLoading(false)
      })
    return () => {
      mounted = false
    }
  }, [activeOrgId])

  useEffect(() => {
    let mounted = true
    setHealth(null)
    discoveryService
      .providerHealth(form.provider)
      .then((response) => {
        if (mounted) setHealth(response?.data ?? null)
      })
      .catch(() => {
        if (mounted) setHealth(null)
      })
    return () => {
      mounted = false
    }
  }, [form.provider])

  const providerMeta = providers.find((provider) => provider.name === form.provider)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!activeOrgId) return
    setSubmitting(true)
    setError('')

    const payload = {
      organizationId: activeOrgId,
      provider: form.provider,
      country: form.country.trim() || undefined,
      state: form.state.trim() || undefined,
      city: form.city.trim() || undefined,
      industry: form.industry.trim() || undefined,
      businessCategory: form.businessCategory.trim() || undefined,
      keywords: form.keywords
        .split(',')
        .map((keyword) => keyword.trim())
        .filter(Boolean),
      websiteAvailability: form.websiteAvailability,
    }

    if (form.provider === 'MANUAL') {
      payload.businesses = parseManualLines(sourceText)
      if (payload.businesses.length === 0) {
        setError('Add at least one business name.')
        setSubmitting(false)
        return
      }
    }

    if (form.provider === 'CSV') {
      payload.rows = parseCsv(sourceText)
      if (payload.rows.length === 0) {
        setError('Paste CSV data or choose a CSV file with a header row and at least one business.')
        setSubmitting(false)
        return
      }
    }

    if (form.provider === 'WEBSITE') {
      payload.urls = sourceText
        .split(/\r?\n/)
        .map((url) => url.trim())
        .filter(Boolean)
        .map((url) => (/^https?:\/\//i.test(url) ? url : `https://${url}`))
      if (payload.urls.length === 0) {
        setError('Add at least one public website URL.')
        setSubmitting(false)
        return
      }
    }

    try {
      const response = await discoveryService.search(payload)
      const jobId = response?.data?.jobId
      if (!jobId) throw new Error('The discovery job could not be created.')
      navigate(`/discovery/jobs/${jobId}`)
    } catch (submitError) {
      setError(submitError?.message || 'Discovery search failed.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 750 * 1024) {
      setError('CSV files must be 750 KB or smaller because the search request is limited to 1 MB.')
      return
    }
    const text = await file.text()
    setSourceText(text)
    setError('')
  }

  const jobColumns = [
    {
      key: 'provider',
      header: 'Provider',
      render: (row) => <span>{row.provider}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <DiscoveryStatusBadge status={row.status} />,
    },
    {
      key: 'results',
      header: 'Results',
      render: (row) => (
        <span>
          {row.totalResults} found · {row.savedResults} saved
          {row.failedResults > 0 ? ` · ${row.failedResults} failed` : ''}
        </span>
      ),
    },
    {
      key: 'createdAt',
      header: 'Started',
      render: (row) => formatDate(row.createdAt),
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
    return (
      <div className="page">
        <PageHeader title="Lead Discovery" description="Select an organization to start discovering leads." />
      </div>
    )
  }

  const sourceLabel =
    form.provider === 'MANUAL'
      ? 'Businesses (one per line)'
      : form.provider === 'CSV'
        ? 'CSV content'
        : form.provider === 'WEBSITE'
          ? 'Website URLs (one per line)'
          : 'No source input required'

  const sourcePlaceholder =
    form.provider === 'MANUAL'
      ? 'Acme Dental | https://acme.example.com | Dallas | TX | USA | Dental | +1 555 0100 | hello@acme.example.com\nNorthwind Logistics'
      : form.provider === 'CSV'
        ? 'businessName,website,city,country,industry\nAcme Dental,https://acme.example.com,Dallas,USA,Dental'
        : form.provider === 'WEBSITE'
          ? 'https://example.com\nhttps://another-example.com'
          : 'Open data discovery needs a configured data source.'

  return (
    <div className="page discovery-page">
      <PageHeader
        eyebrow="Discovery"
        title="Lead Discovery"
        description="Find businesses from user-supplied records, permitted open data and public business websites. No scraping behind logins or CAPTCHAs."
        actions={
          <Link to="/discovery/jobs">
            <Button variant="secondary" leadingIcon={Radar}>Job history</Button>
          </Link>
        }
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

      <div className="discovery-layout">
        <form className="card discovery-form" onSubmit={handleSubmit} noValidate>
          <div className="discovery-form__header">
            <h2 className="discovery-form__title">Search criteria</h2>
            <Badge tone="neutral" dot>Provider-scoped</Badge>
          </div>

          <Select
            label="Discovery source"
            value={form.provider}
            onChange={(event) => {
              setField('provider', event.target.value)
              setSourceText('')
              setError('')
            }}
            options={PROVIDERS}
            hint="Only sources you explicitly provide or that publish permitted open data are used."
          />

          {providerMeta ? (
            <div className={`discovery-notice ${health && !health.healthy ? 'discovery-notice--warning' : ''}`}>
              <strong>{health?.healthy ? 'Provider ready' : 'Provider unavailable'}</strong>
              <span>{health?.message || 'Checking provider availability...'}</span>
              <span>
                Filters: {(providerMeta.capabilities?.filters || []).join(', ') || 'none'} · Requirements:{' '}
                {(providerMeta.capabilities?.requirements || []).join(', ') || 'none'}
              </span>
            </div>
          ) : null}

          <div className="discovery-grid">
            <Input label="Country" value={form.country} onChange={(event) => setField('country', event.target.value)} placeholder="United States" />
            <Input label="State / region" value={form.state} onChange={(event) => setField('state', event.target.value)} placeholder="Texas" />
            <Input label="City" value={form.city} onChange={(event) => setField('city', event.target.value)} placeholder="Dallas" />
            <Input label="Industry" value={form.industry} onChange={(event) => setField('industry', event.target.value)} placeholder="Dental" />
            <Input label="Business category" value={form.businessCategory} onChange={(event) => setField('businessCategory', event.target.value)} placeholder="Healthcare" />
            <Input label="Keywords" value={form.keywords} onChange={(event) => setField('keywords', event.target.value)} placeholder="clinic, family" hint="Comma separated; every keyword must match." />
            <Select
              label="Website availability"
              value={form.websiteAvailability}
              onChange={(event) => setField('websiteAvailability', event.target.value)}
              options={WEBSITE_OPTIONS}
            />
          </div>

          <div className="discovery-source">
            <label className="field__label" htmlFor="discovery-source-input">{sourceLabel}</label>
            <textarea
              id="discovery-source-input"
              className="discovery-textarea"
              rows={7}
              value={sourceText}
              onChange={(event) => setSourceText(event.target.value)}
              placeholder={sourcePlaceholder}
              disabled={form.provider === 'OPEN_DATA'}
            />
            {form.provider === 'CSV' ? (
              <div className="discovery-file">
                <label className="btn btn--secondary btn--sm" htmlFor="discovery-csv-file">Choose CSV file</label>
                <input id="discovery-csv-file" type="file" accept=".csv,text/csv" onChange={handleFile} hidden />
                <span>Maximum 750 KB. The first row is used as the header.</span>
              </div>
            ) : null}
            {form.provider === 'MANUAL' ? (
              <p className="discovery-hint">
                Optional fields after the name: website | city | state | country | industry | phone | email.
              </p>
            ) : null}
            {form.provider === 'WEBSITE' ? (
              <p className="discovery-hint">
                Only public HTML pages are fetched. Private, loopback and link-local addresses are blocked.
              </p>
            ) : null}
          </div>

          <div className="discovery-form__actions">
            <Button type="submit" variant="primary" loading={submitting} disabled={submitting}>
              Start discovery
            </Button>
          </div>
        </form>

        <section className="card discovery-history" aria-label="Recent discovery jobs">
          <div className="discovery-form__header">
            <h2 className="discovery-form__title">Recent jobs</h2>
            <Link to="/discovery/jobs" className="discovery-link">View all</Link>
          </div>
          {jobsLoading ? (
            <LoadingSkeleton height={160} />
          ) : jobs.length === 0 ? (
            <EmptyState title="No discovery jobs yet" description="Run a search to see its progress and results here." />
          ) : (
            <DataTable
              columns={jobColumns}
              rows={jobs.slice(0, 5)}
              getRowId={(row) => row.id}
              caption="Recent discovery jobs"
              pageSize={5}
              pagination={false}
            />
          )}
        </section>
      </div>
    </div>
  )
}

export default DiscoveryPage
