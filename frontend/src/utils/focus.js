const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

/**
 * Return the visible, enabled focusable elements inside a container.
 * @param {HTMLElement | null} container
 * @returns {HTMLElement[]}
 */
export function getFocusable(container) {
  if (!container) return []

  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      element.getAttribute('aria-hidden') !== 'true' &&
      !element.closest('[hidden]') &&
      !element.hasAttribute('disabled'),
  )
}

/**
 * Keep Tab / Shift+Tab focus inside a dialog-like container.
 * @param {KeyboardEvent} event
 * @param {HTMLElement | null} container
 */
export function trapTabKey(event, container) {
  if (event.key !== 'Tab') return

  const focusable = getFocusable(container)
  if (focusable.length === 0) {
    event.preventDefault()
    container?.focus()
    return
  }

  const first = focusable[0]
  const last = focusable[focusable.length - 1]
  const active = document.activeElement

  if (event.shiftKey && (active === first || active === container)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first.focus()
  }
}
