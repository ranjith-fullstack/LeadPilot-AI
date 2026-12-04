import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { IconButton } from '../../components/common/IconButton'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { invoicesService } from './services/invoicesService'
import { ArrowLeft, CheckCircle2, CreditCard, Download, FileText, Plus, Receipt, RefreshCw, Send, X } from 'lucide-react'

const STATUS_TONE = { DRAFT: 'neutral', PENDING_APPROVAL: 'warning', ISSUED: 'info', PARTIALLY_PAID: 'warning', PAID: 'success', OVERDUE: 'danger', CANCELLED: 'neutral', REFUNDED: 'brand' }
const EMPTY_ITEM = () => ({ name: '', description: '', quantity: 1, unit: 'item', unitPrice: 0, discountPercent: 0, taxPercent: 0 })

function money(v, currency = 'USD') { const n = Number(v || 0); try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n) } catch { return `${currency} ${n.toFixed(2)}` } }
function calcItem(item) { const qty = Math.max(0, Number(item.quantity || 0)); const price = Number(item.unitPrice || 0); const disc = Math.min(100, Math.max(0, Number(item.discountPercent || 0))); const tax = Math.min(100, Math.max(0, Number(item.taxPercent || 0))); const sub = qty * price; const d = sub * (disc / 100); const taxable = Math.max(0, sub - d); const t = taxable * (tax / 100); return { lineSubtotal: sub, lineDiscount: d, lineTax: t, lineTotal: taxable + t } }
function calcTotals(items = []) { return items.reduce((a, it) => { const c = calcItem(it); a.subtotal += c.lineSubtotal; a.discountTotal += c.lineDiscount; a.taxTotal += c.lineTax; a.grandTotal += c.lineTotal; return a }, { subtotal: 0, discountTotal: 0, taxTotal: 0, grandTotal: 0 }) }

function RevenueChart({ invoices }) {
  const byMonth = {}
  for (const inv of invoices) {
    const d = new Date(inv.invoiceDate || inv.createdAt)
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    byMonth[k] = byMonth[k] || { total: 0, paid: 0 }
    byMonth[k].total += Number(inv.grandTotal || 0)
    byMonth[k].paid += Number(inv.amountPaid || 0)
  }
  const rows = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b)).slice(-6)
  const max = Math.max(1, ...rows.map(([, v]) => Math.max(v.total, v.paid)))
  return (
    <div className="proposal-card"><div className="proposal-card__head"><h3>Revenue overview</h3><Badge tone="neutral">Last 6 months</Badge></div>
      {rows.length === 0 ? <p className="assistant-muted">No invoice data yet.</p> : <div style={{ display: 'flex', gap: 12, alignItems: 'end', minHeight: 160 }}>
        {rows.map(([k, v]) => <div key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'center' }}>
          <div style={{ width: '100%', display: 'flex', gap: 4, alignItems: 'end', height: 120 }}>
            <div title={`Total ${money(v.total)}`} style={{ flex: 1, background: '#c7d2fe', borderRadius: 6, height: `${(v.total / max) * 100}%`, minHeight: 4 }} />
            <div title={`Paid ${money(v.paid)}`} style={{ flex: 1, background: '#0f766e', borderRadius: 6, height: `${(v.paid / max) * 100}%`, minHeight: 4 }} />
          </div>
          <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{k}</div>
        </div>)}
      </div>}
      <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 11, color: 'var(--color-text-muted)' }}><span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#c7d2fe', borderRadius: 2, marginRight: 4 }} />Invoiced</span><span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#0f766e', borderRadius: 2, marginRight: 4 }} />Paid</span></div>
    </div>
  )
}

