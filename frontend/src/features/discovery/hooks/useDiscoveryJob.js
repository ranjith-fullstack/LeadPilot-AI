import { useCallback, useEffect, useRef, useState } from 'react'
import { discoveryService } from '../services/discoveryService'

export const TERMINAL_JOB_STATUSES = [
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'FAILED',
  'CANCELLED',
]

export function isTerminalJobStatus(status) {
  return TERMINAL_JOB_STATUSES.includes(status)
}

/**
 * Loads a discovery job and polls until it reaches a terminal status.
 * Polling stops on COMPLETED, PARTIALLY_COMPLETED, FAILED and CANCELLED.
 */
export function useDiscoveryJob(jobId, organizationId, { intervalMs = 1500 } = {}) {
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(Boolean(jobId && organizationId))
  const [error, setError] = useState('')
  const timerRef = useRef(null)
  const activeRef = useRef(false)

  const load = useCallback(async () => {
    if (!jobId || !organizationId) return null
    const response = await discoveryService.getJob(jobId, organizationId)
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
        if (next && !isTerminalJobStatus(next.status)) {
          timerRef.current = window.setTimeout(poll, intervalMs)
        }
      } catch (loadError) {
        if (!activeRef.current) return
        setError(loadError?.message || 'Unable to load discovery job.')
        const status = loadError?.status
        if (status !== 403 && status !== 404) {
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
