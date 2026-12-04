import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { portalApi } from '../services/portalApi'

export function PortalActivatePage() {
  const [params] = useSearchParams()
  const [form, setForm] = useState({ token: params.get('token') || '', password: '', name: '', company: '', phone: '' })
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [loading, setLoading] = useState(false)
  const submit = async (e) => { e.preventDefault(); setLoading(true); setErr(''); setMsg(''); try { await portalApi.activate(form); setMsg('Account activated. You can now sign in.') } catch (e2) { setErr(e2?.message || 'Activation failed') } finally { setLoading(false) } }
  return <div className="portal-auth"><form className="portal-auth__card" onSubmit={submit}><h1>Activate account</h1><p>Set your password to access your customer portal.</p>{err ? <div className="portal-alert">{err}</div> : null}{msg ? <div className="portal-alert portal-alert--ok">{msg}</div> : null}<label>Invitation token<input className="proposal-input" value={form.token} onChange={e=>setForm(f=>({...f,token:e.target.value}))} /></label><label>Name<input className="proposal-input" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} /></label><label>Company<input className="proposal-input" value={form.company} onChange={e=>setForm(f=>({...f,company:e.target.value}))} /></label><label>Phone<input className="proposal-input" value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} /></label><label>Password<input className="proposal-input" type="password" value={form.password} onChange={e=>setForm(f=>({...f,password:e.target.value}))} /></label><button className="portal-btn" disabled={loading}>{loading ? 'Activating...' : 'Activate'}</button><div className="portal-auth__links"><Link to="/portal/login">Back to sign in</Link></div></form></div>
}
export default PortalActivatePage