function PaymentModal({ open, onClose, invoice, orgId, onSaved }) {
  const [form, setForm] = useState({ amount: '', currency: invoice?.currency || 'USD', method: 'BANK_TRANSFER', reference: '', transactionId: '', notes: '', paymentDate: new Date().toISOString().slice(0, 10) })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { if (open) setForm({ amount: invoice?.outstandingAmount || '', currency: invoice?.currency || 'USD', method: 'BANK_TRANSFER', reference: '', transactionId: '', notes: '', paymentDate: new Date().toISOString().slice(0, 10) }) }, [open, invoice])
  const submit = async () => {
    setSaving(true); setError('')
    try {
      await invoicesService.addPayment(orgId, invoice.id, { ...form, amount: Number(form.amount), paymentDate: form.paymentDate ? new Date(form.paymentDate).toISOString() : undefined })
      onSaved?.(); onClose()
    } catch (e) { setError(e?.message || 'Unable to record payment.') } finally { setSaving(false) }
  }
  return <Modal open={open} onClose={saving ? undefined : onClose} title="Record payment" description={`Outstanding ${money(invoice?.outstandingAmount, invoice?.currency)}`} footer={<><Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={submit} loading={saving}>Record payment</Button></>}>
    {error ? <div className="assistant-banner assistant-banner--danger" style={{ marginBottom: 10 }}><span>{error}</span></div> : null}
    <div className="proposal-form-grid">
      <label>Amount<input className="proposal-input" type="number" step="0.01" value={form.amount} onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))} /></label>
      <label>Currency<input className="proposal-input" value={form.currency} onChange={(e) => setForm(f => ({ ...f, currency: e.target.value.toUpperCase().slice(0,3) }))} /></label>
      <label>Method<select className="proposal-input" value={form.method} onChange={(e) => setForm(f => ({ ...f, method: e.target.value }))}><option value="BANK_TRANSFER">Bank transfer</option><option value="CASH">Cash</option><option value="UPI">UPI</option><option value="MANUAL">Manual</option><option value="ONLINE_PROVIDER">Configured provider</option></select></label>
      <label>Payment date<input className="proposal-input" type="date" value={form.paymentDate} onChange={(e) => setForm(f => ({ ...f, paymentDate: e.target.value }))} /></label>
      <label>Reference<input className="proposal-input" value={form.reference} onChange={(e) => setForm(f => ({ ...f, reference: e.target.value }))} /></label>
      <label>Transaction ID<input className="proposal-input" value={form.transactionId} onChange={(e) => setForm(f => ({ ...f, transactionId: e.target.value }))} /></label>
      <label className="proposal-span-2">Notes<textarea className="proposal-input" rows={3} value={form.notes} onChange={(e) => setForm(f => ({ ...f, notes: e.target.value }))} /></label>
    </div>
  </Modal>
}

