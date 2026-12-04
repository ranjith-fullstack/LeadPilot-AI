import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { portalApi } from '../services/portalApi'

function money(v,c='USD'){ const n=Number(v||0); try{return new Intl.NumberFormat('en-US',{style:'currency',currency:c}).format(n)}catch{return `${c} ${n.toFixed(2)}`}}

export function PortalDashboardPage() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { portalApi.dashboard().then(r => setData(r?.data || r)).catch(e => setErr(e?.message || 'Unable to load dashboard')) }, [])
  if (err) return <div className="portal-page"><div className="portal-alert">{err}</div></div>
  if (!data) return <div className="portal-page">Loading...</div>
  const pending = data.proposals?.pending?.length || 0
  const unpaid = data.invoices?.unpaid?.length || 0
  return <div className="portal-page">
    <h1>Welcome{data.account?.name ? `, ${data.account.name}` : ''}</h1>
    <p className="portal-muted">Your proposals, invoices, projects and updates in one place.</p>
    <div className="portal-cards">
      <div className="portal-card"><span>Active projects</span><strong>{data.projects?.length || 0}</strong></div>
      <div className="portal-card"><span>Pending proposals</span><strong>{pending}</strong></div>
      <div className="portal-card"><span>Accepted proposals</span><strong>{data.proposals?.accepted?.length || 0}</strong></div>
      <div className="portal-card"><span>Unpaid invoices</span><strong>{unpaid}</strong></div>
    </div>
    <div className="portal-grid">
      <section className="portal-panel"><h2>Recent proposals</h2>{(data.proposals?.recent||[]).map(p => <Link key={p.id} to={`/portal/proposals`} className="portal-row"><span>{p.title || p.proposalNumber}</span><span>{p.status}</span></Link>)}</section>
      <section className="portal-panel"><h2>Unpaid invoices</h2>{(data.invoices?.unpaid||[]).map(i => <Link key={i.id} to={`/portal/invoices`} className="portal-row"><span>{i.invoiceNumber}</span><span>{money(i.outstandingAmount, i.currency)}</span></Link>)}</section>
      <section className="portal-panel"><h2>Upcoming deadlines</h2>{(data.upcomingDeadlines||[]).map((d,i) => <div key={i} className="portal-row"><span>{d.title}</span><span>{String(d.date).slice(0,10)}</span></div>)}</section>
      <section className="portal-panel"><h2>Recent messages</h2>{(data.recentMessages||[]).map(m => <div key={m.id} className="portal-row"><span>{m.subject || m.body?.slice(0,40)}</span><span>{String(m.createdAt).slice(0,10)}</span></div>)}</section>
    </div>
  </div>
}
export default PortalDashboardPage
