import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Small data-loading helper for admin pages. Keeps loading/error state
 * consistent without pulling in a data library.
 */
export function useAdminResource(loader, deps = []) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await loaderRef.current()
      setData(res?.data ?? res ?? null)
      return res
    } catch (err) {
      setError(err?.message || 'Unable to load this data.')
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return { data, loading, error, setError, reload }
}

export default useAdminResource