function InvoiceDetail({ orgId, id, onBack, onChanged }) {
  const [invoice, setInvoice] = useState(null)
  const [payments, setPayments] = useState([])
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState('')
  const [tab, setTab] = useState('details')
  const [payOpen, setPayOpen] = useState(false)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [i, p, a] = await Promise.all([invoicesService.get(orgId, id), invoicesService.payments(orgId, id), invoicesService.activities(orgId, id)])
      setInvoice(i?.data?.invoice || i?.invoice); setPayments(p?.data?.items || p?.items || []); setActivities(a?.data?.items || a?.items || [])
    } catch (e) { setError(e?.message || 'Unable to load invoice.') } finally { setLoading(false) }
  }, [orgId, id])
  useEffect(() => { load() }, [load])

  const run = async (key, fn, msg) => { setBusy(key); setError(''); try { await fn(); setNotice(msg); onChanged?.(); await load() } catch (e) { setError(e?.message || 'Action failed') } finally { setBusy('') } }

  if (loading) return <LoadingSkeleton rows={8} />
  if (!invoice) return <EmptyState icon={Receipt} title="Invoice not found" description={error} action={<Button onClick={onBack}>Back</Button>} />

  return <div className="proposal-editor">
    <div className="proposal-editor__top">
      <div className="proposal-editor__top-left"><Button variant="ghost" size="sm" leadingIcon={ArrowLeft} onClick={onBack}>Back</Button><div><div className="proposal-editor__title-row"><h2>{invoice.invoiceNumber}</h2><Badge tone={STATUS_TONE[invoice.status] || 'neutral'}>{invoice.status}</Badge></div><p className="assistant-muted" style={{ padding: 0 }}>{invoice.customerCompany || invoice.customerName || 'Customer'} · {money(invoice.grandTotal, invoice.currency)} · Outstanding {money(invoice.outstandingAmount, invoice.currency)}</p></div></div>
      <div className="proposal-editor__actions">
        <Button size="sm" variant="ghost" leadingIcon={Download} onClick={() => invoicesService.downloadPdf(orgId, invoice.id, `${invoice.invoiceNumber}.pdf`)}>PDF</Button>
        <Button size="sm" variant="ghost" onClick={() => run('approve', () => invoicesService.approve(orgId, id), 'Invoice approved.')} loading={busy === 'approve'} disabled={!['DRAFT','PENDING_APPROVAL'].includes(invoice.status)}>Approve</Button>
        <Button size="sm" variant="ghost" leadingIcon={Send} onClick={() => run('issue', () => invoicesService.issue(orgId, id), 'Invoice issued.')} loading={busy === 'issue'} disabled={invoice.status !== 'PENDING_APPROVAL'}>Issue</Button>
        <Button size="sm" leadingIcon={CreditCard} onClick={() => setPayOpen(true)} disabled={!['ISSUED','PARTIALLY_PAID','OVERDUE'].includes(invoice.status)}>Record payment</Button>
      </div>
    </div>
    {error ? <div className="assistant-banner assistant-banner--danger"><span>{error}</span><IconButton label="Dismiss" onClick={() => setError('')}><X size={14} /></IconButton></div> : null}
    {notice ? <div className="assistant-banner assistant-banner--success"><CheckCircle2 size={16} /><span>{notice}</span><IconButton label="Dismiss" onClick={() => setNotice('')}><X size={14} /></IconButton></div> : null}
    <div className="proposal-tabs">{['details','payments','activity','preview'].map(t => <button key={t} type="button" className={`proposal-tab ${tab===t?'is-active':''}`} onClick={() => setTab(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}</div>
    {tab === 'details' ? <div className="proposal-grid"><div className="proposal-main"><section className="proposal-card"><h3>Invoice details</h3><div className="proposal-form-grid"><label>Customer<input className="proposal-input" value={invoice.customerName || ''} readOnly /></label><label>Company<input className="proposal-input" value={invoice.customerCompany || ''} readOnly /></label><label>Email<input className="proposal-input" value={invoice.customerEmail || ''} readOnly /></label><label>Currency<input className="proposal-input" value={invoice.currency || ''} readOnly /></label><label>Invoice date<input className="proposal-input" value={invoice.invoiceDate ? String(invoice.invoiceDate).slice(0,10) : ''} readOnly /></label><label>Due date<input className="proposal-input" value={invoice.dueDate ? String(invoice.dueDate).slice(0,10) : ''} readOnly /></label></div></section><section className="proposal-card"><h3>Line items</h3><div className="proposal-table-wrap"><table className="proposal-table"><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Discount</th><th>Tax</th><th>Total</th></tr></thead><tbody>{(invoice.items||[]).map(it => <tr key={it.id}><td><strong>{it.name}</strong><div className="assistant-muted" style={{padding:0}}>{it.description}</div></td><td>{it.quantity} {it.unit}</td><td>{money(it.unitPrice, invoice.currency)}</td><td>{Number(it.discountPercent||0)}%</td><td>{Number(it.taxPercent||0)}%</td><td>{money(it.lineTotal, invoice.currency)}</td></tr>)}</tbody></table></div></section></div><aside className="proposal-side"><section className="proposal-card"><h3>Summary</h3><div className="proposal-totals" style={{maxWidth:'none',margin:0}}><div><span>Subtotal</span><strong>{money(invoice.subtotal, invoice.currency)}</strong></div><div><span>Discount</span><strong>{money(invoice.discountTotal, invoice.currency)}</strong></div><div><span>Tax</span><strong>{money(invoice.taxTotal, invoice.currency)}</strong></div><div className="proposal-totals__grand"><span>Grand total</span><strong>{money(invoice.grandTotal, invoice.currency)}</strong></div><div><span>Amount paid</span><strong>{money(invoice.amountPaid, invoice.currency)}</strong></div><div><span>Outstanding</span><strong>{money(invoice.outstandingAmount, invoice.currency)}</strong></div></div></section><section className="proposal-card"><h3>Notes</h3><p style={{whiteSpace:'pre-wrap', fontSize:12}}>{invoice.notes || '—'}</p><h3 style={{marginTop:12}}>Payment terms</h3><p style={{whiteSpace:'pre-wrap', fontSize:12}}>{invoice.paymentTerms || '—'}</p></section></aside></div> : null}
    {tab === 'payments' ? <section className="proposal-card"><div className="proposal-card__head"><h3>Payment history</h3><Button size="sm" leadingIcon={CreditCard} onClick={() => setPayOpen(true)} disabled={!['ISSUED','PARTIALLY_PAID','OVERDUE'].includes(invoice.status)}>Record payment</Button></div>{payments.length===0 ? <p className="assistant-muted">No payments recorded.</p> : <div className="proposal-table-wrap"><table className="proposal-table"><thead><tr><th>Date</th><th>Amount</th><th>Method</th><th>Status</th><th>Reference</th></tr></thead><tbody>{payments.map(p => <tr key={p.id}><td>{String(p.paymentDate||p.createdAt).slice(0,10)}</td><td>{money(p.amount, p.currency)}</td><td>{p.method}</td><td><Badge tone={p.status==='SUCCESSFUL'?'success':p.status==='FAILED'?'danger':'warning'}>{p.status}</Badge></td><td>{p.reference || p.transactionId || '—'}</td></tr>)}</tbody></table></div>}</section> : null}
    {tab === 'activity' ? <section className="proposal-card"><h3>Activity</h3>{activities.length===0 ? <p className="assistant-muted">No activity.</p> : <div className="proposal-activity-list">{activities.map(a => <div key={a.id} className="proposal-activity"><div><strong>{a.title}</strong><div className="assistant-muted" style={{padding:0}}>{a.detail || a.type}</div></div><div className="assistant-muted" style={{padding:0}}>{new Date(a.createdAt).toLocaleString()}</div></div>)}</div>}</section> : null}
    {tab === 'preview' ? <section className="proposal-card"><div className="proposal-preview__cover" style={{background:'linear-gradient(135deg,#0f766e,#155e75)'}}><div><p className="eyebrow">{invoice.invoiceNumber}</p><h2>{invoice.customerCompany || invoice.customerName || 'Invoice'}</h2><p>Due {invoice.dueDate ? String(invoice.dueDate).slice(0,10) : '—'}</p></div><Badge tone={STATUS_TONE[invoice.status] || 'neutral'}>{invoice.status}</Badge></div><div className="proposal-preview__meta"><div><span>Grand total</span><strong>{money(invoice.grandTotal, invoice.currency)}</strong></div><div><span>Paid</span><strong>{money(invoice.amountPaid, invoice.currency)}</strong></div><div><span>Outstanding</span><strong>{money(invoice.outstandingAmount, invoice.currency)}</strong></div><div><span>Currency</span><strong>{invoice.currency}</strong></div></div><div className="proposal-preview__section"><h3>Items</h3><table className="proposal-table"><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Total</th></tr></thead><tbody>{(invoice.items||[]).map(it => <tr key={it.id}><td>{it.name}</td><td>{it.quantity}</td><td>{money(it.unitPrice, invoice.currency)}</td><td>{money(it.lineTotal, invoice.currency)}</td></tr>)}</tbody></table></div></section> : null}
    <PaymentModal open={payOpen} onClose={() => setPayOpen(false)} invoice={invoice} orgId={orgId} onSaved={() => { setPayOpen(false); load(); onChanged?.() }} />
  </div>
}

function CreateInvoiceModal({ open, onClose, orgId, onCreated }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ customerName: '', customerCompany: '', customerEmail: '', currency: 'USD', dueDate: '', notes: '', items: [EMPTY_ITEM()] })
  useEffect(() => { if (open) { setError(''); setForm({ customerName: '', customerCompany: '', customerEmail: '', currency: 'USD', dueDate: '', notes: '', items: [EMPTY_ITEM()] }) } }, [open])
  const setItem = (i, patch) => setForm(f => ({ ...f, items: f.items.map((it, idx) => idx === i ? { ...it, ...patch } : it) }))
  const totals = calcTotals(form.items)
  const submit = async () => {
    if (!form.items.some(i => i.name.trim())) { setError('Add at least one line item'); return }
    setSaving(true); setError('')
    try { const res = await invoicesService.create(orgId, { ...form, dueDate: form.dueDate ? new Date(form.dueDate).toISOString() : undefined, items: form.items.filter(i => i.name.trim()) }); onCreated?.(res?.data?.invoice || res?.invoice); onClose() } catch (e) { setError(e?.message || 'Unable to create invoice') } finally { setSaving(false) }
  }
  return <Modal open={open} onClose={saving ? undefined : onClose} title="Create invoice" size="lg" footer={<><Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button><Button onClick={submit} loading={saving}>Create invoice</Button></>}>
    {error ? <div className="assistant-banner assistant-banner--danger" style={{marginBottom:10}}><span>{error}</span></div> : null}
    <div className="proposal-form-grid">
      <label>Customer name<input className="proposal-input" value={form.customerName} onChange={e => setForm(f => ({...f, customerName: e.target.value}))} /></label>
      <label>Company<input className="proposal-input" value={form.customerCompany} onChange={e => setForm(f => ({...f, customerCompany: e.target.value}))} /></label>
      <label>Email<input className="proposal-input" value={form.customerEmail} onChange={e => setForm(f => ({...f, customerEmail: e.target.value}))} /></label>
      <label>Due date<input className="proposal-input" type="date" value={form.dueDate} onChange={e => setForm(f => ({...f, dueDate: e.target.value}))} /></label>
      <label>Currency<input className="proposal-input" value={form.currency} onChange={e => setForm(f => ({...f, currency: e.target.value.toUpperCase().slice(0,3)}))} /></label>
    </div>
    <div style={{marginTop:12}}><div className="proposal-card__head"><h3>Line items</h3><Button size="sm" variant="ghost" onClick={() => setForm(f => ({...f, items:[...f.items, EMPTY_ITEM()]}))}>Add item</Button></div>
      {form.items.map((it, i) => <div key={i} style={{display:'grid',gridTemplateColumns:'2fr 80px 110px 80px 80px auto',gap:6,marginBottom:8}}>
        <input className="proposal-input" placeholder="Item name" value={it.name} onChange={e => setItem(i,{name:e.target.value})} />
        <input className="proposal-input" type="number" value={it.quantity} onChange={e => setItem(i,{quantity:e.target.value})} />
        <input className="proposal-input" type="number" step="0.01" value={it.unitPrice} onChange={e => setItem(i,{unitPrice:e.target.value})} />
        <input className="proposal-input" type="number" step="0.01" value={it.discountPercent} onChange={e => setItem(i,{discountPercent:e.target.value})} />
        <input className="proposal-input" type="number" step="0.01" value={it.taxPercent} onChange={e => setItem(i,{taxPercent:e.target.value})} />
        <Button size="sm" variant="ghost" onClick={() => setForm(f => ({...f, items:f.items.filter((_,idx)=>idx!==i)}))}>Remove</Button>
      </div>)}
      <div className="proposal-totals"><div><span>Subtotal</span><strong>{money(totals.subtotal, form.currency)}</strong></div><div><span>Tax</span><strong>{money(totals.taxTotal, form.currency)}</strong></div><div className="proposal-totals__grand"><span>Total</span><strong>{money(totals.grandTotal, form.currency)}</strong></div><p className="assistant-muted" style={{padding:0}}>Backend recalculates and stores authoritative totals.</p></div>
    </div>
  </Modal>
}

