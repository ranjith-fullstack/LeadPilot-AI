import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePortalAuth } from '../PortalAuthContext'

export function PortalLoginPage() {
  const { login } = usePortalAuth()
  const nav = useNavigate()
  const [form, setForm] = useState({ email: '', password: '', organizationId: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (e) => { e.preventDefault(); setLoading(true); setError(''); try { await login(form.email, form.password, form.organizationId || undefined); nav('/portal/dashboard') } catch (err) { setError(err?.message || 'Unable to sign in') } finally { setLoading(false) } }
  return <div className="portal-auth"><form className="portal-auth__card" onSubmit={submit}><h1>Customer Portal</h1><p>Sign in to view proposals, invoices, projects and messages.</p>{error ? <div className="portal-alert">{error}</div> : null}<label>Email<input className="proposal-input" value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} /></label><label>Password<input className="proposal-input" type="password" value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))} /></label><label>Organization ID (optional)<input className="proposal-input" value={form.organizationId} onChange={e=>setForm(f=>({...f,organizationId:e.target.value}))} /></label><button className="portal-btn" disabled={loading}>{loading ? 'Signing in...' : 'Sign in'}</button><div className="portal-auth__links"><Link to="/portal/forgot-password">Forgot password?</Link></div></form></div>
}
export default PortalLoginPage
