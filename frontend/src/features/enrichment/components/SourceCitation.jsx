import { ExternalLink } from 'lucide-react'
import { formatConfidence, hostnameOf, sourceTypeLabel } from '../utils/enrichment'

/**
 * Every suggested value carries the exact page it came from plus confidence and
 * collection type. The URL is shown in full and opens in a new tab.
 */
export function SourceCitation({ sourceUrl, sourceType, confidence, collectedAt }) {
  const host = hostnameOf(sourceUrl)
  return (
    <div className="source-citation">
      <div className="source-citation__row">
        <span className="source-citation__label">Source</span>
        {sourceUrl ? (
          <a className="link source-citation__link" href={sourceUrl} target="_blank" rel="noreferrer noopener">
            <ExternalLink size={13} aria-hidden="true" />
            {host || sourceUrl}
          </a>
        ) : (
          <span className="enrichment-muted">Unavailable</span>
        )}
      </div>
      <div className="source-citation__meta">
        <span>{sourceTypeLabel(sourceType)}</span>
        <span>Confidence {formatConfidence(confidence)}</span>
        {collectedAt ? <span>Collected {new Date(collectedAt).toLocaleString()}</span> : null}
      </div>
      {sourceUrl ? <p className="source-citation__url">{sourceUrl}</p> : null}
    </div>
  )
}

export default SourceCitation