function ProviderSettings({ orgId }) {
  const [items, setItems] = useState([])
  const [form, setForm] = useState({ provider: 'razorpay', name: 'Default Razorpay', isActive: false, testMode: true, secret: '', webhookSecret: '' })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const load = useCallback(async () => { try { const r = await invoicesService.providerConfigs(orgId); setItems(r?.data?.items || r?.items || []) } catch {} }, [orgId])
  useEffect(() => { load() }, [load])
  const save = async () => { setErr(''); setMsg(''); try { await invoicesService.saveProviderConfig(orgId, form); setMsg('Provider settings saved. Secrets are encrypted server-side.'); setForm(f => ({ ...f, secret: '', webhookSecret: '' })); load() } catch (e) { setErr(e?.message || 'Unable to save') } }
  return <section className="proposal-card"><div className="proposal-card__head"><h3>Payment provider settings</h3><Badge tone="neutral">Adapter-based</Badge></div>
    <p className="assistant-muted" style={{padding:0, marginBottom:10}}>Manual payment recording is supported by default. Configure online providers through adapters. No card data is stored.</p>
    {err ? <div className="assistant-banner assistant-banner--danger"><span>{err}</span></div> : null}
    {msg ? <div className="assistant-banner assistant-banner--success"><span>{msg}</span></div> : null}
    <div className="proposal-form-grid" style={{marginBottom:10}}>
      <label>Provider<select className="proposal-input" value={form.provider} onChange={e=>setForm(f=>({...f,provider:e.target.value}))}><option value="manual">Manual</option><option value="razorpay">Razorpay (adapter)</option></select></label>
      <label>Name<input className="proposal-input" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} /></label>
      <label>Secret / API key<input className="proposal-input" type="password" value={form.secret} onChange={e=>setForm(f=>({...f,secret:e.target.value}))} placeholder="Encrypted on save" /></label>
      <label>Webhook secret<input className="proposal-input" type="password" value={form.webhookSecret} onChange={e=>setForm(f=>({...f,webhookSecret:e.target.value}))} placeholder="Encrypted on save" /></label>
      <label className="proposal-check"><input type="checkbox" checked={form.testMode} onChange={e=>setForm(f=>({...f,testMode:e.target.checked}))} /> Test mode</label>
      <label className="proposal-check"><input type="checkbox" checked={form.isActive} onChange={e=>setForm(f=>({...f,isActive:e.target.checked}))} /> Active</label>
    </div>
    <Button size="sm" onClick={save}>Save provider</Button>
    <div style={{marginTop:12}}>{items.map(c => <div key={c.id} className="proposal-activity"><div><strong>{c.name}</strong><div className="assistant-muted" style={{padding:0}}>{c.provider} · {c.testMode ? 'Test mode' : 'Live'} · {c.isActive ? 'Active' : 'Inactive'} · Secret {c.hasSecret ? 'set' : 'not set'}</div></div><Badge tone={c.isActive?'success':'neutral'}>{c.provider}</Badge></div>)}</div>
  </section>
}

