import { cx } from '../../../utils/cx'

export function Panel({
  title,
  description,
  action,
  children,
  className,
  bodyClassName,
  footer,
  id,
}) {
  return (
    <section className={cx('card', 'panel', className)} aria-labelledby={id}>
      <header className="panel__header">
        <div className="panel__heading">
          <h2 className="type-section panel__title" id={id}>
            {title}
          </h2>
          {description ? (
            <p className="panel__description">{description}</p>
          ) : null}
        </div>
        {action ? <div className="panel__action">{action}</div> : null}
      </header>
      <div className={cx('panel__body', bodyClassName)}>{children}</div>
      {footer ? <footer className="panel__footer">{footer}</footer> : null}
    </section>
  )
}

export default Panel
