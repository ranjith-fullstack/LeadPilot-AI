import { useEffect, useState } from 'react'
import { portalApi } from '../services/portalApi'

function money(v, c = 'USD') { const n = Number(v || 0); try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: c }).format(n) } catch { return `${c} ${n.toFixed(2)}` } }

export function PortalProposalsPage() {
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState('')

  const load = async () => { setLoading(true); setErr(''); try { const r = await portalApi.proposals(); setItems(r?.data?.items || r?.items || []) } catch (e) { setErr(e?.message || 'Unable to load proposals') } finally { setLoading(false) } }
  useEffect(() => { load() }, [])
  const open = async (id) => { setErr(''); setMsg(''); try { const r = await portalApi.proposal(id); setSelected(r?.data?.proposal || r?.proposal) } catch (e) { setErr(e?.message || 'Unable to load proposal') } }

  const confirmAct = async (action, label) => {
    if (!window.confirm(`${label}? This decision will be recorded with your account and timestamp.`)) return
    setBusy(action); setErr(''); setMsg('')
    try {
      const fn = action === 'accept' ? portalApi.acceptProposal : action === 'reject' ? portalApi.rejectProposal : portalApi.requestChanges
      await fn(selected.id, comment)
      setMsg(`Proposal ${action === 'accept' ? 'accepted' : action === 'reject' ? 'rejected' : 'changes requested'}.`)
      setComment(''); await open(selected.id); await load()
    } catch (e) { setErr(e?.message || 'Action failed') } finally { setBusy('') }
  }

  return <div className="portal-page">
    <h1>Proposals</h1>
    <p className="portal-muted">Review, download, accept, reject, or request changes to your proposals.</p>
    {err ? <div className="portal-alert">{err}</div> : null}
    {msg ? <div className="portal-alert portal-alert--ok">{msg}</div> : null}
    <div className="portal-split">
      <section className="portal-panel">
        <h2>All proposals</h2>
        {loading ? <div>Loading...</div> : items.length === 0 ? <div className="portal-muted">No proposals yet.</div> : items.map(p => (
          <button key={p.id} type="button" className={`portal-row portal-row--btn ${selected?.id === p.id ? 'is-active' : ''}`} onClick={() => open(p.id)}>
            <span><strong>{p.title || p.proposalNumber}</strong><small>{p.proposalNumber}</small></span>
            <span><span className="portal-status">{p.status}</span><small>{money(p.grandTotal, p.currency)}</small></span>
          </button>
        ))}
      </section>
      <section className="portal-panel">
        {!selected ? <div className="portal-muted">Select a proposal to view details.</div> : <>
          <div className="portal-detail-head"><div><h2>{selected.title}</h2><div className="portal-muted">{selected.proposalNumber} · {selected.status}</div></div><button className="portal-btn portal-btn--ghost" onClick={() => portalApi.proposalPdf(selected.id)}>Download PDF</button></div>
          <div className="portal-meta"><div><span>Total</span><strong>{money(selected.grandTotal, selected.currency)}</strong></div><div><span>Valid until</span><strong>{selected.validUntil ? String(selected.validUntil).slice(0, 10) : '—'}</strong></div><div><span>Status</span><strong>{selected.status}</strong></div></div>
          <div className="portal-section"><h3>Items</h3><table className="portal-table"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>{(selected.items || []).map(it => <tr key={it.id}><td>{it.name}</td><td>{Number(it.quantity)}</td><td>{money(it.unitPrice, selected.currency)}</td><td>{money(it.lineTotal, selected.currency)}</td></tr>)}</tbody></table></div>
          {(selected.sections || []).map(s => <div key={s.id} className="portal-section"><h3>{s.title}</h3><div style={{ whiteSpace: 'pre-wrap' }}>{s.content}</div></div>)}
          <div className="portal-section"><h3>Decision</h3><p className="portal-muted">Your decision is recorded with your account and timestamp. Confirmation is required.</p>
            <textarea className="proposal-input" rows={3} placeholder="Comment or requested changes (optional for accept/reject, recommended for changes)" value={comment} onChange={e => setComment(e.target.value)} />
            <div className="portal-actions">
              <button className="portal-btn" disabled={busy} onClick={() => confirmAct('accept', 'Accept this proposal')}>{busy === 'accept' ? '...' : 'Accept'}</button>
              <button className="portal-btn portal-btn--danger" disabled={busy} onClick={() => confirmAct('reject', 'Reject this proposal')}>{busy === 'reject' ? '...' : 'Reject'}</button>
              <button className="portal-btn portal-btn--ghost" disabled={busy || !comment.trim()} onClick={() => confirmAct('request_changes', 'Request changes')}>{busy === 'request_changes' ? '...' : 'Request changes'}</button>
            </div>
          </div>
        </>}
      </section>
    </div>
  </div>
}
export default PortalProposalsPage
