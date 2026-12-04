import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Check } from 'lucide-react'
import { cx } from '../../utils/cx'

const DropdownContext = createContext(null)

/**
 * Accessible menu primitive.
 *
 * <Dropdown trigger={<IconButton …/>} menuLabel="…">
 *   <DropdownItem icon={Settings} onSelect={…}>Settings</DropdownItem>
 * </Dropdown>
 */
export function Dropdown({
  trigger,
  children,
  align = 'end',
  menuLabel = 'Menu',
  menuRole = 'menu',
  className,
  menuClassName,
}) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const menuId = useId()

  const focusTrigger = useCallback(() => {
    rootRef.current
      ?.querySelector('[aria-haspopup="menu"]')
      ?.focus?.()
  }, [])

  const closeMenu = useCallback(
    ({ restoreFocus = true } = {}) => {
      setOpen(false)
      if (restoreFocus) {
        // Wait for React to commit the closed state before restoring focus.
        window.requestAnimationFrame?.(focusTrigger)
      }
    },
    [focusTrigger],
  )

  const openMenu = useCallback(() => setOpen(true), [])
  const toggle = useCallback(() => setOpen((value) => !value), [])

  useEffect(() => {
    if (!open) return undefined

    if (menuRole === 'menu') {
      const firstItem = menuRef.current?.querySelector(
        '[role="menuitem"]:not([disabled])',
      )
      firstItem?.focus()
    }

    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, closeMenu, menuRole])

  const handleMenuKeyDown = (event) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return

    const items = Array.from(
      menuRef.current?.querySelectorAll('[role="menuitem"]:not([disabled])') ??
        [],
    )
    if (items.length === 0) return

    event.preventDefault()
    const currentIndex = items.indexOf(document.activeElement)
    let nextIndex = 0

    if (event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % items.length
    if (event.key === 'ArrowUp') {
      nextIndex = currentIndex <= 0 ? items.length - 1 : currentIndex - 1
    }
    if (event.key === 'End') nextIndex = items.length - 1
    if (event.key === 'Home') nextIndex = 0

    items[nextIndex]?.focus()
  }

  const triggerNode = isValidElement(trigger)
    ? cloneElement(trigger, {
        onClick: (event) => {
          trigger.props.onClick?.(event)
          toggle()
        },
        onKeyDown: (event) => {
          trigger.props.onKeyDown?.(event)
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            openMenu()
          }
        },
        'aria-haspopup': menuRole,
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
      })
    : trigger

  return (
    <DropdownContext.Provider value={{ closeMenu }}>
      <span className={cx('dropdown', className)} ref={rootRef}>
        {triggerNode}
        {open ? (
          <div
            ref={menuRef}
            id={menuId}
            role={menuRole}
            aria-label={menuLabel}
            className={cx('dropdown__menu', `dropdown__menu--${align}`, menuClassName)}
            onKeyDown={menuRole === 'menu' ? handleMenuKeyDown : undefined}
          >
            {children}
          </div>
        ) : null}
      </span>
    </DropdownContext.Provider>
  )
}

export function DropdownItem({
  children,
  icon: Icon,
  description,
  onSelect,
  disabled = false,
  danger = false,
  selected = false,
  closeOnSelect = true,
  className,
}) {
  const context = useContext(DropdownContext)

  return (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={cx(
        'dropdown__item',
        danger && 'dropdown__item--danger',
        selected && 'is-selected',
        className,
      )}
      disabled={disabled}
      aria-disabled={disabled || undefined}
      onClick={(event) => {
        if (disabled) return
        onSelect?.(event)
        if (closeOnSelect) {
          context?.closeMenu()
        }
      }}
    >
      {Icon ? <Icon className="dropdown__icon" size={16} aria-hidden="true" /> : null}
      <span className="dropdown__text">
        <span className="dropdown__label">{children}</span>
        {description ? (
          <span className="dropdown__description">{description}</span>
        ) : null}
      </span>
      {selected ? (
        <Check className="dropdown__check" size={15} aria-hidden="true" />
      ) : null}
    </button>
  )
}

export function DropdownLabel({ children }) {
  return <p className="dropdown__section-label">{children}</p>
}

export function DropdownSeparator() {
  return <div className="dropdown__separator" role="separator" />
}

export function DropdownHeader({ children }) {
  return <div className="dropdown__header">{children}</div>
}

/** Close the nearest dropdown from custom (non-menu-item) content. */
export function useDropdownClose() {
  const context = useContext(DropdownContext)
  return context?.closeMenu
}

export default Dropdown
