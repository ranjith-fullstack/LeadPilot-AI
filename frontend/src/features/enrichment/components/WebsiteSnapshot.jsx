import { Globe2, Link2, ShieldCheck } from 'lucide-react'

function valueOrUnavailable(value) {
  if (value === null || value === undefined || value === '') return 'Unavailable'
  if (typeof value === 'boolean') return value ? 'Available' : 'Not available'
  return String(value)
}

function SnapshotField({ label, children }) {
  return (
    <div className="website-snapshot__field">
      <span className="website-snapshot__label">{label}</span>
      <span className="website-snapshot__value">{children}</span>
    </div>
  )
}

/**
 * Shows the persisted result of the last website check. Every value comes from
 * the backend snapshot; nothing is inferred in the browser.
 */
export function WebsiteSnapshot({ snapshot }) {
  if (!snapshot) {
    return (
      <section className="card enrichment-card" aria-label="Website snapshot">
        <div className="enrichment-card__head">
          <h3>Website intelligence</h3>
          <Globe2 size={18} aria-hidden="true" />
        </div>
        <p className="enrichment-muted">No website has been checked for this lead yet.</p>
      </section>
    )
  }

  return (
    <section className="card enrichment-card" aria-label="Website snapshot">
      <div className="enrichment-card__head">
        <div>
          <h3>Website intelligence</h3>
          <p className="enrichment-muted">Last checked {new Date(snapshot.checkedAt).toLocaleString()}</p>
        </div>
        <span className={`enrichment-pill ${snapshot.websiteAvailable ? 'is-ok' : 'is-warn'}`}>
          <ShieldCheck size={14} aria-hidden="true" />
          {snapshot.websiteAvailable ? 'Website reachable' : 'Website unavailable'}
        </span>
      </div>

      {snapshot.errorMessage ? (
        <p className="enrichment-inline-error" role="status">
          {snapshot.errorMessage}
        </p>
      ) : null}

      <div className="website-snapshot__grid">
        <SnapshotField label="HTTP status">{valueOrUnavailable(snapshot.httpStatus)}</SnapshotField>
        <SnapshotField label="Website">{valueOrUnavailable(snapshot.website)}</SnapshotField>
        <SnapshotField label="Page title">{valueOrUnavailable(snapshot.pageTitle)}</SnapshotField>
        <SnapshotField label="Meta description">{valueOrUnavailable(snapshot.metaDescription)}</SnapshotField>
        <SnapshotField label="Canonical URL">{valueOrUnavailable(snapshot.canonicalUrl)}</SnapshotField>
        <SnapshotField label="Language">{valueOrUnavailable(snapshot.language)}</SnapshotField>
        <SnapshotField label="Robots policy">{valueOrUnavailable(snapshot.robotsStatus)}</SnapshotField>
        <SnapshotField label="Sitemap">{valueOrUnavailable(snapshot.sitemapAvailable)}</SnapshotField>
        <SnapshotField label="Contact page">
          {snapshot.contactPageUrl ? (
            <a className="link" href={snapshot.contactPageUrl} target="_blank" rel="noreferrer noopener">
              <Link2 size={13} aria-hidden="true" /> {snapshot.contactPageUrl}
            </a>
          ) : (
            valueOrUnavailable(snapshot.contactPageUrl)
          )}
        </SnapshotField>
        <SnapshotField label="Contact page available">
          {valueOrUnavailable(snapshot.contactPageAvailable)}
        </SnapshotField>
      </div>
    </section>
  )
}

export default WebsiteSnapshot
