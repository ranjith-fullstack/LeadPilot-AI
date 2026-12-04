import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import {
  resolveTheme,
  readStoredTheme,
  THEME_STORAGE_KEY,
} from '../config/theme'

const DARK_QUERY = '(prefers-color-scheme: dark)'

function getPrefersDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia(DARK_QUERY).matches
}

/**
 * Theme provider state shared by the app. The concrete theme is written to
 * <html data-theme> so every token resolves consistently.
 */
export function useThemeState() {
  const [mode, setModeState] = useState(() => readStoredTheme())
  const [prefersDark, setPrefersDark] = useState(() => getPrefersDark())

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined

    const media = window.matchMedia(DARK_QUERY)
    const onChange = (event) => setPrefersDark(event.matches)

    setPrefersDark(media.matches)
    if (media.addEventListener) {
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    }
    media.addListener?.(onChange)
    return () => media.removeListener?.(onChange)
  }, [])

  const setMode = useCallback((nextMode) => {
    setModeState(nextMode)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextMode)
    } catch {
      /* preference is session-only when storage is blocked */
    }
  }, [])

  const resolvedTheme = resolveTheme(mode, prefersDark)

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = resolvedTheme
    root.style.colorScheme = resolvedTheme

    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute(
        'content',
        resolvedTheme === 'dark' ? '#080b12' : '#f5f6fa',
      )
    }
  }, [resolvedTheme])

  return { mode, setMode, resolvedTheme }
}

const ThemeContext = createContext(null)

export function ThemeProvider({ children }) {
  const value = useThemeState()
  return createElement(ThemeContext.Provider, { value }, children)
}

export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used inside <ThemeProvider>')
  }
  return context
}
