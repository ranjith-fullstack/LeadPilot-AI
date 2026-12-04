import { Gauge, RefreshCw, Target } from 'lucide-react'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { Panel } from '../../../features/dashboard/components/Panel'
import { categoryMeta, formatScore, sortCategoryCounts } from '../utils/scoring'

export function ScoringSummary({ statistics, loading = false, error = '' }) {
  if (loading && !statistics) return <LoadingSkeleton height={160} />
  if (error) return <p className="auth-form__error" role="alert">{error}</p>

  const data = statistics || {}
  const distribution = sortCategoryCounts(data.distribution || [])
  const maxCount = Math.max(1, ...distribution.map((item) => item.count || 0))

  return (
    <Panel
      title="Scoring overview"
      description="Deterministic fit and potential scores. AI narration is optional and never changes the number."
      action={<Gauge size={18} aria-hidden="true" />}
    >
      <div className="scoring-stats">
        <div className="scoring-stat">
          <strong>{data.scoredLeads ?? 0}</strong>
          <span>Leads scored</span>
        </div>
        <div className="scoring-stat">
          <strong>{data.averageScore === null || data.averageScore === undefined ? '—' : data.averageScore}</strong>
          <span>Average score</span>
        </div>
        <div className="scoring-stat">
          <strong>{data.outdatedCount ?? 0}</strong>
          <span>Outdated scores</span>
        </div>
        <div className="scoring-stat">
          <strong>{data.unscoredLeads ?? 0}</strong>
          <span>Unscored leads</span>
        </div>
      </div>

      <div className="scoring-distribution" aria-label="Score distribution">
        {distribution.map((item) => {
          const meta = categoryMeta(item.key)
          const width = Math.max(4, Math.round(((item.count || 0) / maxCount) * 100))
          return (
            <div key={item.key} className="scoring-distribution__row">
              <span className="scoring-distribution__label">
                <span className={`badge badge--${meta.tone}`}>{meta.label}</span>
              </span>
              <div className="scoring-distribution__bar">
                <div
                  className={`scoring-distribution__fill scoring-distribution__fill--${meta.tone}`}
                  style={{ width: `${width}%` }}
                  role="presentation"
                />
              </div>
              <span className="scoring-distribution__count">{item.count || 0}</span>
            </div>
          )
        })}
      </div>

      <p className="scoring-muted">
        <Target size={13} aria-hidden="true" /> Scores are calculated from stored lead, website and verification data.
        Mailbox existence is never confirmed.
      </p>
    </Panel>
  )
}

export default ScoringSummary
