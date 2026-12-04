export const THEME_STORAGE_KEY = 'leadpilot:theme'

export const THEME_MODES = [
  {
    value: 'light',
    label: 'Light',
    description: 'Bright surfaces for daytime work',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-light palette for focused work',
  },
  {
    value: 'system',
    label: 'System',
    description: 'Match your operating system',
  },
]

/**
 * Resolve a stored theme mode to the concrete theme to render.
 * @param {string} mode
 * @param {boolean} prefersDark
 */
export function resolveTheme(mode, prefersDark) {
  if (mode === 'dark') return 'dark'
  if (mode === 'light') return 'light'
  return prefersDark ? 'dark' : 'light'
}

/** Read the persisted theme preference, guarded for private browsing. */
export function readStoredTheme() {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (value === 'light' || value === 'dark' || value === 'system') {
      return value
    }
  } catch {
    /* storage may be unavailable */
  }
  return 'system'
}
