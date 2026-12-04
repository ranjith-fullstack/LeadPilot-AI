/**
 * Thin API service layer for LeadPilot AI.
 *
 * Module 01 ships the interface only. No page calls this service yet — it is
 * provided so the existing/upcoming backend connection has one predictable
 * home instead of scattering fetch calls through components.
 */

const rawBaseUrl = import.meta.env.VITE_API_BASE_URL ?? ''
export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {number} status
   * @param {unknown} [payload]
   */
  constructor(message, status, payload) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

/**
 * Perform a JSON request against the configured API base URL.
 *
 * @param {string} path
 * @param {RequestInit & { json?: unknown }} [options]
 * @returns {Promise<unknown>}
 */
function readCookie(name) {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

async function ensureCsrfToken() {
  let token = readCookie('csrfToken')
  if (token) return token
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  if (res.ok) {
    const payload = await res.json().catch(() => null)
    token = payload?.data?.csrfToken ?? readCookie('csrfToken')
  }
  return token
}

export async function apiRequest(path, { json, headers, credentials, method, ...options } = {}) {
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
  const verb = (method || options.method || 'GET').toUpperCase()
  const finalHeaders = {
    Accept: 'application/json',
    ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...headers,
  }
  if (verb !== 'GET' && verb !== 'HEAD' && !finalHeaders['X-CSRF-Token'] && !finalHeaders['x-csrf-token']) {
    const csrf = await ensureCsrfToken()
    if (csrf) finalHeaders['X-CSRF-Token'] = csrf
  }
  const response = await fetch(url, {
    ...options,
    method: verb,
    credentials: credentials ?? 'include',
    headers: finalHeaders,
    body: json !== undefined ? JSON.stringify(json) : options.body,
  })

  const isJson = response.headers
    .get('content-type')
    ?.includes('application/json')
  const payload = isJson ? await response.json() : await response.text()

  if (!response.ok) {
    const message =
      (payload && typeof payload === 'object' && payload.message) ||
      `Request failed with status ${response.status}`
    throw new ApiError(message, response.status, payload)
  }

  return payload
}

export const api = {
  get: (path, options) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, json, options) =>
    apiRequest(path, { ...options, method: 'POST', json }),
  put: (path, json, options) =>
    apiRequest(path, { ...options, method: 'PUT', json }),
  patch: (path, json, options) =>
    apiRequest(path, { ...options, method: 'PATCH', json }),
  delete: (path, options) => apiRequest(path, { ...options, method: 'DELETE' }),
}
