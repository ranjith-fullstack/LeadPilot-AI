import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { clearPortalToken, portalApi, setPortalToken } from './services/portalApi'

const Ctx = createContext(null)
export function PortalAuthProvider({ children }) {
  const [account, setAccount] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => { (async () => { try { const r = await portalApi.profile(); setAccount(r?.data?.account || r?.account || null) } catch { clearPortalToken(); setAccount(null) } finally { setLoading(false) } })() }, [])
  const login = async (email, password, organizationId) => { const r = await portalApi.login({ email, password, organizationId }); const data = r?.data || r; setPortalToken(data.accessToken); setAccount(data.account); return data }
  const logout = async () => { try { await portalApi.logout() } catch {} clearPortalToken(); setAccount(null) }
  const refresh = async () => { try { const r = await portalApi.profile(); setAccount(r?.data?.account || r?.account || null) } catch {} }
  const value = useMemo(() => ({ account, loading, login, logout, refresh, setAccount }), [account, loading])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export function usePortalAuth() { return useContext(Ctx) }
