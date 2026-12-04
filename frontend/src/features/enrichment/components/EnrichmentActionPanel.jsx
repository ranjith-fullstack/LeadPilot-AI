import { RefreshCw, Sparkles } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { ENRICHMENT_FIELD_OPTIONS } from '../utils/enrichment'

/**
 * Controls for starting or retrying enrichment. The website field is editable so
 * a lead that stores only a domain, or no website yet, can still be checked
 * against an explicit public URL.
 */
export function EnrichmentActionPanel({
  website,
  onWebsiteChange,
  fields,
  onToggleField,
  onStart,
  onRetry,
  busy = false,
  job = null,
  disabled = false,
  notice = '',
  error = '',
}) {
  const terminalFailed = job && (job.status === 'FAILED' || job.status === 'CANCELLED')
  const running = job && (job.status === 'QUEUED' || job.status === 'RUNNING')
  const canStart = fields.length > 0 && website.trim() !== '' && !busy && !running

  return (
    <section className="card enrichment-card" aria-label="Enrichment actions">
      <div className="enrichment-card__head">
        <div>
          <h3>Enrich company</h3>
          <p className="enrichment-muted">
            Only public pages on the company website are read. Nothing is written to the lead until you accept a
            suggestion.
          </p>
        </div>
        <Sparkles size={18} aria-hidden="true" />
      </div>

      <Input
        label="Company website"
        value={website}
        onChange={(event) => onWebsiteChange(event.target.value)}
        placeholder="https://example.com"
        hint="The website or domain is validated before any request is made."
        disabled={running || disabled}
      />

      <fieldset className="enrichment-fields" disabled={running || disabled}>
        <legend className="field__label">What to collect</legend>
        {ENRICHMENT_FIELD_OPTIONS.map((option) => (
          <label key={option.value} className="enrichment-field-option">
            <input
              type="checkbox"
              checked={fields.includes(option.value)}
              onChange={() => onToggleField(option.value)}
            />
            <span>
              <strong>{option.label}</strong>
              <small>{option.description}</small>
            </span>
          </label>
        ))}
      </fieldset>

      {notice ? <p className="enrichment-notice" role="status">{notice}</p> : null}
      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

      <div className="enrichment-actions">
        <Button
          variant="primary"
          leadingIcon={Sparkles}
          loading={busy}
          disabled={!canStart || disabled}
          onClick={() => onStart?.()}
        >
          {running ? 'Enrichment running…' : 'Enrich company'}
        </Button>
        {terminalFailed ? (
          <Button variant="secondary" leadingIcon={RefreshCw} onClick={() => onRetry?.()} disabled={disabled}>
            Retry
          </Button>
        ) : null}
      </div>
    </section>
  )
}

export default EnrichmentActionPanel
