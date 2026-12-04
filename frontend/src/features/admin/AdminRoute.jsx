import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { useAuth } from '../../context/AuthContext'

/**
 * Platform-only route guard. Tenant roles never grant access here — the check
 * is the same `isSuperAdmin` flag the API enforces.
 */
export function AdminRoute() {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="admin-loading">
        <LoadingSkeleton height={28} width="40%" />
        <LoadingSkeleton height={160} />
      </div>
    )
  }

  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (!user?.isSuperAdmin) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export default AdminRoute
