import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle2,
  CircleDashed,
  Info,
} from 'lucide-react'
import { Badge } from '../../components/common/Badge'
import { PageHeader } from '../../components/common/PageHeader'
import { getRelatedModules } from './modules'

function statusTone(status) {
  if (status === 'Pending') return 'warning'
  if (status === 'Ready') return 'success'
  return 'neutral'
}

export function ModuleIntroPage({ module }) {
  const Icon = module.icon
  const related = getRelatedModules(module.related)

  return (
    <div className="page module-page">
      <PageHeader
        eyebrow={`Module 01 · ${module.area} preview`}
        title={module.title}
        description={module.intro}
        actions={
          <Badge tone="warning" dot>
            Awaiting implementation
          </Badge>
        }
      />

      <section className="module-hero" aria-labelledby="module-hero-title">
        <div className="module-hero__main">
          <span className="module-hero__icon" aria-hidden="true">
            <Icon size={22} />
          </span>
          <h2 className="type-display module-hero__title" id="module-hero-title">
            {module.heroTitle}
          </h2>
          <p className="module-hero__body">{module.heroBody}</p>
          <ul className="module-hero__status">
            <li>
              <CheckCircle2 size={16} aria-hidden="true" />
              Interface shell complete
            </li>
            <li>
              <CircleDashed size={16} aria-hidden="true" />
              Data & actions pending
            </li>
          </ul>
        </div>

        <div className="module-preview" aria-hidden="true">
          <div className="mini-window">
            <div className="mini-window__toolbar">
              <span className="mini-window__dot" />
              <span className="mini-window__dot" />
              <span className="mini-window__dot" />
              <span className="mini-window__address" />
            </div>
            <div className="mini-window__body">
              <div className="mini-window__sidebar">
                <span className="mini-window__logo" />
                <span className="mini-line mini-line--sm" />
                <span className="mini-line mini-line--sm" />
                <span className="mini-line mini-line--sm is-active" />
                <span className="mini-line mini-line--sm" />
                <span className="mini-line mini-line--sm" />
              </div>
              <div className="mini-window__content">
                <div className="mini-window__heading">
                  <span className="mini-window__title" />
                  <span className="mini-window__pill" />
                </div>
                <div className="mini-window__stats">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="mini-window__rows">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          </div>
          <span className="module-preview__badge">
            <Icon size={13} aria-hidden="true" />
            Interface preview
          </span>
        </div>
      </section>

      <section className="module-section" aria-labelledby="module-capabilities">
        <div className="module-section__head">
          <div>
            <p className="eyebrow">Planned scope</p>
            <h2 className="type-section" id="module-capabilities">
              Capabilities designed for this surface
            </h2>
          </div>
          <Badge tone="neutral">{module.capabilities.length} planned</Badge>
        </div>

        <div className="capability-grid">
          {module.capabilities.map((capability, index) => (
            <article className="capability-card" key={capability.title}>
              <span className="capability-card__index" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3 className="type-card capability-card__title">
                {capability.title}
              </h3>
              <p className="capability-card__description">
                {capability.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      <div className="module-lower">
        <section className="card module-card" aria-labelledby="module-dependencies">
          <header className="module-card__header">
            <h2 className="type-section" id="module-dependencies">
              Dependencies
            </h2>
            <p className="type-small">
              What must exist before this module can ship.
            </p>
          </header>
          <ul className="dependency-list">
            {module.dependencies.map((dependency) => (
              <li className="dependency" key={dependency.label}>
                <span className="dependency__icon" aria-hidden="true">
                  <CircleDashed size={16} />
                </span>
                <div className="dependency__body">
                  <p className="dependency__label">{dependency.label}</p>
                  <p className="dependency__detail">{dependency.detail}</p>
                </div>
                <Badge tone={statusTone(dependency.status)}>
                  {dependency.status}
                </Badge>
              </li>
            ))}
          </ul>
        </section>

        <section className="card module-card" aria-labelledby="module-related">
          <header className="module-card__header">
            <h2 className="type-section" id="module-related">
              Related surfaces
            </h2>
            <p className="type-small">
              Explore the rest of the Module 01 interface.
            </p>
          </header>
          <ul className="related-list">
            {related.map((item) => {
              const RelatedIcon = item.icon
              return (
                <li key={item.key}>
                  <Link className="related-link" to={item.path}>
                    <span className="related-link__icon" aria-hidden="true">
                      <RelatedIcon size={17} />
                    </span>
                    <span className="related-link__label">{item.label}</span>
                    <ArrowRight
                      className="related-link__arrow"
                      size={15}
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              )
            })}
          </ul>
        </section>
      </div>

      <div className="module-callout" role="note">
        <Info size={18} aria-hidden="true" />
        <div>
          <p>
            <strong>This is a deliberate module introduction.</strong> The page
            explains what will be built instead of presenting simulated forms
            or buttons that do nothing.
          </p>
          <p>
            Business logic, live data and actions arrive in later modules. The
            frontend API layer is already prepared — see{' '}
            <Link to="/settings" className="link">
              API connection settings
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  )
}

export default ModuleIntroPage
