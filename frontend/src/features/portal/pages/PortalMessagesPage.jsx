import { useEffect, useState } from 'react'
import { portalApi } from '../services/portalApi'

export function PortalMessagesPage() {
  const [items, setItems] = useState([])
  const [form, setForm] = useState({ subject: '', body: '' })
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const load = async () => { try { const r = await portalApi.messages(); setItems(r?.data?.items || r?.items || []) } catch (e) { setErr(e?.message || 'Unable to load messages') } }
  useEffect(() => { load() }, [])
  const send = async (e) => { e.preventDefault(); setLoading(true); setErr(''); setMsg(''); try { await portalApi.sendMessage(form); setForm({ subject: '', body: '' }); setMsg('Message sent.'); await load() } catch (e2) { setErr(e2?.message || 'Unable to send message') } finally { setLoading(false) } }
  return <div className="portal-page">
    <h1>Messages</h1>
    <p className="portal-muted">Send messages and review conversation history.</p>
    {err ? <div className="portal-alert">{err}</div> : null}
    {msg ? <div className="portal-alert portal-alert--ok">{msg}</div> : null}
    <div className="portal-split">
      <section className="portal-panel"><h2>Conversation history</h2>{items.length === 0 ? <div className="portal-muted">No messages yet.</div> : items.map(m => <div key={m.id} className="portal-message"><div className="portal-message__meta"><strong>{m.senderType === 'CUSTOMER' ? 'You' : 'Team'}</strong><span>{new Date(m.createdAt).toLocaleString()}</span></div>{m.subject ? <div><strong>{m.subject}</strong></div> : null}<div style={{ whiteSpace: 'pre-wrap' }}>{m.body}</div></div>)}</section>
      <section className="portal-panel"><h2>Send a message</h2><form onSubmit={send} className="portal-form"><label>Subject<input className="proposal-input" value={form.subject} onChange={e => setForm(f => ({ ...f, subject: e.target.value }))} /></label><label>Message<textarea className="proposal-input" rows={6} value={form.body} onChange={e => setForm(f => ({ ...f, body: e.target.value }))} required /></label><button className="portal-btn" disabled={loading}>{loading ? 'Sending...' : 'Send message'}</button></form></section>
    </div>
  </div>
}
export default PortalMessagesPage
