import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { aiClassificationService } from './services/aiClassificationService'

const CATEGORY_OPTIONS = [
  { value: '', label: 'All categories' },
  { value: 'INTERESTED', label: 'Interested' },
  { value: 'VERY_INTERESTED', label: 'Very interested' },
  { value: 'REQUEST_PRICING', label: 'Pricing request' },
  { value: 'REQUEST_MEETING', label: 'Meeting request' },
  { value: 'NEEDS_MORE_INFO', label: 'Needs more info' },
  { value: 'QUESTION', label: 'Question' },
  { value: 'OBJECTION', label: 'Objection' },
  { value: 'NOT_INTERESTED', label: 'Not interested' },
  { value: 'WRONG_CONTACT', label: 'Wrong contact' },
  { value: 'OUT_OF_OFFICE', label: 'Out of office' },
  { value: 'UNSUBSCRIBE_REQUEST', label: 'Unsubscribe' },
  { value: 'COMPLAINT', label: 'Complaint' },
  { value: 'AUTOMATIC_REPLY', label: 'Automatic reply' },
  { value: 'UNKNOWN', label: 'Unknown' },
]

export function AiClassificationPage() {
  const { activeOrgId } = useOrganization()
  const [statistics, setStatistics] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [category, setCategory] = useState('')

  const load = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [statsResponse, historyResponse] = await Promise.all([
        aiClassificationService.statistics(activeOrgId),
        aiClassificationService.history(activeOrgId, { limit: 50 }),
      ])
      setStatistics(statsResponse?.data ?? null)
      setHistory(historyResponse?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load classification data.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId])

  useEffect(() => {
    load()
  }, [load])

  const filteredHistory = category ? history.filter((item) => item.category === category) : history

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="AI reply classification" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Intelligence"
        title="AI reply classification"
        description="Classify incoming replies by intent and sentiment. AI never sends replies automatically."
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

      {loading ? <LoadingSkeleton height={220} /> : (
        <>
          <div className="scoring-stats">
            <div className="scoring-stat"><strong>{statistics?.total ?? 0}</strong><span>Classified</span></div>
            <div className="scoring-stat"><strong>{statistics?.unclassified ?? 0}</strong><span>Unclassified</span></div>
            {Object.entries(statistics?.byCategory || {}).slice(0, 6).map(([key, value]) => (
              <div className="scoring-stat" key={key}>
                <strong>{value}</strong><span>{key.replace(/_/g, ' ')}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
            <Select hideLabel label="Category" value={category} onChange={(event) => setCategory(event.target.value)} options={CATEGORY_OPTIONS} style={{ maxWidth: 220 }} />
            <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
          </div>

          {filteredHistory.length === 0 ? (
            <EmptyState title="No classifications" description="Classify inbox messages to see intelligence here." />
          ) : (
            <div className="verification-history">
              {filteredHistory.map((item) => (
                <article key={item.id} className="verification-history__row">
                  <div className="verification-history__main">
                    <Badge tone={item.sentiment === 'POSITIVE' ? 'info' : item.sentiment === 'NEGATIVE' ? 'danger' : 'neutral'}>{item.category}</Badge>
                    <span className="scoring-muted">{item.sentiment}</span>
                    <span className="scoring-muted">Confidence: {Math.round((item.confidence || 0) * 100)}%</span>
                  </div>
                  <p className="verification-history__explanation">{item.explanation || 'No explanation.'}</p>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default AiClassificationPage
