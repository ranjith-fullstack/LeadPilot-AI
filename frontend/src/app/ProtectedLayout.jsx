import { AppLayout } from '../components/layout/AppLayout'

/**
 * Route protection boundary.
 *
 * Module 01 intentionally contains no authentication or redirects. When auth
 * is introduced, the guard belongs here so every application route inherits
 * it without touching the page components.
 */
export function ProtectedLayout() {
  return <AppLayout />
}

export default ProtectedLayout
