import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { emailDeliveryService } from './services/emailDeliveryService'

export function EmailDeliveryPage() {
  const { activeOrgId } = useOrganization()
  const [tab, setTab] = useState('queue')
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [providers, setProviders] = useState([])
  const [providerForm, setProviderForm] = useState({ name: '', type: 'LOCAL', host: '', port: '', username: '', secret: '', isDefault: true })
  const [suppressions, setSuppressions] = useState([])
  const [suppressionEmail, setSuppressionEmail] = useState('')
  const [unsubscribes, setUnsubscribes] = useState([])

  const loadJobs = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true)
    setError('')
    try {
      const response = await emailDeliveryService.listJobs(activeOrgId, { limit: 50 })
      setJobs(response?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load email jobs.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId])

  const loadProviders = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await emailDeliveryService.listProviders(activeOrgId)
      setProviders(response?.data?.providers ?? [])
    } catch {
      setProviders([])
    }
  }, [activeOrgId])

  const loadSuppressions = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const [suppressionResponse, unsubscribeResponse] = await Promise.all([
        emailDeliveryService.listSuppressions(activeOrgId, { limit: 50 }),
        emailDeliveryService.listUnsubscribes(activeOrgId, { limit: 50 }),
      ])
      setSuppressions(suppressionResponse?.data?.items ?? [])
      setUnsubscribes(unsubscribeResponse?.data?.items ?? [])
    } catch {
      setSuppressions([])
      setUnsubscribes([])
    }
  }, [activeOrgId])

  useEffect(() => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    loadJobs()
    loadProviders()
    loadSuppressions()
  }, [activeOrgId, loadJobs, loadProviders, loadSuppressions])

  async function saveProvider() {
    if (!activeOrgId) return
    setError('')
    try {
      await emailDeliveryService.createProvider(activeOrgId, {
        name: providerForm.name || 'Local simulation',
        type: providerForm.type,
        host: providerForm.host || null,
        port: providerForm.port ? Number(providerForm.port) : null,
        username: providerForm.username || null,
        secret: providerForm.secret || null,
        isDefault: providerForm.isDefault,
      })
      setNotice('Provider configuration saved. Secrets are masked in responses.')
      setProviderForm({ name: '', type: 'LOCAL', host: '', port: '', username: '', secret: '', isDefault: true })
      await loadProviders()
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save provider.')
    }
  }

  async function testProvider(id) {
    if (!activeOrgId) return
    try {
      const response = await emailDeliveryService.testProvider(activeOrgId, { id })
      setNotice(response?.data?.message || 'Provider test completed.')
    } catch (testError) {
      setError(testError?.message || 'Provider test failed.')
    }
  }

  async function retryJob(id) {
    if (!activeOrgId) return
    try {
      await emailDeliveryService.retryJob(id, activeOrgId)
      setNotice('Job queued for retry.')
      await loadJobs()
    } catch (retryError) {
      setError(retryError?.message || 'Unable to retry job.')
    }
  }

  async function cancelJob(id) {
    if (!activeOrgId) return
    try {
      await emailDeliveryService.cancelJob(id, activeOrgId)
      setNotice('Job cancelled.')
      await loadJobs()
    } catch (cancelError) {
      setError(cancelError?.message || 'Unable to cancel job.')
    }
  }

  async function addSuppression() {
    if (!activeOrgId || !suppressionEmail) return
    try {
      await emailDeliveryService.createSuppression(activeOrgId, { email: suppressionEmail, reason: 'MANUAL' })
      setSuppressionEmail('')
      setNotice('Suppression added.')
      await loadSuppressions()
    } catch (suppressionError) {
      setError(suppressionError?.message || 'Unable to add suppression.')
    }
  }

  async function removeSuppression(id) {
    if (!activeOrgId) return
    try {
      await emailDeliveryService.deleteSuppression(id, activeOrgId)
      setNotice('Suppression removed.')
      await loadSuppressions()
    } catch (removeError) {
      setError(removeError?.message || 'Unable to remove suppression.')
    }
  }

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Email delivery" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Infrastructure"
        title="Email delivery"
        description="Provider settings, queue processing, delivery logs, retries, suppression and unsubscribe management. Emails are not sent automatically by campaigns."
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <div className="verification-actions" role="tablist" aria-label="Delivery sections">
        <Button variant={tab === 'queue' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('queue')}>Queue</Button>
        <Button variant={tab === 'providers' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('providers')}>Providers</Button>
        <Button variant={tab === 'suppression' ? 'primary' : 'secondary'} size="sm" onClick={() => setTab('suppression')}>Suppression</Button>
      </div>

      {tab === 'queue' ? (
        <section className="card scoring-card" aria-label="Email queue">
          <div className="scoring-card__head">
            <h3>Delivery queue</h3>
            <Button variant="secondary" size="sm" onClick={loadJobs}>Refresh</Button>
          </div>
          {loading ? <LoadingSkeleton height={180} /> : jobs.length === 0 ? (
            <EmptyState title="No email jobs" description="Queue emails through the API or campaign workflow." />
          ) : (
            <div className="verification-history">
              {jobs.map((job) => (
                <article key={job.id} className="verification-history__row">
                  <div className="verification-history__main">
                    <strong>{job.toEmail}</strong>
                    <Badge tone={job.status === 'SENT' || job.status === 'DELIVERED' ? 'info' : job.status === 'FAILED' ? 'danger' : 'neutral'}>
                      {job.status}
                    </Badge>
                    {job.providerMessageId ? <span className="scoring-muted">{job.providerMessageId}</span> : null}
                  </div>
                  <div className="verification-history__meta">
                    <span>Attempts: {job.attemptCount}/{job.maxAttempts}</span>
                    <span>{job.lastError || 'No error'}</span>
                    <span>{new Date(job.createdAt).toLocaleString()}</span>
                  </div>
                  <div className="verification-actions">
                    {job.status === 'FAILED' ? <Button variant="secondary" size="sm" onClick={() => retryJob(job.id)}>Retry</Button> : null}
                    {['PENDING', 'QUEUED'].includes(job.status) ? <Button variant="danger" size="sm" onClick={() => cancelJob(job.id)}>Cancel</Button> : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {tab === 'providers' ? (
        <section className="card scoring-card" aria-label="Provider settings">
          <h3>Provider configuration</h3>
          <div className="email-studio__controls">
            <Input label="Name" value={providerForm.name} onChange={(event) => setProviderForm({ ...providerForm, name: event.target.value })} />
            <Select label="Type" value={providerForm.type} onChange={(event) => setProviderForm({ ...providerForm, type: event.target.value })} options={[{ value: 'LOCAL', label: 'Local simulation' }, { value: 'SMTP', label: 'SMTP' }, { value: 'EXTERNAL', label: 'External' }]} />
            <Input label="Host" value={providerForm.host} onChange={(event) => setProviderForm({ ...providerForm, host: event.target.value })} />
            <Input label="Port" value={providerForm.port} onChange={(event) => setProviderForm({ ...providerForm, port: event.target.value })} />
            <Input label="Username" value={providerForm.username} onChange={(event) => setProviderForm({ ...providerForm, username: event.target.value })} />
            <Input label="Secret" type="password" value={providerForm.secret} onChange={(event) => setProviderForm({ ...providerForm, secret: event.target.value })} />
          </div>
          <div className="scoring-dialog__actions">
            <Button variant="primary" size="sm" onClick={saveProvider}>Save provider</Button>
          </div>
          <div className="verification-history" style={{ marginTop: 12 }}>
            {providers.map((provider) => (
              <article key={provider.id} className="verification-history__row">
                <div className="verification-history__main">
                  <strong>{provider.name}</strong>
                  <Badge tone="neutral">{provider.type}</Badge>
                  <span className="scoring-muted">{provider.hasSecret ? 'Secret configured' : 'No secret'}</span>
                </div>
                <div className="verification-actions">
                  <Button variant="secondary" size="sm" onClick={() => testProvider(provider.id)}>Test connection</Button>
                </div>
              </article>
            ))}
          </div>
          <p className="scoring-muted">SMTP and external credentials are never returned by the API. Local simulation clearly marks simulated delivery.</p>
        </section>
      ) : null}

      {tab === 'suppression' ? (
        <section className="card scoring-card" aria-label="Suppression management">
          <h3>Suppression list</h3>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <Input value={suppressionEmail} onChange={(event) => setSuppressionEmail(event.target.value)} placeholder="email@example.com" />
            <Button variant="primary" size="sm" onClick={addSuppression}>Add</Button>
          </div>
          {suppressions.length === 0 ? (
            <EmptyState compact title="No suppressions" description="Suppressed addresses will appear here." />
          ) : (
            <div className="verification-history">
              {suppressions.map((item) => (
                <article key={item.id} className="verification-history__row">
                  <span>{item.email}</span>
                  <span className="scoring-muted">{item.reason}</span>
                  <Button variant="danger" size="sm" onClick={() => removeSuppression(item.id)}>Remove</Button>
                </article>
              ))}
            </div>
          )}
          <h3 style={{ marginTop: 16 }}>Unsubscribes</h3>
          {unsubscribes.length === 0 ? (
            <p className="scoring-muted">No unsubscribe records.</p>
          ) : (
            <div className="verification-history">
              {unsubscribes.map((item) => (
                <article key={item.id} className="verification-history__row">
                  <span>{item.email}</span>
                  <span className="scoring-muted">{item.reason || 'user_request'}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  )
}

export default EmailDeliveryPage
