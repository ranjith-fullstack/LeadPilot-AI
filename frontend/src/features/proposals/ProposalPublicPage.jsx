import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { proposalsService } from './services/proposalsService'

function money(value, currency = 'USD') {
  const n = Number(value || 0)
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n) } catch { return `${currency} ${n.toFixed(2)}` }
}
function fmtDate(v) { if (!v) return '—'; const d = new Date(v); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString() }

export function ProposalPublicPage() {
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    setLoading(true); setError('')
    proposalsService.getPublic(token).then((res) => { if (mounted) setData(res?.data || res) }).catch((e) => { if (mounted) setError(e?.message || 'This proposal link is unavailable.') }).finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [token])

  if (loading) return <div className="proposal-public"><div className="proposal-public__card">Loading proposal…</div></div>
  if (error) return <div className="proposal-public"><div className="proposal-public__card"><h1>Proposal unavailable</h1><p>{error}</p></div></div>
  const { proposal, organization } = data || {}
  if (!proposal) return null
  return (
    <div className="proposal-public">
      <article className="proposal-public__card">
        <header className="proposal-public__hero">
          <div>
            <p className="eyebrow">{proposal.proposalNumber}</p>
            <h1>{proposal.title}</h1>
            <p>Prepared for {proposal.customerCompany || proposal.customerName || 'Customer'}{organization?.name ? ` by ${organization.name}` : ''}</p>
          </div>
          {organization?.logoUrl ? <img src={organization.logoUrl} alt={organization.name || 'Company logo'} className="proposal-public__logo" /> : null}
        </header>
        <div className="proposal-public__meta">
          <div><span>Issue date</span><strong>{fmtDate(proposal.issueDate)}</strong></div>
          <div><span>Valid until</span><strong>{fmtDate(proposal.validUntil)}</strong></div>
          <div><span>Status</span><strong>{proposal.status}</strong></div>
          <div><span>Grand total</span><strong>{money(proposal.grandTotal, proposal.currency)}</strong></div>
        </div>
        {(proposal.sections || []).filter((s) => s.visible !== false).map((s) => (
          <section key={s.id || s.key} className="proposal-public__section">
            <h2>{s.title}</h2>
            <pre>{s.content || '[To be confirmed]'}</pre>
          </section>
        ))}
        <section className="proposal-public__section">
          <h2>Pricing</h2>
          <div className="proposal-table-wrap">
            <table className="proposal-table"><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Discount</th><th>Tax</th><th>Total</th></tr></thead><tbody>
              {(proposal.items || []).map((it) => <tr key={it.id}><td><strong>{it.name}</strong><div>{it.description}</div></td><td>{it.quantity} {it.unit}</td><td>{money(it.unitPrice, proposal.currency)}</td><td>{Number(it.discountPercent || 0)}%</td><td>{Number(it.taxPercent || 0)}%</td><td>{money(it.lineTotal, proposal.currency)}</td></tr>)}
            </tbody></table>
          </div>
          <div className="proposal-totals"><div><span>Subtotal</span><strong>{money(proposal.subtotal, proposal.currency)}</strong></div><div><span>Discount</span><strong>{money(proposal.discountTotal, proposal.currency)}</strong></div><div><span>Tax</span><strong>{money(proposal.taxTotal, proposal.currency)}</strong></div><div className="proposal-totals__grand"><span>Grand total</span><strong>{money(proposal.grandTotal, proposal.currency)}</strong></div></div>
        </section>
        <section className="proposal-public__section"><h2>Signature</h2><p>Customer signature: ____________________</p><p>Date: ____________________</p></section>
      </article>
    </div>
  )
}

export default ProposalPublicPage
