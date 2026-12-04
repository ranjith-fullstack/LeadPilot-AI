import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { portalApi } from '../services/portalApi'

export function PortalResetPasswordPage() {
  const [params] = useSearchParams()
  const [token, setToken] = useState(params.get('token') || '')
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('')
  const submit = async (e) => { e.preventDefault(); setErr(''); setMsg(''); try { await portalApi.resetPassword({ token, password }); setMsg('Password updated. You can sign in now.') } catch (e2) { setErr(e2?.message || 'Reset failed') } }
  return <div className="portal-auth"><form className="portal-auth__card" onSubmit={submit}><h1>Set new password</h1>{err ? <div className="portal-alert">{err}</div> : null}{msg ? <div className="portal-alert portal-alert--ok">{msg}</div> : null}<label>Token<input className="proposal-input" value={token} onChange={e=>setToken(e.target.value)} /></label><label>New password<input className="proposal-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} /></label><button className="portal-btn">Update password</button><div className="portal-auth__links"><Link to="/portal/login">Back to sign in</Link></div></form></div>
}
export default PortalResetPasswordPage
