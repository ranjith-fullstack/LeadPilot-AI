import { useCallback, useEffect, useRef, useState } from 'react'
import { verificationService } from '../services/verificationService'
import { isTerminalJobStatus } from '../utils/verification'

/**
 * Polls a verification job until it reaches a terminal state. The backend
 * returns the job plus the persisted result rows for that job, so the UI never
 * has to invent progress or results.
 */
export function useVerificationJob(jobId, organizationId, { intervalMs = 1200 } = {}) {
  const [job, setJob] = useState(null)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(Boolean(jobId && organizationId))
  const [error, setError] = useState('')
  const timerRef = useRef(null)
  const activeRef = useRef(false)

  const load = useCallback(async () => {
    if (!jobId || !organizationId) return null
    const response = await verificationService.getJob(jobId, organizationId)
    return response?.data ?? null
  }, [jobId, organizationId])

  useEffect(() => {
    activeRef.current = true
    window.clearTimeout(timerRef.current)

    if (!jobId || !organizationId) {
      setJob(null)
      setItems([])
      setLoading(false)
      setError('')
      return undefined
    }

    async function poll() {
      if (!activeRef.current) return
      try {
        const data = await load()
        if (!activeRef.current) return
        setJob(data?.job ?? null)
        setItems(data?.items ?? [])
        setError('')
        if (data?.job && !isTerminalJobStatus(data.job.status)) {
          timerRef.current = window.setTimeout(poll, intervalMs)
        }
      } catch (loadError) {
        if (!activeRef.current) return
        setError(loadError?.message || 'Unable to load verification job.')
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

  return { job, items, loading, error, reload: load }
}

export default useVerificationJob
