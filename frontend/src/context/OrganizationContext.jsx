import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { orgService } from '../services/orgService'

const OrganizationContext = createContext(null)

const STORAGE_KEY = 'leadpilot:active-org'

export function OrganizationProvider({ children }) {
  const { isAuthenticated, status } = useAuth()
  const [organizations, setOrganizations] = useState([])
  const [activeOrgId, setActiveOrgId] = useState(() => {
    try { return localStorage.getItem(STORAGE_KEY) } catch { return null }
  })
  const [loading, setLoading] = useState(false)

  const refresh = useCallback(async () => {
    if (!isAuthenticated) {
      setOrganizations([])
      return
    }
    setLoading(true)
    try {
      const res = await orgService.list()
      const list = res?.data ?? []
      setOrganizations(list)
      if (list.length > 0) {
        const ids = list.map((m) => (m.organization ? m.organization.id : m.id))
        if (!activeOrgId || !ids.includes(activeOrgId)) {
          const next = ids[0]
          setActiveOrgId(next)
          try { localStorage.setItem(STORAGE_KEY, next) } catch { /* ignore */ }
        }
      } else {
        setActiveOrgId(null)
        try { localStorage.removeItem(STORAGE_KEY) } catch { /* ignore */ }
      }
    } catch {
      setOrganizations([])
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, activeOrgId])

  useEffect(() => {
    if (status === 'authenticated') refresh()
    else if (status === 'unauthenticated') {
      setOrganizations([])
      setActiveOrgId(null)
    }
  }, [status, refresh])

  const switchOrg = useCallback((id) => {
    setActiveOrgId(id)
    try { localStorage.setItem(STORAGE_KEY, id) } catch { /* ignore */ }
  }, [])

  const activeOrg = useMemo(
    () => organizations.find((m) => (m.organization ? m.organization.id : m.id) === activeOrgId) || null,
    [organizations, activeOrgId],
  )

  const value = useMemo(
    () => ({ organizations, activeOrg, activeOrgId, loading, refresh, switchOrg }),
    [organizations, activeOrg, activeOrgId, loading, refresh, switchOrg],
  )

  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>
}

export function useOrganization() {
  const ctx = useContext(OrganizationContext)
  if (!ctx) throw new Error('useOrganization must be used within OrganizationProvider')
  return ctx
}
