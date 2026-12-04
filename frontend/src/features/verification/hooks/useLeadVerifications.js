import { useCallback, useEffect, useRef, useState } from 'react'
import { verificationService } from '../services/verificationService'

/**
 * Loads persisted verification history for one lead. Results are never derived
 * in the browser; every row comes from PostgreSQL through the API.
 */
export function useLeadVerifications(leadId, organizationId, { status = '' } = {}) {
  const [items, setItems] = useState([])
  const [latest, setLatest] = useState(null)
  const [total, setTotal] = useState(0)
  const [originalEmail, setOriginalEmail] = useState(null)
  const [loading, setLoading] = useState(Boolean(leadId && organizationId))
  const [error, setError] = useState('')
  const activeRef = useRef(true)

  const load = useCallback(async () => {
    if (!leadId || !organizationId) {
      setItems([])
      setLatest(null)
      setTotal(0)
      setOriginalEmail(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const response = await verificationService.getLeadVerifications(leadId, organizationId, {
        status: status || undefined,
        limit: 100,
      })
      if (!activeRef.current) return
      const data = response?.data ?? {}
      setItems(data.items ?? [])
      setLatest(data.latest ?? null)
      setTotal(data.total ?? 0)
      setOriginalEmail(data.originalEmail ?? null)
    } catch (loadError) {
      if (activeRef.current) setError(loadError?.message || 'Unable to load verification history.')
    } finally {
      if (activeRef.current) setLoading(false)
    }
  }, [leadId, organizationId, status])

  useEffect(() => {
    activeRef.current = true
    load()
    return () => {
      activeRef.current = false
    }
  }, [load])

  return { items, latest, total, originalEmail, loading, error, reload: load }
}

export default useLeadVerifications
