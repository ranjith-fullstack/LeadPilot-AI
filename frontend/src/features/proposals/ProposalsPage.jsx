import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { IconButton } from '../../components/common/IconButton'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { useOrganization } from '../../context/OrganizationContext'
import { proposalsService } from './services/proposalsService'
import { Activity, ArrowLeft, CheckCircle2, Copy, Download, ExternalLink, Eye, FilePlus2, FileText, Link2, Plus, RefreshCw, Save, Send, ShieldCheck, Sparkles, Trash2, Wand2, X } from 'lucide-react'

const TYPES = [
  ['WEBSITE_DEVELOPMENT', 'Website development'],
  ['WEBSITE_REDESIGN', 'Website redesign'],
  ['SEO_SERVICES', 'SEO services'],
  ['AI_AUTOMATION', 'AI automation'],
  ['CRM_IMPLEMENTATION', 'CRM implementation'],
  ['SOFTWARE_DEVELOPMENT', 'Software development'],
  ['MAINTENANCE_SERVICES', 'Maintenance services'],
  ['CUSTOM', 'Custom project'],
]

const STATUS_TONE = { DRAFT: 'neutral', INTERNAL_REVIEW: 'warning', APPROVED: 'info', SENT: 'brand', VIEWED: 'info', ACCEPTED: 'success', REJECTED: 'danger', EXPIRED: 'neutral' }

const EMPTY_ITEM = () => ({ name: '', description: '', quantity: 1, unit: 'item', unitPrice: 0, discountPercent: 0, taxPercent: 0 })

function money(value, currency = 'USD') {
  const n = Number(value || 0)
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n) } catch { return `${currency} ${n.toFixed(2)}` }
}

function calcItem(item) {
  const qty = Math.max(0, Number(item.quantity || 0))
  const price = Number(item.unitPrice || 0)
  const discount = Math.min(100, Math.max(0, Number(item.discountPercent || 0)))
  const tax = Math.min(100, Math.max(0, Number(item.taxPercent || 0)))
  const subtotal = qty * price
  const discountAmt = subtotal * (discount / 100)
  const taxable = Math.max(0, subtotal - discountAmt)
  const taxAmt = taxable * (tax / 100)
  return { lineSubtotal: subtotal, lineDiscount: discountAmt, lineTax: taxAmt, lineTotal: taxable + taxAmt }
}

function calcTotals(items = []) {
  return items.reduce((acc, item) => {
    const c = calcItem(item)
    acc.subtotal += c.lineSubtotal; acc.discountTotal += c.lineDiscount; acc.taxTotal += c.lineTax; acc.grandTotal += c.lineTotal
    return acc
  }, { subtotal: 0, discountTotal: 0, taxTotal: 0, grandTotal: 0 })
}

function defaultSections() {
  return [
    ['executive_summary', 'Executive Summary'], ['requirements', 'Customer Requirements'], ['solution', 'Proposed Solution'], ['scope', 'Project Scope'], ['deliverables', 'Deliverables'], ['technical_architecture', 'Technical Architecture Summary'], ['milestones', 'Development Milestones'], ['timeline', 'Project Timeline'], ['pricing_explanation', 'Pricing Explanation'], ['expected_outcomes', 'Expected Outcomes'], ['assumptions', 'Assumptions'], ['exclusions', 'Exclusions'], ['terms', 'Terms and Conditions'],
  ].map(([key, title], position) => ({ key, title, content: '', position, visible: true, isCustom: false }))
}

function normalizeProposal(p) {
  if (!p) return null
  return {
    ...p,
    sections: (p.sections?.length ? p.sections : defaultSections()).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((s, i) => ({ ...s, position: i })),
    items: (p.items || []).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map((it, i) => ({ ...EMPTY_ITEM(), ...it, position: i })),
  }
}

