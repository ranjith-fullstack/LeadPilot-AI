import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cx } from '../../utils/cx'
import { getFocusable, trapTabKey } from '../../utils/focus'

/**
 * Accessible modal dialog: portal rendering, labelled region, Escape close,
 * focus trap and focus restoration on close.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  className,
  showClose = true,
  closeLabel = 'Close dialog',
  initialFocusRef,
}) {
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useRef(null)
  const previousFocusRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined

    previousFocusRef.current = document.activeElement
    const body = document.body
    const previousOverflow = body.style.overflow
    body.style.overflow = 'hidden'

    const panel = panelRef.current
    const target =
      initialFocusRef?.current || getFocusable(panel)[0] || panel
    window.requestAnimationFrame?.(() => target?.focus?.())
    target?.focus?.()

    return () => {
      body.style.overflow = previousOverflow
      const previous = previousFocusRef.current
      if (previous && typeof previous.focus === 'function') {
        // Restore focus after the dialog is removed from the tree.
        window.requestAnimationFrame?.(() => previous.focus())
        previous.focus()
      }
    }
  }, [open, initialFocusRef])

  useEffect(() => {
    if (!open) return undefined

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose?.()
      }
      if (event.key === 'Tab') {
        trapTabKey(event, panelRef.current)
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)
    return () => document.removeEventListener('keydown', handleKeyDown, true)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <section
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cx('modal', `modal--${size}`, className)}
      >
        <header className="modal__header">
          <div className="modal__heading">
            {title ? (
              <h2 className="modal__title" id={titleId}>
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="modal__description" id={descriptionId}>
                {description}
              </p>
            ) : null}
          </div>
          {showClose ? (
            <button
              type="button"
              className="icon-btn icon-btn--ghost icon-btn--sm modal__close"
              onClick={onClose}
              aria-label={closeLabel}
            >
              <X size={18} aria-hidden="true" />
            </button>
          ) : null}
        </header>

        <div className="modal__body">{children}</div>

        {footer ? <footer className="modal__footer">{footer}</footer> : null}
      </section>
    </div>,
    document.body,
  )
}

export default Modal
