import { useEffect, useId, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Badge } from '../common/Badge'
import { SearchInput } from '../common/SearchInput'

/**
 * Global search entry point.
 *
 * Module 01 intentionally ships an honest "not connected" state: the field
 * accepts input but never fabricates results. Results arrive with the search
 * API in a later module.
 */
export function GlobalSearch({
  autoFocus = false,
  className,
  onDismiss,
}) {
  const [open, setOpen] = useState(autoFocus)
  const [query, setQuery] = useState('')
  const rootRef = useRef(null)
  const inputRef = useRef(null)
  const popoverId = useId()

  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/.test(navigator.userAgent)
  const shortcut = isMac ? '⌘ K' : 'Ctrl K'

  useEffect(() => {
    const handleShortcut = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  useEffect(() => {
    if (!open) return undefined

    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  useEffect(() => {
    if (autoFocus) {
      window.requestAnimationFrame?.(() => inputRef.current?.focus())
    }
  }, [autoFocus])

  return (
    <div className={`global-search ${className || ''}`} ref={rootRef}>
      <SearchInput
        ref={inputRef}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false)
            inputRef.current?.blur()
            onDismiss?.()
          }
        }}
        placeholder="Search workspace…"
        label="Search across the workspace"
        shortcut={shortcut}
        aria-expanded={open}
        aria-controls={open ? popoverId : undefined}
      />

      {open ? (
        <div
          className="search-popover"
          id={popoverId}
          role="region"
          aria-label="Search status"
        >
          <div className="search-popover__head">
            <span className="search-popover__icon" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <div className="search-popover__copy">
              <p className="search-popover__title">
                {query ? 'No live results yet' : 'Search is not connected yet'}
              </p>
              <p className="search-popover__description">
                {query
                  ? 'This preview does not query a backend. Nothing was searched.'
                  : 'Global search will look across leads, companies, campaigns and conversations once the CRM API is connected.'}
              </p>
            </div>
            <Badge tone="warning">Preview</Badge>
          </div>

          <div className="search-popover__scopes">
            <span className="search-popover__scopes-label">Will search</span>
            <span className="search-scope">Leads</span>
            <span className="search-scope">Companies</span>
            <span className="search-scope">Campaigns</span>
            <span className="search-scope">Conversations</span>
          </div>

          <p className="search-popover__hint">
            Try the interface — results appear here after integration. Press{' '}
            <kbd className="kbd">Esc</kbd> to close.
          </p>
        </div>
      ) : null}
    </div>
  )
}

export default GlobalSearch
