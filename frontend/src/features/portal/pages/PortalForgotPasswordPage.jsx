import { useState } from 'react'
import { Link } from 'react-router-dom'
import { portalApi } from '../services/portalApi'

export function PortalForgotPasswordPage() {
  const [email, setEmail] = useState(''); const [organizationId, setOrganizationId] = useState('')
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('')
  const submit = async (e) => { e.preventDefault(); setErr(''); setMsg(''); try { await portalApi.forgotPassword({ email, organizationId: organizationId || undefined }); setMsg('If the account exists, a reset link was sent.') } catch (e2) { setErr(e2?.message || 'Request failed') } }
  return <div className="portal-auth"><form className="portal-auth__card" onSubmit={submit}><h1>Reset password</h1>{err ? <div className="portal-alert">{err}</div> : null}{msg ? <div className="portal-alert portal-alert--ok">{msg}</div> : null}<label>Email<input className="proposal-input" value={email} onChange={e=>setEmail(e.target.value)} /></label><label>Organization ID (optional)<input className="proposal-input" value={organizationId} onChange={e=>setOrganizationId(e.target.value)} /></label><button className="portal-btn">Send reset link</button><div className="portal-auth__links"><Link to="/portal/login">Back to sign in</Link></div></form></div>
}
export default PortalForgotPasswordPage