export function InvoicesPage() {
  const { activeOrgId } = useOrganization()
  const params = useParams()
  const navigate = useNavigate()
  const selectedId = params.id || null
  const [items, setItems] = useState([])
  const [overdue, setOverdue] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [tab, setTab] = useState('dashboard')

  const load = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true); setError('')
    try { const [l, o] = await Promise.all([invoicesService.list(activeOrgId), invoicesService.overdue(activeOrgId)]); setItems(l?.data?.items || l?.items || []); setOverdue(o?.data?.items || o?.items || []) }
    catch (e) { setError(e?.message || 'Unable to load invoices.') } finally { setLoading(false) }
  }, [activeOrgId])
  useEffect(() => { load() }, [load])

  const summary = useMemo(() => items.reduce((a, i) => { a.total += Number(i.grandTotal||0); a.paid += Number(i.amountPaid||0); a.outstanding += Number(i.outstandingAmount||0); return a }, { total:0, paid:0, outstanding:0 }), [items])

  if (selectedId) return <div className="page"><InvoiceDetail orgId={activeOrgId} id={selectedId} onBack={() => navigate('/invoices')} onChanged={load} /></div>

  return <div className="page proposals-page">
    <PageHeader eyebrow="Finance" title="Invoices" description="Create invoices, record payments, track overdue balances, and export professional PDFs." actions={<Button leadingIcon={Plus} onClick={() => setShowCreate(true)}>New invoice</Button>} />
    {error ? <div className="assistant-banner assistant-banner--danger"><span>{error}</span></div> : null}
    <div className="proposal-preview__meta" style={{marginBottom:12}}>
      <div><span>Total invoiced</span><strong>{money(summary.total)}</strong></div>
      <div><span>Amount paid</span><strong>{money(summary.paid)}</strong></div>
      <div><span>Outstanding</span><strong>{money(summary.outstanding)}</strong></div>
      <div><span>Overdue</span><strong>{overdue.length}</strong></div>
    </div>
    <div className="proposal-tabs" style={{marginBottom:12}}>
      {['dashboard','overdue','settings'].map(t => <button key={t} type="button" className={`proposal-tab ${tab===t?'is-active':''}`} onClick={() => setTab(t)}>{t[0].toUpperCase()+t.slice(1)}</button>)}
      <Button variant="ghost" size="sm" leadingIcon={RefreshCw} onClick={load}>Refresh</Button>
    </div>
    {tab === 'dashboard' ? <>
      <RevenueChart invoices={items} />
      <section className="proposal-card" style={{marginTop:12}}><div className="proposal-card__head"><h3>Invoices</h3></div>
        {loading ? <LoadingSkeleton rows={5} /> : items.length === 0 ? <EmptyState icon={FileText} title="No invoices yet" description="Create an invoice or generate one from an approved proposal." action={<Button leadingIcon={Plus} onClick={() => setShowCreate(true)}>Create invoice</Button>} /> : <div className="proposal-list">{items.map(inv => <button key={inv.id} type="button" className="proposal-list-item" onClick={() => navigate(`/invoices/${inv.id}`)}><div><div className="proposal-list-item__title"><strong>{inv.invoiceNumber}</strong><Badge tone={STATUS_TONE[inv.status] || 'neutral'}>{inv.status}</Badge></div><div className="assistant-muted" style={{padding:0}}>{inv.customerCompany || inv.customerName || 'Customer'} · Due {inv.dueDate ? String(inv.dueDate).slice(0,10) : '—'}</div></div><div className="proposal-list-item__meta"><strong>{money(inv.grandTotal, inv.currency)}</strong><span>Outstanding {money(inv.outstandingAmount, inv.currency)}</span></div></button>)}</div>}
      </section>
    </> : null}
    {tab === 'overdue' ? <section className="proposal-card"><div className="proposal-card__head"><h3>Overdue invoices</h3></div>{overdue.length === 0 ? <p className="assistant-muted">No overdue invoices.</p> : <div className="proposal-list">{overdue.map(inv => <button key={inv.id} type="button" className="proposal-list-item" onClick={() => navigate(`/invoices/${inv.id}`)}><div><div className="proposal-list-item__title"><strong>{inv.invoiceNumber}</strong><Badge tone="danger">OVERDUE</Badge></div><div className="assistant-muted" style={{padding:0}}>{inv.customerCompany || inv.customerName} · Due {String(inv.dueDate).slice(0,10)}</div></div><div className="proposal-list-item__meta"><strong>{money(inv.outstandingAmount, inv.currency)}</strong></div></button>)}</div>}</section> : null}
    {tab === 'settings' ? <ProviderSettings orgId={activeOrgId} /> : null}
    <CreateInvoiceModal open={showCreate} onClose={() => setShowCreate(false)} orgId={activeOrgId} onCreated={(inv) => { setShowCreate(false); load(); if (inv?.id) navigate(`/invoices/${inv.id}`) }} />
  </div>
}

export default InvoicesPage
