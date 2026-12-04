import { useCallback, useEffect, useState } from 'react'

/**
 * Persisted boolean state, useful for UI preferences such as the sidebar.
 * Storage failures are swallowed so the UI keeps working in private mode.
 *
 * @param {string} key
 * @param {boolean} initialValue
 */
export function usePersistentBoolean(key, initialValue = false) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key)
      if (stored === 'true') return true
      if (stored === 'false') return false
    } catch {
      /* ignore */
    }
    return initialValue
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(key, String(value))
    } catch {
      /* ignore */
    }
  }, [key, value])

  const toggle = useCallback(() => setValue((current) => !current), [])

  return [value, setValue, toggle]
}
