import { CheckCircle2, Clock3, Globe2, XCircle } from 'lucide-react'

function Stat({ icon: Icon, label, value, tone = '' }) {
  return (
    <div className={`enrichment-stat ${tone}`}>
      <Icon size={16} aria-hidden="true" />
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}

/**
 * Small, factual summary built only from persisted enrichment records and the
 * latest website snapshot.
 */
export function EnrichmentSummary({ suggestions = [], history = [], snapshot = null, jobs = [] }) {
  const pending = suggestions.length
  const accepted = history.filter((item) => item.verificationStatus === 'ACCEPTED').length
  const rejected = history.filter((item) => item.verificationStatus === 'REJECTED').length
  const lastJob = jobs[0] || null

  return (
    <section className="card enrichment-card" aria-label="Enrichment summary">
      <div className="enrichment-card__head">
        <div>
          <h3>Enrichment summary</h3>
          <p className="enrichment-muted">
            {lastJob
              ? `Last run ${new Date(lastJob.createdAt).toLocaleString()}`
              : 'No enrichment job has been run for this lead.'}
          </p>
        </div>
        <Globe2 size={18} aria-hidden="true" />
      </div>

      <div className="enrichment-stats">
        <Stat icon={Clock3} label="Pending review" value={pending} />
        <Stat icon={CheckCircle2} label="Accepted fields" value={accepted} tone="is-ok" />
        <Stat icon={XCircle} label="Rejected fields" value={rejected} tone="is-muted" />
        <Stat
          icon={Globe2}
          label="Website status"
          value={snapshot ? (snapshot.websiteAvailable ? 'Reachable' : 'Unavailable') : 'Not checked'}
          tone={snapshot ? (snapshot.websiteAvailable ? 'is-ok' : 'is-warn') : ''}
        />
      </div>
    </section>
  )
}

export default EnrichmentSummary