function ProposalEditor({ orgId, proposalId, onBack, onChanged }) {
  const [proposal, setProposal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [activities, setActivities] = useState([])
  const [tab, setTab] = useState('editor')
  const [shareUrl, setShareUrl] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [aiMissing, setAiMissing] = useState([])
  const [confirmDelete, setConfirmDelete] = useState(false)

  const load = useCallback(async () => {
    if (!orgId || !proposalId) return
    setLoading(true); setError('')
    try {
      const [pRes, aRes] = await Promise.all([proposalsService.get(orgId, proposalId), proposalsService.activities(orgId, proposalId)])
      setProposal(normalizeProposal(pRes?.data?.proposal || pRes?.proposal))
      setActivities(aRes?.data?.items || aRes?.items || [])
    } catch (e) { setError(e?.message || 'Unable to load proposal.') }
    finally { setLoading(false) }
  }, [orgId, proposalId])

  useEffect(() => { load() }, [load])

  const totals = useMemo(() => calcTotals(proposal?.items || []), [proposal?.items])
  const setField = (key, value) => setProposal((p) => ({ ...p, [key]: value }))
  const setSection = (index, patch) => setProposal((p) => ({ ...p, sections: p.sections.map((s, i) => i === index ? { ...s, ...patch } : s) }))
  const moveSection = (index, dir) => setProposal((p) => {
    const next = p.sections.slice()
    const target = index + dir
    if (target < 0 || target >= next.length) return p
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    return { ...p, sections: next.map((s, i) => ({ ...s, position: i })) }
  })
  const addSection = () => setProposal((p) => ({ ...p, sections: [...p.sections, { key: `custom_${Date.now()}`, title: 'New Section', content: '', position: p.sections.length, visible: true, isCustom: true }] }))
  const removeSection = (index) => setProposal((p) => ({ ...p, sections: p.sections.filter((_, i) => i !== index).map((s, i) => ({ ...s, position: i })) }))
  const setItem = (index, patch) => setProposal((p) => ({ ...p, items: p.items.map((it, i) => i === index ? { ...it, ...patch } : it) }))
  const addItem = () => setProposal((p) => ({ ...p, items: [...p.items, { ...EMPTY_ITEM(), position: p.items.length }] }))
  const removeItem = (index) => setProposal((p) => ({ ...p, items: p.items.filter((_, i) => i !== index).map((it, i) => ({ ...it, position: i })) }))

  const save = async () => {
    if (!proposal) return
    setSaving(true); setError(''); setNotice('')
    try {
      const payload = {
        ...proposal,
        issueDate: proposal.issueDate ? new Date(proposal.issueDate).toISOString() : null,
        validUntil: proposal.validUntil ? new Date(proposal.validUntil).toISOString() : null,
        items: proposal.items.map((it, i) => ({ ...it, position: i })),
        sections: proposal.sections.map((s, i) => ({ ...s, position: i })),
      }
      const res = await proposalsService.update(orgId, proposal.id, payload)
      setProposal(normalizeProposal(res?.data?.proposal || res?.proposal))
      setNotice('Proposal saved. Totals were recalculated on the server.')
      onChanged?.()
      load()
    } catch (e) { setError(e?.message || 'Unable to save proposal.') }
    finally { setSaving(false) }
  }

  const generateAi = async () => {
    setBusy('ai'); setError(''); setNotice('')
    try {
      const res = await proposalsService.generateAi(orgId, proposal.id, aiPrompt)
      const data = res?.data || res
      setProposal(normalizeProposal(data?.proposal))
      setAiMissing(data?.missingDetails || [])
      setNotice(data?.warning || (data?.aiAvailable ? 'AI draft generated. Review all content before approving.' : 'Fallback draft generated. Review all [To be confirmed] fields.'))
      onChanged?.(); load()
    } catch (e) { setError(e?.message || 'Unable to generate AI draft.') }
    finally { setBusy('') }
  }

  const approve = async () => { setBusy('approve'); setError(''); try { const res = await proposalsService.approve(orgId, proposal.id); setProposal(normalizeProposal(res?.data?.proposal || res?.proposal)); setNotice('Proposal approved. You can now share it.'); onChanged?.(); load() } catch (e) { setError(e?.message || 'Unable to approve proposal.') } finally { setBusy('') } }
  const share = async () => { setBusy('share'); setError(''); try { const res = await proposalsService.share(orgId, proposal.id, 14); const data = res?.data || res; setProposal(normalizeProposal(data?.proposal)); const token = data?.share?.token; setShareUrl(token ? `${window.location.origin}/proposal/${token}` : ''); setNotice('Share link created. The proposal is marked as sent.'); onChanged?.(); load() } catch (e) { setError(e?.message || 'Unable to create share link.') } finally { setBusy('') } }
  const revoke = async () => { setBusy('revoke'); setError(''); try { await proposalsService.revokeLink(orgId, proposal.id); setShareUrl(''); setNotice('Active share links revoked.'); load() } catch (e) { setError(e?.message || 'Unable to revoke link.') } finally { setBusy('') } }
  const exportPdf = async () => { setBusy('pdf'); setError(''); try { await proposalsService.downloadPdf(orgId, proposal.id, `${proposal.proposalNumber || 'proposal'}.pdf`); setNotice('PDF exported.'); load() } catch (e) { setError(e?.message || 'Unable to export PDF.') } finally { setBusy('') } }
  const remove = async () => { setBusy('delete'); try { await proposalsService.remove(orgId, proposal.id); onChanged?.(); onBack?.() } catch (e) { setError(e?.message || 'Unable to delete proposal.') } finally { setBusy(''); setConfirmDelete(false) } }

  if (loading) return <LoadingSkeleton rows={8} />
  if (!proposal) return <EmptyState icon={FileText} title="Proposal not found" description={error || 'The proposal could not be loaded.'} action={<Button onClick={onBack}>Back</Button>} />

  return (
    <div className="proposal-editor">
      <div className="proposal-editor__top">
        <div className="proposal-editor__top-left">
          <Button variant="ghost" size="sm" leadingIcon={ArrowLeft} onClick={onBack}>Back</Button>
          <div>
            <div className="proposal-editor__title-row"><h2>{proposal.title || 'Untitled proposal'}</h2><Badge tone={STATUS_TONE[proposal.status] || 'neutral'}>{proposal.status}</Badge></div>
            <p className="assistant-muted" style={{ padding: 0 }}>{proposal.proposalNumber} · {proposal.customerCompany || proposal.customerName || 'No customer'} · {money(totals.grandTotal, proposal.currency)}</p>
          </div>
        </div>
        <div className="proposal-editor__actions">
          <Button size="sm" variant="ghost" leadingIcon={RefreshCw} onClick={load}>Refresh</Button>
          <Button size="sm" variant="ghost" leadingIcon={Download} onClick={exportPdf} loading={busy === 'pdf'}>PDF</Button>
          <Button size="sm" variant="ghost" leadingIcon={ShieldCheck} onClick={approve} loading={busy === 'approve'} disabled={proposal.status === 'APPROVED'}>Approve</Button>
          <Button size="sm" variant="ghost" leadingIcon={Send} onClick={share} loading={busy === 'share'}>Share</Button>
          <Button size="sm" leadingIcon={Save} onClick={save} loading={saving}>Save draft</Button>
        </div>
      </div>
      {error ? <div className="assistant-banner assistant-banner--danger"><AlertIcon /> <span>{error}</span><IconButton label="Dismiss" onClick={() => setError('')}><X size={14} /></IconButton></div> : null}
      {notice ? <div className="assistant-banner assistant-banner--success"><CheckCircle2 size={16} /> <span>{notice}</span><IconButton label="Dismiss" onClick={() => setNotice('')}><X size={14} /></IconButton></div> : null}
      {shareUrl ? <div className="assistant-banner assistant-banner--warning"><Link2 size={16} /> <span style={{ overflowWrap: 'anywhere' }}>Share link: {shareUrl}</span><Button size="sm" variant="ghost" onClick={() => navigator.clipboard?.writeText(shareUrl)}>Copy</Button><Button size="sm" variant="ghost" onClick={revoke} loading={busy === 'revoke'}>Revoke</Button></div> : null}

      <div className="proposal-tabs">
        {['editor','quotation','ai','preview','activity'].map((t) => <button key={t} type="button" className={`proposal-tab ${tab === t ? 'is-active' : ''}`} onClick={() => setTab(t)}>{t === 'ai' ? 'AI generation' : t.charAt(0).toUpperCase() + t.slice(1)}</button>)}
      </div>

      {tab === 'editor' ? (
        <div className="proposal-grid">
          <div className="proposal-main">
            <section className="proposal-card">
              <h3>Proposal details</h3>
              <div className="proposal-form-grid">
                <label>Title<input className="proposal-input" value={proposal.title || ''} onChange={(e) => setField('title', e.target.value)} /></label>
                <label>Type<select className="proposal-input" value={proposal.type || 'CUSTOM'} onChange={(e) => setField('type', e.target.value)}>{TYPES.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <label>Customer name<input className="proposal-input" value={proposal.customerName || ''} onChange={(e) => setField('customerName', e.target.value)} /></label>
                <label>Customer company<input className="proposal-input" value={proposal.customerCompany || ''} onChange={(e) => setField('customerCompany', e.target.value)} /></label>
                <label>Customer email<input className="proposal-input" value={proposal.customerEmail || ''} onChange={(e) => setField('customerEmail', e.target.value)} /></label>
                <label>Customer phone<input className="proposal-input" value={proposal.customerPhone || ''} onChange={(e) => setField('customerPhone', e.target.value)} /></label>
                <label className="proposal-span-2">Customer address<textarea className="proposal-input" rows={2} value={proposal.customerAddress || ''} onChange={(e) => setField('customerAddress', e.target.value)} /></label>
                <label>Currency<input className="proposal-input" value={proposal.currency || 'USD'} onChange={(e) => setField('currency', e.target.value.toUpperCase().slice(0,3))} /></label>
                <label>Status<select className="proposal-input" value={proposal.status} onChange={(e) => setField('status', e.target.value)}><option value="DRAFT">Draft</option><option value="INTERNAL_REVIEW">Internal review</option></select></label>
                <label>Issue date<input className="proposal-input" type="date" value={proposal.issueDate ? String(proposal.issueDate).slice(0,10) : ''} onChange={(e) => setField('issueDate', e.target.value)} /></label>
                <label>Valid until<input className="proposal-input" type="date" value={proposal.validUntil ? String(proposal.validUntil).slice(0,10) : ''} onChange={(e) => setField('validUntil', e.target.value)} /></label>
              </div>
            </section>
            <section className="proposal-card">
              <div className="proposal-card__head"><h3>Proposal sections</h3><Button size="sm" variant="ghost" leadingIcon={Plus} onClick={addSection}>Add section</Button></div>
              <div className="proposal-sections">
                {proposal.sections.map((section, index) => (
                  <div key={section.id || section.key + index} className="proposal-section">
                    <div className="proposal-section__head">
                      <input className="proposal-input proposal-input--title" value={section.title} onChange={(e) => setSection(index, { title: e.target.value })} />
                      <div className="proposal-section__controls">
                        <label className="proposal-check"><input type="checkbox" checked={section.visible !== false} onChange={(e) => setSection(index, { visible: e.target.checked })} /> Visible</label>
                        <Button size="sm" variant="ghost" onClick={() => moveSection(index, -1)}>Up</Button>
                        <Button size="sm" variant="ghost" onClick={() => moveSection(index, 1)}>Down</Button>
                        <Button size="sm" variant="ghost" onClick={() => removeSection(index)}>Remove</Button>
                      </div>
                    </div>
                    <textarea className="proposal-input" rows={4} value={section.content || ''} onChange={(e) => setSection(index, { content: e.target.value })} placeholder="Section content..." />
                  </div>
                ))}
              </div>
            </section>
          </div>
          <aside className="proposal-side">
            <section className="proposal-card"><h3>Cover / summary</h3><label>Project description<textarea className="proposal-input" rows={4} value={proposal.projectDescription || ''} onChange={(e) => setField('projectDescription', e.target.value)} /></label><label>Notes<textarea className="proposal-input" rows={3} value={proposal.notes || ''} onChange={(e) => setField('notes', e.target.value)} /></label></section>
            <section className="proposal-card"><h3>Terms</h3><label>Payment terms<textarea className="proposal-input" rows={3} value={proposal.paymentTerms || ''} onChange={(e) => setField('paymentTerms', e.target.value)} /></label><label>Terms and conditions<textarea className="proposal-input" rows={4} value={proposal.termsAndConditions || ''} onChange={(e) => setField('termsAndConditions', e.target.value)} /></label></section>
            <section className="proposal-card proposal-danger-zone"><h3>Actions</h3><Button size="sm" variant="ghost" leadingIcon={Trash2} onClick={() => setConfirmDelete(true)}>Delete proposal</Button></section>
          </aside>
        </div>
      ) : null}

      {tab === 'quotation' ? (
        <section className="proposal-card">
          <div className="proposal-card__head"><h3>Quotation</h3><Button size="sm" variant="ghost" leadingIcon={Plus} onClick={addItem}>Add item</Button></div>
          <div className="proposal-table-wrap">
            <table className="proposal-table">
              <thead><tr><th>Item</th><th>Qty</th><th>Unit</th><th>Unit price</th><th>Discount %</th><th>Tax %</th><th>Line total</th><th></th></tr></thead>
              <tbody>
                {proposal.items.map((item, index) => { const c = calcItem(item); return (
                  <tr key={item.id || index}>
                    <td><input className="proposal-input" value={item.name} onChange={(e) => setItem(index, { name: e.target.value })} placeholder="Item name" /><textarea className="proposal-input" rows={2} value={item.description || ''} onChange={(e) => setItem(index, { description: e.target.value })} placeholder="Description" /></td>
                    <td><input className="proposal-input" type="number" min="0" step="0.01" value={item.quantity} onChange={(e) => setItem(index, { quantity: e.target.value })} /></td>
                    <td><input className="proposal-input" value={item.unit || ''} onChange={(e) => setItem(index, { unit: e.target.value })} /></td>
                    <td><input className="proposal-input" type="number" step="0.01" value={item.unitPrice} onChange={(e) => setItem(index, { unitPrice: e.target.value })} /></td>
                    <td><input className="proposal-input" type="number" min="0" max="100" step="0.01" value={item.discountPercent} onChange={(e) => setItem(index, { discountPercent: e.target.value })} /></td>
                    <td><input className="proposal-input" type="number" min="0" max="100" step="0.01" value={item.taxPercent} onChange={(e) => setItem(index, { taxPercent: e.target.value })} /></td>
                    <td className="proposal-money">{money(c.lineTotal, proposal.currency)}<div className="assistant-muted" style={{ padding: 0 }}>Subtotal {money(c.lineSubtotal, proposal.currency)}</div></td>
                    <td><Button size="sm" variant="ghost" onClick={() => removeItem(index)}>Remove</Button></td>
                  </tr>
                ) })}
              </tbody>
            </table>
          </div>
          <div className="proposal-totals">
            <div><span>Subtotal</span><strong>{money(totals.subtotal, proposal.currency)}</strong></div>
            <div><span>Discount total</span><strong>{money(totals.discountTotal, proposal.currency)}</strong></div>
            <div><span>Tax total</span><strong>{money(totals.taxTotal, proposal.currency)}</strong></div>
            <div className="proposal-totals__grand"><span>Grand total</span><strong>{money(totals.grandTotal, proposal.currency)}</strong></div>
            <p className="assistant-muted" style={{ padding: 0 }}>Displayed totals are preview-only. Backend recalculates and stores authoritative totals on save.</p>
          </div>
        </section>
      ) : null}

      {tab === 'ai' ? (
        <section className="proposal-card">
          <div className="proposal-card__head"><h3>AI proposal generation</h3><Badge tone="brand">Local Ollama / fallback</Badge></div>
          <p className="assistant-muted" style={{ padding: 0, marginBottom: 12 }}>Uses existing lead, company and deal context. Missing details are marked for manual review. No prices, guarantees or commitments are invented.</p>
          <label>Optional instruction<textarea className="proposal-input" rows={4} value={aiPrompt} onChange={(e) => setAiPrompt(e.target.value)} placeholder="e.g. Focus on CRM implementation for a mid-market sales team" /></label>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}><Button leadingIcon={Wand2} onClick={generateAi} loading={busy === 'ai'}>Generate AI draft</Button><Button variant="ghost" onClick={save} loading={saving}>Save current draft</Button></div>
          {aiMissing.length ? <div className="assistant-banner assistant-banner--warning" style={{ marginTop: 12 }}><Sparkles size={16} /><span>Missing details: {aiMissing.join(' | ')}</span></div> : null}
        </section>
      ) : null}

      {tab === 'preview' ? (
        <section className="proposal-card proposal-preview">
          <div className="proposal-preview__cover">
            <div><p className="eyebrow">{proposal.proposalNumber}</p><h2>{proposal.title}</h2><p>{proposal.customerCompany || proposal.customerName || 'Customer [To be confirmed]'}</p></div>
            <Badge tone={STATUS_TONE[proposal.status] || 'neutral'}>{proposal.status}</Badge>
          </div>
          <div className="proposal-preview__meta">
            <div><span>Issue date</span><strong>{proposal.issueDate ? String(proposal.issueDate).slice(0,10) : '—'}</strong></div>
            <div><span>Valid until</span><strong>{proposal.validUntil ? String(proposal.validUntil).slice(0,10) : '—'}</strong></div>
            <div><span>Currency</span><strong>{proposal.currency}</strong></div>
            <div><span>Grand total</span><strong>{money(totals.grandTotal, proposal.currency)}</strong></div>
          </div>
          {proposal.sections.filter((s) => s.visible !== false).map((s) => (
            <div key={s.id || s.key} className="proposal-preview__section"><h3>{s.title}</h3><pre>{s.content || '[To be confirmed]'}</pre></div>
          ))}
          <div className="proposal-preview__section"><h3>Pricing</h3>
            <table className="proposal-table"><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>
              {proposal.items.map((it, i) => { const c = calcItem(it); return <tr key={i}><td>{it.name || 'Item'}<div className="assistant-muted" style={{ padding: 0 }}>{it.description}</div></td><td>{it.quantity} {it.unit}</td><td>{money(it.unitPrice, proposal.currency)}</td><td>{money(c.lineTotal, proposal.currency)}</td></tr> })}
            </tbody></table>
            <div className="proposal-totals"><div className="proposal-totals__grand"><span>Grand total</span><strong>{money(totals.grandTotal, proposal.currency)}</strong></div></div>
          </div>
          <div className="proposal-preview__section"><h3>Signature</h3><p>Customer signature: ____________________</p><p>Date: ____________________</p></div>
        </section>
      ) : null}

      {tab === 'activity' ? (
        <section className="proposal-card">
          <div className="proposal-card__head"><h3>Activity timeline</h3><Button size="sm" variant="ghost" leadingIcon={RefreshCw} onClick={load}>Refresh</Button></div>
          <div className="proposal-activity-list">
            {activities.length === 0 ? <p className="assistant-muted">No activity yet.</p> : activities.map((a) => (
              <div key={a.id} className="proposal-activity"><div><strong>{a.title}</strong><div className="assistant-muted" style={{ padding: 0 }}>{a.detail || a.type}</div></div><div className="assistant-muted" style={{ padding: 0 }}>{new Date(a.createdAt).toLocaleString()}</div></div>
            ))}
          </div>
        </section>
      ) : null}

      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={remove} title="Delete proposal?" description="This proposal will be removed from the active list." confirmLabel="Delete" loading={busy === 'delete'} />
    </div>
  )
}

function AlertIcon() { return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> }

export function ProposalsPage() {
  const { activeOrgId } = useOrganization()
  const navigate = useNavigate()
  const params = useParams()
  const selectedId = params.id || null
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [q, setQ] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [templates, setTemplates] = useState([])
  const [tab, setTab] = useState('proposals')

  const load = useCallback(async () => {
    if (!activeOrgId) return
    setLoading(true); setError('')
    try {
      const [pRes, tRes] = await Promise.all([
        proposalsService.list(activeOrgId, { status: statusFilter || undefined, q: q || undefined }),
        proposalsService.templates(activeOrgId).catch(() => ({ data: { items: [] } })),
      ])
      setItems(pRes?.data?.items || pRes?.items || [])
      setTemplates(tRes?.data?.items || tRes?.items || [])
    } catch (e) { setError(e?.message || 'Unable to load proposals.') }
    finally { setLoading(false) }
  }, [activeOrgId, statusFilter, q])

  useEffect(() => { load() }, [load])

  const openProposal = (id) => navigate(`/proposals/${id}`)
  const closeProposal = () => navigate('/proposals')

  if (selectedId) {
    return <div className="page"><ProposalEditor orgId={activeOrgId} proposalId={selectedId} onBack={closeProposal} onChanged={load} /></div>
  }

  return (
    <div className="page proposals-page">
      <PageHeader
        eyebrow="Sales"
        title="Proposals"
        description="Create, generate, approve, share and export professional proposals and quotations."
        actions={<Button leadingIcon={Plus} onClick={() => setShowCreate(true)}>New proposal</Button>}
      />
      {error ? <div className="assistant-banner assistant-banner--danger"><AlertIcon /><span>{error}</span></div> : null}
      <div className="proposal-tabs" style={{ marginBottom: 12 }}>
        <button type="button" className={`proposal-tab ${tab === 'proposals' ? 'is-active' : ''}`} onClick={() => setTab('proposals')}>Dashboard</button>
        <button type="button" className={`proposal-tab ${tab === 'templates' ? 'is-active' : ''}`} onClick={() => setTab('templates')}>Templates</button>
      </div>

      {tab === 'proposals' ? (
        <>
          <div className="proposal-toolbar">
            <input className="proposal-input" style={{ maxWidth: 280 }} placeholder="Search proposals..." value={q} onChange={(e) => setQ(e.target.value)} />
            <select className="proposal-input" style={{ maxWidth: 220 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {Object.keys(STATUS_TONE).map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
            </select>
            <Button variant="ghost" leadingIcon={RefreshCw} onClick={load}>Refresh</Button>
          </div>
          {loading ? <LoadingSkeleton rows={6} /> : items.length === 0 ? (
            <EmptyState icon={FileText} title="No proposals yet" description="Create a proposal, generate an AI draft, review pricing, and export a professional PDF." action={<Button leadingIcon={Plus} onClick={() => setShowCreate(true)}>Create proposal</Button>} />
          ) : (
            <div className="proposal-list">
              {items.map((p) => (
                <button key={p.id} type="button" className="proposal-list-item" onClick={() => openProposal(p.id)}>
                  <div>
                    <div className="proposal-list-item__title"><strong>{p.title}</strong><Badge tone={STATUS_TONE[p.status] || 'neutral'}>{p.status}</Badge></div>
                    <div className="assistant-muted" style={{ padding: 0 }}>{p.proposalNumber} · {p.customerCompany || p.customerName || 'No customer'} · {p.type?.replaceAll('_', ' ')}</div>
                  </div>
                  <div className="proposal-list-item__meta">
                    <strong>{money(p.grandTotal, p.currency)}</strong>
                    <span>{p.updatedAt ? new Date(p.updatedAt).toLocaleDateString() : ''}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <TemplatesPanel orgId={activeOrgId} templates={templates} onCreated={load} />
      )}

      <CreateProposalModal open={showCreate} onClose={() => setShowCreate(false)} orgId={activeOrgId} templates={templates} onCreated={(p) => { setShowCreate(false); load(); if (p?.id) openProposal(p.id) }} />
    </div>
  )
}

function TemplatesPanel({ orgId, templates, onCreated }) {
  const [name, setName] = useState('')
  const [type, setType] = useState('CUSTOM')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const create = async () => {
    if (!name.trim()) return
    setSaving(true); setError('')
    try { await proposalsService.createTemplate(orgId, { name: name.trim(), type }); setName(''); onCreated?.() } catch (e) { setError(e?.message || 'Unable to create template.') } finally { setSaving(false) }
  }
  return (
    <section className="proposal-card">
      <div className="proposal-card__head"><h3>Proposal templates</h3></div>
      {error ? <div className="assistant-banner assistant-banner--danger"><AlertIcon /><span>{error}</span></div> : null}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input className="proposal-input" style={{ maxWidth: 260 }} placeholder="Template name" value={name} onChange={(e) => setName(e.target.value)} />
        <select className="proposal-input" style={{ maxWidth: 220 }} value={type} onChange={(e) => setType(e.target.value)}>{TYPES.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select>
        <Button onClick={create} loading={saving} leadingIcon={Plus}>Create template</Button>
      </div>
      <div className="proposal-list">
        {templates.length === 0 ? <p className="assistant-muted">No templates yet. Create one to reuse sections and terms.</p> : templates.map((t) => (
          <div key={t.id} className="proposal-list-item" style={{ cursor: 'default' }}><div><strong>{t.name}</strong><div className="assistant-muted" style={{ padding: 0 }}>{t.type?.replaceAll('_', ' ')} · {t.defaultCurrency}</div></div><Badge tone="neutral">Template</Badge></div>
        ))}
      </div>
    </section>
  )
}

function CreateProposalModal({ open, onClose, orgId, templates, onCreated }) {
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({ title: '', type: 'CUSTOM', customerName: '', customerCompany: '', customerEmail: '', projectDescription: '', templateId: '', currency: 'USD' })
  useEffect(() => { if (open) { setStep(1); setError(''); setForm({ title: '', type: 'CUSTOM', customerName: '', customerCompany: '', customerEmail: '', projectDescription: '', templateId: '', currency: 'USD' }) } }, [open])
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const submit = async () => {
    if (!form.title.trim()) { setError('Title is required'); return }
    setSaving(true); setError('')
    try {
      const res = await proposalsService.create(orgId, { ...form, templateId: form.templateId || undefined })
      onCreated?.(res?.data?.proposal || res?.proposal)
    } catch (e) { setError(e?.message || 'Unable to create proposal.') }
    finally { setSaving(false) }
  }
  return (
    <Modal open={open} onClose={saving ? undefined : onClose} title="Create proposal" description="Step-by-step proposal setup. You can generate AI content after creation." footer={<><Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>{step > 1 ? <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={saving}>Back</Button> : null}{step < 3 ? <Button onClick={() => setStep((s) => s + 1)}>Next</Button> : <Button onClick={submit} loading={saving}>Create proposal</Button>}</>}>
      {error ? <div className="assistant-banner assistant-banner--danger" style={{ marginBottom: 10 }}><AlertIcon /><span>{error}</span></div> : null}
      <p className="assistant-muted" style={{ padding: 0, marginBottom: 10 }}>Step {step} of 3</p>
      {step === 1 ? <div className="proposal-form-grid"><label className="proposal-span-2">Proposal title<input className="proposal-input" value={form.title} onChange={(e) => set('title', e.target.value)} /></label><label>Type<select className="proposal-input" value={form.type} onChange={(e) => set('type', e.target.value)}>{TYPES.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></label><label>Template<select className="proposal-input" value={form.templateId} onChange={(e) => set('templateId', e.target.value)}><option value="">No template</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label></div> : null}
      {step === 2 ? <div className="proposal-form-grid"><label>Customer name<input className="proposal-input" value={form.customerName} onChange={(e) => set('customerName', e.target.value)} /></label><label>Company<input className="proposal-input" value={form.customerCompany} onChange={(e) => set('customerCompany', e.target.value)} /></label><label className="proposal-span-2">Email<input className="proposal-input" value={form.customerEmail} onChange={(e) => set('customerEmail', e.target.value)} /></label></div> : null}
      {step === 3 ? <div className="proposal-form-grid"><label className="proposal-span-2">Project description<textarea className="proposal-input" rows={5} value={form.projectDescription} onChange={(e) => set('projectDescription', e.target.value)} placeholder="Describe the project. AI can help draft sections after creation." /></label><label>Currency<input className="proposal-input" value={form.currency} onChange={(e) => set('currency', e.target.value.toUpperCase().slice(0,3))} /></label></div> : null}
    </Modal>
  )
}

export default ProposalsPage
