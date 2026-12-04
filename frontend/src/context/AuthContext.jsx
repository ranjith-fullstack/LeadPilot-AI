import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from '../services/api'
import { API_BASE_URL } from '../services/api'

const AuthContext = createContext(null)

const CSRF_COOKIE = 'csrfToken'

function readCookie(name) {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

async function ensureCsrfToken() {
  let token = readCookie(CSRF_COOKIE)
  if (token) return token
  const res = await api.get('/api/v1/auth/csrf', { credentials: 'include' })
  return res?.data?.csrfToken ?? readCookie(CSRF_COOKIE)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  const [status, setStatus] = useState('loading') // loading | authenticated | unauthenticated
  const refreshPromise = useRef(null)

  const refresh = useCallback(async () => {
    if (refreshPromise.current) return refreshPromise.current
    const p = (async () => {
      try {
        const csrf = await ensureCsrfToken()
        const res = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
          },
          body: '{}',
        })
        if (!res.ok) throw new Error('refresh failed')
        const payload = await res.json()
        setAccessToken(payload.data.accessToken)
        setUser(payload.data.user)
        setStatus('authenticated')
        return payload.data.accessToken
      } catch (e) {
        setAccessToken(null)
        setUser(null)
        setStatus('unauthenticated')
        throw e
      } finally {
        refreshPromise.current = null
      }
    })()
    refreshPromise.current = p
    return p
  }, [])

  useEffect(() => {
    refresh().catch(() => {})
  }, [refresh])

  const login = useCallback(async ({ email, password, mfaCode }) => {
    const csrf = await ensureCsrfToken()
    const res = await api.post('/api/v1/auth/login', { email, password, ...(mfaCode ? { mfaCode } : {}) }, {
      credentials: 'include',
      headers: { 'X-CSRF-Token': csrf },
    })
    setAccessToken(res.data.accessToken)
    setUser(res.data.user)
    setStatus('authenticated')
    return res.data
  }, [])

  const register = useCallback(async (payload) => {
    const csrf = await ensureCsrfToken()
    const res = await api.post('/api/v1/auth/register', payload, {
      credentials: 'include',
      headers: { 'X-CSRF-Token': csrf },
    })
    return res.data
  }, [])

  const logout = useCallback(async () => {
    try {
      const csrf = await ensureCsrfToken()
      await api.post('/api/v1/auth/logout', undefined, {
        credentials: 'include',
        headers: { 'X-CSRF-Token': csrf },
      })
    } catch {
      /* ignore */
    }
    setAccessToken(null)
    setUser(null)
    setStatus('unauthenticated')
  }, [])

  const logoutAll = useCallback(async () => {
    const csrf = await ensureCsrfToken()
    await api.post('/api/v1/auth/logout-all', undefined, {
      credentials: 'include',
      headers: { 'X-CSRF-Token': csrf, Authorization: `Bearer ${accessToken}` },
    })
    setAccessToken(null)
    setUser(null)
    setStatus('unauthenticated')
  }, [accessToken])

  const value = useMemo(() => ({
    user,
    accessToken,
    status,
    isAuthenticated: status === 'authenticated',
    login,
    register,
    logout,
    logoutAll,
    refresh,
  }), [user, accessToken, status, login, register, logout, logoutAll, refresh])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
