import { useEffect, useState } from 'react'
import { portalApi } from '../services/portalApi'

function money(v, c = 'USD') { const n = Number(v || 0); try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: c }).format(n) } catch { return `${c} ${n.toFixed(2)}` } }

export function PortalInvoicesPage() {
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')

  useEffect(() => { (async () => { setLoading(true); try { const r = await portalApi.invoices(); setItems(r?.data?.items || r?.items || []) } catch (e) { setErr(e?.message || 'Unable to load invoices') } finally { setLoading(false) } })() }, [])
  const open = async (id) => { setErr(''); try { const r = await portalApi.invoice(id); setSelected(r?.data?.invoice || r?.invoice) } catch (e) { setErr(e?.message || 'Unable to load invoice') } }

  return <div className="portal-page">
    <h1>Invoices</h1>
    <p className="portal-muted">View invoices, payment status, history, and download PDFs.</p>
    {err ? <div className="portal-alert">{err}</div> : null}
    <div className="portal-split">
      <section className="portal-panel">
        <h2>Your invoices</h2>
        {loading ? <div>Loading...</div> : items.length === 0 ? <div className="portal-muted">No invoices.</div> : items.map(inv => (
          <button key={inv.id} type="button" className={`portal-row portal-row--btn ${selected?.id === inv.id ? 'is-active' : ''}`} onClick={() => open(inv.id)}>
            <span><strong>{inv.invoiceNumber}</strong><small>Due {inv.dueDate ? String(inv.dueDate).slice(0, 10) : '—'}</small></span>
            <span><span className="portal-status">{inv.status}</span><small>{money(inv.outstandingAmount, inv.currency)} outstanding</small></span>
          </button>
        ))}
      </section>
      <section className="portal-panel">
        {!selected ? <div className="portal-muted">Select an invoice.</div> : <>
          <div className="portal-detail-head"><div><h2>{selected.invoiceNumber}</h2><div className="portal-muted">{selected.status}</div></div><div className="portal-actions"><button className="portal-btn portal-btn--ghost" onClick={() => portalApi.invoicePdf(selected.id)}>Download PDF</button><button className="portal-btn portal-btn--ghost" onClick={() => portalApi.invoiceReceipt(selected.id)}>Receipt</button></div></div>
          <div className="portal-meta"><div><span>Grand total</span><strong>{money(selected.grandTotal, selected.currency)}</strong></div><div><span>Paid</span><strong>{money(selected.amountPaid, selected.currency)}</strong></div><div><span>Outstanding</span><strong>{money(selected.outstandingAmount, selected.currency)}</strong></div></div>
          <div className="portal-section"><h3>Items</h3><table className="portal-table"><thead><tr><th>Item</th><th>Qty</th><th>Total</th></tr></thead><tbody>{(selected.items || []).map(it => <tr key={it.id}><td>{it.name}</td><td>{Number(it.quantity)}</td><td>{money(it.lineTotal, selected.currency)}</td></tr>)}</tbody></table></div>
          <div className="portal-section"><h3>Payment history</h3>{(selected.payments || []).length === 0 ? <div className="portal-muted">No payments recorded.</div> : <table className="portal-table"><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Status</th></tr></thead><tbody>{selected.payments.map(p => <tr key={p.id}><td>{String(p.paymentDate || p.createdAt).slice(0, 10)}</td><td>{money(p.amount, p.currency)}</td><td>{p.method}</td><td>{p.status}</td></tr>)}</tbody></table>}</div>
          {(selected.paymentLinks || []).length > 0 ? <div className="portal-section"><h3>Payment options</h3>{selected.paymentLinks.map(l => <div key={l.id} className="portal-row"><span><strong>{l.name}</strong><small>{l.provider}{l.testMode ? ' · Test mode' : ''}</small></span><span>{l.url ? <a href={l.url} target="_blank" rel="noreferrer">Open</a> : <span className="portal-muted">Configured</span>}</span></div>)}</div> : null}
          {selected.paymentTerms ? <div className="portal-section"><h3>Payment terms</h3><div style={{ whiteSpace: 'pre-wrap' }}>{selected.paymentTerms}</div></div> : null}
        </>}
      </section>
    </div>
  </div>
}
export default PortalInvoicesPage
