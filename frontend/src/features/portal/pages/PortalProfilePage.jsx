import { useEffect, useState } from 'react'
import { portalApi } from '../services/portalApi'
import { usePortalAuth } from '../PortalAuthContext'

export function PortalProfilePage() {
  const { refresh } = usePortalAuth()
  const [form, setForm] = useState({ name: '', phone: '', company: '', billingAddress: '', password: '', notificationPrefs: { email: true } })
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => { portalApi.profile().then(r => { const a = r?.data?.account || r?.account; if (a) setForm(f => ({ ...f, name: a.name || '', phone: a.phone || '', company: a.company || '', billingAddress: a.billingAddress || '', notificationPrefs: a.notificationPrefs || { email: true }, password: '' })) }).catch(e => setErr(e?.message || 'Unable to load profile')) }, [])
  const save = async (e) => { e.preventDefault(); setLoading(true); setErr(''); setMsg(''); try { const payload = { name: form.name, phone: form.phone, company: form.company, billingAddress: form.billingAddress, notificationPrefs: form.notificationPrefs }; if (form.password) payload.password = form.password; await portalApi.updateProfile(payload); setMsg('Profile updated.'); setForm(f => ({ ...f, password: '' })); await refresh() } catch (e2) { setErr(e2?.message || 'Unable to update profile') } finally { setLoading(false) } }
  return <div className="portal-page">
    <h1>Profile</h1>
    <p className="portal-muted">Update your permitted account details and notification preferences.</p>
    {err ? <div className="portal-alert">{err}</div> : null}
    {msg ? <div className="portal-alert portal-alert--ok">{msg}</div> : null}
    <section className="portal-panel" style={{ maxWidth: 720 }}>
      <form onSubmit={save} className="portal-form">
        <label>Name<input className="proposal-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></label>
        <label>Phone<input className="proposal-input" value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} /></label>
        <label>Company<input className="proposal-input" value={form.company} onChange={e => setForm(f => ({ ...f, company: e.target.value }))} /></label>
        <label>Billing address<textarea className="proposal-input" rows={3} value={form.billingAddress} onChange={e => setForm(f => ({ ...f, billingAddress: e.target.value }))} /></label>
        <label>New password (optional)<input className="proposal-input" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} /></label>
        <label className="portal-check"><input type="checkbox" checked={!!form.notificationPrefs?.email} onChange={e => setForm(f => ({ ...f, notificationPrefs: { ...f.notificationPrefs, email: e.target.checked } }))} /> Email notifications</label>
        <button className="portal-btn" disabled={loading}>{loading ? 'Saving...' : 'Save profile'}</button>
      </form>
    </section>
  </div>
}
export default PortalProfilePage
