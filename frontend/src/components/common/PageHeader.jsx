import { useEffect } from 'react'
import { cx } from '../../utils/cx'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  meta,
  className,
}) {
  useEffect(() => {
    document.title = title ? `${title} · LeadPilot AI` : 'LeadPilot AI'
  }, [title])

  return (
    <header className={cx('page-header', className)}>
      <div className="page-header__content">
        {eyebrow ? <p className="eyebrow page-header__eyebrow">{eyebrow}</p> : null}
        <h1 className="type-page page-header__title">{title}</h1>
        {description ? (
          <p className="page-header__description">{description}</p>
        ) : null}
        {meta ? <div className="page-header__meta">{meta}</div> : null}
      </div>
      {actions ? <div className="page-header__actions">{actions}</div> : null}
    </header>
  )
}

export default PageHeader
