import { api, API_BASE_URL, ApiError } from '../../../services/api'

function orgQuery(orgId) {
  return `organizationId=${encodeURIComponent(orgId)}`
}

function readCookie(name) {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

async function csrfToken() {
  const existing = readCookie('csrfToken')
  if (existing) return existing
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  })
  const payload = await response.json().catch(() => null)
  return payload?.data?.csrfToken ?? readCookie('csrfToken')
}

function parseSseBlock(block) {
  const lines = block.split(/\r?\n/)
  let event = 'message'
  const data = []
  for (const line of lines) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) data.push(line.slice(5).trim())
  }
  if (!data.length) return null
  try {
    return { event, data: JSON.parse(data.join('\n')) }
  } catch {
    return null
  }
}

export const aiAssistantService = {
  chat: (orgId, payload, onEvent) =>
    (async () => {
      const token = await csrfToken()
      const response = await fetch(`${API_BASE_URL}/api/ai-assistant/chat?${orgQuery(orgId)}`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'text/event-stream',
          'Content-Type': 'application/json',
          ...(token ? { 'X-CSRF-Token': token } : {}),
        },
        body: JSON.stringify({ organizationId: orgId, stream: true, ...payload }),
      })

      const contentType = response.headers.get('content-type') || ''
      if (!response.ok) {
        const errorPayload = contentType.includes('application/json')
          ? await response.json().catch(() => null)
          : null
        throw new ApiError(
          errorPayload?.message || `Request failed with status ${response.status}`,
          response.status,
          errorPayload,
        )
      }

      if (!contentType.includes('text/event-stream') || !response.body) {
        const payloadJson = await response.json()
        onEvent?.({ event: 'done', data: payloadJson?.data || payloadJson })
        return payloadJson?.data || payloadJson
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let finalPayload = null
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let boundary = buffer.indexOf('\n\n')
        while (boundary >= 0) {
          const block = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const parsed = parseSseBlock(block)
          if (parsed) {
            onEvent?.(parsed)
            if (parsed.event === 'done') finalPayload = parsed.data
          }
          boundary = buffer.indexOf('\n\n')
        }
      }
      return finalPayload
    })(),

  listConversations: (orgId) => api.get(`/api/v1/ai-assistant/conversations?${orgQuery(orgId)}`),
  getConversation: (id, orgId) => api.get(`/api/v1/ai-assistant/conversations/${id}?${orgQuery(orgId)}`),
  deleteConversation: (id, orgId) => api.delete(`/api/v1/ai-assistant/conversations/${id}?${orgQuery(orgId)}`),
  clearConversation: (id, orgId) =>
    api.post(`/api/v1/ai-assistant/conversations/${id}/clear?${orgQuery(orgId)}`, { organizationId: orgId }),
  listRecommendations: (orgId, status = 'ACTIVE') =>
    api.get(`/api/v1/ai-assistant/recommendations?${orgQuery(orgId)}&status=${encodeURIComponent(status)}`),
  dismissRecommendation: (id, orgId) =>
    api.post(`/api/v1/ai-assistant/recommendations/${id}/dismiss?${orgQuery(orgId)}`, { organizationId: orgId }),
  listActions: (orgId, conversationId) =>
    api.get(
      `/api/v1/ai-assistant/actions?${orgQuery(orgId)}${conversationId ? `&conversationId=${encodeURIComponent(conversationId)}` : ''}`,
    ),
  approveAction: (id, orgId) =>
    api.post(`/api/v1/ai-assistant/actions/${id}/approve?${orgQuery(orgId)}`, { organizationId: orgId }),
  rejectAction: (id, orgId) =>
    api.post(`/api/v1/ai-assistant/actions/${id}/reject?${orgQuery(orgId)}`, { organizationId: orgId }),
}

export default aiAssistantService
