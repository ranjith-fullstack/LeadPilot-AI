import { useCallback, useEffect, useRef, useState } from 'react'
import { enrichmentService } from '../services/enrichmentService'

export const ENRICHMENT_TERMINAL_STATUSES = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'FAILED',
  'CANCELLED',
]

export function isTerminalEnrichmentStatus(status) {
  return ENRICHMENT_TERMINAL_STATUSES.includes(status)
}

/**
 * Loads an enrichment job and keeps polling until it reaches a terminal state.
 * A 403/404 stops polling instead of retrying a request that cannot succeed.
 */
export function useEnrichmentJob(jobId, organizationId, { intervalMs = 1500 } = {}) {
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(Boolean(jobId && organizationId))
  const [error, setError] = useState('')
  const timerRef = useRef(null)
  const activeRef = useRef(false)

  const load = useCallback(async () => {
    if (!jobId || !organizationId) return null
    const response = await enrichmentService.getJob(jobId, organizationId)
    return response?.data?.job ?? null
  }, [jobId, organizationId])

  useEffect(() => {
    activeRef.current = true
    window.clearTimeout(timerRef.current)

    if (!jobId || !organizationId) {
      setJob(null)
      setLoading(false)
      setError('')
      return undefined
    }

    async function poll() {
      if (!activeRef.current) return
      try {
        const next = await load()
        if (!activeRef.current) return
        setJob(next)
        setError('')
        if (next && !isTerminalEnrichmentStatus(next.status)) {
          timerRef.current = window.setTimeout(poll, intervalMs)
        }
      } catch (loadError) {
        if (!activeRef.current) return
        setError(loadError?.message || 'Unable to load enrichment job.')
        if (loadError?.status !== 403 && loadError?.status !== 404) {
          timerRef.current = window.setTimeout(poll, intervalMs)
        }
      } finally {
        if (activeRef.current) setLoading(false)
      }
    }

    poll()

    return () => {
      activeRef.current = false
      window.clearTimeout(timerRef.current)
    }
  }, [jobId, organizationId, intervalMs, load])

  return { job, loading, error, reload: load }
}

export default useEnrichmentJob
