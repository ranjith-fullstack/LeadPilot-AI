import { Activity, AlertTriangle, AtSign, HelpCircle, MailCheck, ShieldQuestion } from 'lucide-react'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'

function Stat({ icon: Icon, label, value, tone = '' }) {
  return (
    <div className={`verification-stat ${tone}`}>
      <Icon size={16} aria-hidden="true" />
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}

/**
 * Independent metrics from the latest check per lead. They are intentionally
 * not combined into one "verified" number.
 */
export function VerificationSummary({ summary, loading = false, error = '' }) {
  if (loading && !summary) return <LoadingSkeleton height={140} />
  if (error) {
    return (
      <p className="auth-form__error" role="alert">
        {error}
      </p>
    )
  }

  const data = summary || {}
  return (
    <section className="card verification-card" aria-label="Verification summary">
      <div className="verification-card__head">
        <div>
          <h3>Verification overview</h3>
          <p className="verification-muted">
            Latest check per lead. These are separate technical counts, not a single
            deliverability score.
          </p>
        </div>
        <Activity size={18} aria-hidden="true" />
      </div>

      <div className="verification-stats">
        <Stat icon={MailCheck} label="Leads checked" value={data.totalChecked ?? 0} />
        <Stat icon={AtSign} label="Syntax valid" value={data.syntaxValidCount ?? 0} />
        <Stat icon={Activity} label="Domain has MX" value={data.mxCount ?? 0} />
        <Stat
          icon={AlertTriangle}
          label="Invalid"
          value={data.invalidCount ?? 0}
          tone={data.invalidCount ? 'is-warn' : ''}
        />
        <Stat icon={HelpCircle} label="Unknown" value={data.unknownCount ?? 0} />
        <Stat icon={ShieldQuestion} label="Disposable" value={data.disposableCount ?? 0} />
        <Stat icon={ShieldQuestion} label="Role-based" value={data.roleBasedCount ?? 0} />
        <Stat icon={MailCheck} label="Leads with email" value={data.leadsWithEmail ?? 0} />
      </div>

      <p className="verification-disclaimer">
        Mailbox existence is <strong>never confirmed</strong> by this module. Syntax and MX
        records are technical signals only.
      </p>
    </section>
  )
}

export default VerificationSummary
