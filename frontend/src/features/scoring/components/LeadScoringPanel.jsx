import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../../components/common/Button'
import { EmptyState } from '../../../components/common/EmptyState'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { AiRecommendationPanel } from '../components/AiRecommendationPanel'
import { ScoreBreakdown } from '../components/ScoreBreakdown'
import { ScoringHistory } from '../components/ScoringHistory'
import { scoringService } from '../services/scoringService'
import { categoryMeta, formatScore, isOutdatedScore } from '../utils/scoring'

export function LeadScoringPanel({ lead, organizationId }) {
  const [score, setScore] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [scoring, setScoring] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (!lead?.id || !organizationId) return
    setLoading(true)
    setError('')
    try {
      const [scoreResponse, historyResponse] = await Promise.all([
        scoringService.getLeadScore(lead.id, organizationId),
        scoringService.getLeadHistory(lead.id, organizationId, { limit: 20 }),
      ])
      setScore(scoreResponse?.data?.score ?? null)
      setHistory(historyResponse?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load the lead score.')
    } finally {
      setLoading(false)
    }
  }, [lead?.id, organizationId])

  useEffect(() => {
    load()
  }, [load])

  async function rescore(force = true) {
    if (!lead?.id || !organizationId) return
    setScoring(true)
    setError('')
    setNotice('')
    try {
      const response = await scoringService.scoreLead(lead.id, organizationId, {
        useAi: false,
        force,
      })
      setScore(response?.data?.score ?? score)
      setNotice(
        response?.data?.deduplicated
          ? 'The stored score is still current. No new run was created.'
          : 'A new score was calculated and saved.',
      )
      const historyResponse = await scoringService.getLeadHistory(lead.id, organizationId, { limit: 20 })
      setHistory(historyResponse?.data?.items ?? [])
    } catch (scoreError) {
      setError(scoreError?.message || 'Unable to score this lead.')
    } finally {
      setScoring(false)
    }
  }

  if (!organizationId) {
    return <EmptyState title="Select an organization" description="Scoring is scoped to an organization." />
  }

  return (
    <div className="scoring-panel">
      <div className="scoring-panel__head">
        <div>
          <h3>AI lead score</h3>
          <p className="scoring-muted">
            Deterministic score from 0 to 100. AI narration is optional and never changes the number.
          </p>
        </div>
        <Button variant="primary" size="sm" loading={scoring} onClick={() => rescore(true)}>
          Rescore
        </Button>
      </div>

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      {loading ? (
        <LoadingSkeleton height={240} />
      ) : !score ? (
        <EmptyState
          title="No score yet"
          description="Score this lead to calculate fit, potential and a recommendation."
          action={
            <Button variant="primary" size="sm" loading={scoring} onClick={() => rescore(true)}>
              Score lead
            </Button>
          }
        />
      ) : (
        <>
          <div className="scoring-panel__score">
            <span className={`badge badge--${categoryMeta(score.category).tone}`}>
              {categoryMeta(score.category).label}
            </span>
            <strong>{formatScore(score.totalScore)}</strong>
            {isOutdatedScore(score) ? <span className="badge badge--warning">Outdated</span> : null}
          </div>
          {isOutdatedScore(score) ? (
            <p className="scoring-muted">
              Lead or verification data changed after this score. Rescore to update it.
            </p>
          ) : null}
          <ScoreBreakdown score={score} />
          <AiRecommendationPanel score={score} />
          <ScoringHistory items={history} />
        </>
      )}
    </div>
  )
}

export default LeadScoringPanel
