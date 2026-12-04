import { Bot } from 'lucide-react'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'

export function AiRecommendationPanel({ score, loading = false }) {
  if (loading && !score) return <LoadingSkeleton height={180} />
  if (!score) return <p className="scoring-muted">Score a lead to see recommendations.</p>

  const analysis = score.analysis || {}
  const method = score.scoringMethod === 'AI_ASSISTED' ? 'AI-assisted' : 'Rule-based'

  return (
    <section className="scoring-ai" aria-label="AI recommendation">
      <header className="scoring-ai__head">
        <Bot size={17} aria-hidden="true" />
        <div>
          <h3>Recommendation</h3>
          <p className="scoring-muted">
            {method} analysis · {score.confidence} · {score.aiAvailable ? 'Ollama available' : 'Deterministic fallback'}
          </p>
        </div>
      </header>

      {analysis.leadSummary ? <p className="scoring-ai__summary">{analysis.leadSummary}</p> : null}

      {Array.isArray(analysis.whyValuable) && analysis.whyValuable.length ? (
        <div className="scoring-ai__block">
          <h4>Why this lead is valuable</h4>
          <ul>{analysis.whyValuable.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      ) : null}

      {Array.isArray(analysis.businessRequirements) && analysis.businessRequirements.length ? (
        <div className="scoring-ai__block">
          <h4>Possible business requirements</h4>
          <ul>{analysis.businessRequirements.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      ) : null}

      {Array.isArray(analysis.painPoints) && analysis.painPoints.length ? (
        <div className="scoring-ai__block">
          <h4>Possible pain points</h4>
          <ul>{analysis.painPoints.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      ) : null}

      {analysis.recommendedService ? (
        <div className="scoring-ai__block">
          <h4>Recommended service</h4>
          <p>{analysis.recommendedService}</p>
        </div>
      ) : null}

      {analysis.outreachStrategy ? (
        <div className="scoring-ai__block">
          <h4>Outreach strategy</h4>
          <p>{analysis.outreachStrategy}</p>
        </div>
      ) : null}

      {Array.isArray(analysis.lowScoreReasons) && analysis.lowScoreReasons.length ? (
        <div className="scoring-ai__block">
          <h4>Reasons for a lower score</h4>
          <ul>{analysis.lowScoreReasons.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      ) : null}

      {Array.isArray(analysis.missingInformation) && analysis.missingInformation.length ? (
        <div className="scoring-ai__block">
          <h4>Missing information</h4>
          <ul>{analysis.missingInformation.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </div>
      ) : null}

      <p className="scoring-disclaimer">{analysis.disclaimer || 'Inferred from stored data. Verify before acting.'}</p>
    </section>
  )
}

export default AiRecommendationPanel
