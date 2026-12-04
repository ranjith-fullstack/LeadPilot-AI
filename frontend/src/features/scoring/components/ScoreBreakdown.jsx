import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { categoryMeta, factorPercent } from '../utils/scoring'

export function ScoreBreakdown({ score, loading = false }) {
  if (loading && !score) return <LoadingSkeleton height={220} />
  if (!score) {
    return <p className="scoring-muted">No score has been calculated for this lead yet.</p>
  }

  const factors = Array.isArray(score.factors) ? score.factors : []

  return (
    <section className="scoring-breakdown" aria-label="Score breakdown">
      <header className="scoring-breakdown__head">
        <div>
          <h3>Score breakdown</h3>
          <p className="scoring-muted">
            {score.totalScore}/100 · {categoryMeta(score.category).label} · {score.confidence}
          </p>
        </div>
        {score.isOutdated ? (
          <span className="badge badge--warning">Outdated</span>
        ) : null}
      </header>

      <ul className="scoring-factor-list">
        {factors.map((factor) => {
          const percent = factorPercent(factor)
          return (
            <li key={factor.factorKey} className="scoring-factor">
              <div className="scoring-factor__head">
                <strong>{factor.label}</strong>
                <span>
                  {factor.points}/{factor.weightMax}
                </span>
              </div>
              <div className="scoring-factor__track" aria-hidden="true">
                <div className="scoring-factor__bar" style={{ width: `${percent}%` }} />
              </div>
              <p className="scoring-factor__rationale">{factor.rationale}</p>
              {factor.missingInfo ? (
                <p className="scoring-factor__missing">{factor.missingInfo}</p>
              ) : null}
              {factor.inferred ? (
                <span className="scoring-factor__inferred">Inferred</span>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default ScoreBreakdown
