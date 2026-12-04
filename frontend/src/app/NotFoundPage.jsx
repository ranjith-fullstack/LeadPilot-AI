import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Compass, LifeBuoy } from 'lucide-react'

export function NotFoundPage() {
  const location = useLocation()

  useEffect(() => {
    document.title = 'Page not found · LeadPilot AI'
  }, [])

  return (
    <div className="page not-found-page">
      <div className="not-found">
        <div className="not-found__visual" aria-hidden="true">
          <span className="not-found__orbit" />
          <span className="not-found__compass">
            <Compass size={30} />
          </span>
          <span className="not-found__code">404</span>
        </div>

        <p className="eyebrow">Navigation</p>
        <h1 className="type-page not-found__title">
          This route drifted off course
        </h1>
        <p className="not-found__description">
          The page you requested does not exist in this build. It may have moved,
          or the address may be incorrect. Use the navigation to get back to a
          real surface.
        </p>

        <div className="not-found__actions">
          <Link to="/" className="btn btn--primary">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to overview
          </Link>
          <Link to="/leads" className="btn btn--secondary">
            Browse leads
          </Link>
        </div>

        <div className="not-found__path">
          <span>Requested path</span>
          <code>{location.pathname}</code>
        </div>

        <p className="not-found__help">
          <LifeBuoy size={14} aria-hidden="true" />
          Only routes shown in the sidebar are available in Module 01.
        </p>
      </div>
    </div>
  )
}

export default NotFoundPage
