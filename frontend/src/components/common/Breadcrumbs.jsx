import { Link } from 'react-router-dom'
import { ChevronRight, House } from 'lucide-react'
import { cx } from '../../utils/cx'

/**
 * Breadcrumb trail. Intermediate section labels are non-interactive because
 * this build has no section index routes.
 */
export function Breadcrumbs({ items = [], className }) {
  if (items.length === 0) return null

  return (
    <nav className={cx('breadcrumbs', className)} aria-label="Breadcrumb">
      <ol className="breadcrumbs__list">
        <li className="breadcrumbs__item">
          <Link to="/" className="breadcrumbs__home" aria-label="Overview">
            <House size={14} aria-hidden="true" />
          </Link>
        </li>
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          return (
            <li className="breadcrumbs__item" key={`${item.label}-${index}`}>
              <ChevronRight
                className="breadcrumbs__separator"
                size={13}
                aria-hidden="true"
              />
              {item.to && !isLast ? (
                <Link className="breadcrumbs__link" to={item.to}>
                  {item.label}
                </Link>
              ) : (
                <span
                  className="breadcrumbs__current"
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.label}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default Breadcrumbs
