import { Navigate, Outlet } from 'react-router-dom'
import { usePortalAuth } from './PortalAuthContext'

export function PortalProtectedRoute() {
  const { account, loading } = usePortalAuth()
  if (loading) return <div className="portal-shell"><div className="portal-main">Loading...</div></div>
  if (!account) return <Navigate to="/portal/login" replace />
  return <Outlet />
}
export default PortalProtectedRoute
