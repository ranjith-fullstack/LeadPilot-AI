import { History } from 'lucide-react'
import { EmptyState } from '../../../components/common/EmptyState'
import { categoryMeta } from '../utils/scoring'

export function ScoringHistory({ items = [], loading = false }) {
  if (loading) return null
  if (!items.length) {
    return <EmptyState compact icon={History} title="No scoring history" description="Score this lead to create the first run." />
  }

  return (
    <section className="scoring-history" aria-label="Scoring history">
      <h3>Scoring history</h3>
      <ul>
        {items.map((item) => {
          const meta = categoryMeta(item.newCategory || item.category)
          return (
            <li key={item.id}>
              <span className={`badge badge--${meta.tone}`}>{meta.label}</span>
              <span>{item.newScore ?? item.totalScore}/100</span>
              <span className="scoring-muted">
                {item.method || item.scoringMethod} · {new Date(item.createdAt).toLocaleString()}
              </span>
              {item.reason ? <span className="scoring-muted">Reason: {item.reason}</span> : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default ScoringHistory
