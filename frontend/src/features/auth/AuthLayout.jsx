import { Link } from 'react-router-dom'
import { LogoMark as Logo } from '../../components/common/Logo'

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-page">
      <div className="auth-page__brand">
        <Link to="/" className="auth-page__brand-link" aria-label="LeadPilot AI home">
          <Logo size={34} />
          <span>LeadPilot AI</span>
        </Link>
        <div className="auth-page__brand-copy">
          <h1>Turn cold signals into warm conversations.</h1>
          <p>
            A secure workspace for your team to discover, enrich, score and convert
            leads — with AI assistance at every step.
          </p>
        </div>
        <ul className="auth-page__brand-points">
          <li>Encrypted sessions and rotating refresh tokens</li>
          <li>Role-aware access to your pipeline</li>
          <li>Verified email on every account</li>
        </ul>
      </div>
      <div className="auth-page__panel">
        <div className="auth-card">
          <div className="auth-card__header">
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {children}
          {footer && <div className="auth-card__footer">{footer}</div>}
        </div>
      </div>
    </div>
  )
}
