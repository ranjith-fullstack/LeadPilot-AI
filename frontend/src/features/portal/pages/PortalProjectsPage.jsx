import { useEffect, useState } from 'react'
import { portalApi } from '../services/portalApi'

export function PortalProjectsPage() {
  const [items, setItems] = useState([])
  const [selected, setSelected] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => { portalApi.projects().then(r => setItems(r?.data?.items || r?.items || [])).catch(e => setErr(e?.message || 'Unable to load projects')) }, [])
  const open = async (id) => { try { const r = await portalApi.project(id); setSelected(r?.data?.project || r?.project) } catch (e) { setErr(e?.message || 'Unable to load project') } }
  return <div className="portal-page">
    <h1>Projects</h1>
    <p className="portal-muted">Track project progress, milestones, deliverables, and files.</p>
    {err ? <div className="portal-alert">{err}</div> : null}
    <div className="portal-split">
      <section className="portal-panel"><h2>Projects</h2>{items.length === 0 ? <div className="portal-muted">No projects assigned.</div> : items.map(p => <button key={p.id} type="button" className={`portal-row portal-row--btn ${selected?.id === p.id ? 'is-active' : ''}`} onClick={() => open(p.id)}><span><strong>{p.title}</strong><small>{p.status}</small></span><span>{p.expectedCompletionDate ? String(p.expectedCompletionDate).slice(0, 10) : '—'}</span></button>)}</section>
      <section className="portal-panel">{!selected ? <div className="portal-muted">Select a project.</div> : <>
        <h2>{selected.title}</h2><div className="portal-muted">{selected.status}</div>
        <p style={{ whiteSpace: 'pre-wrap' }}>{selected.description || 'No description.'}</p>
        <div className="portal-meta"><div><span>Start</span><strong>{selected.startDate ? String(selected.startDate).slice(0, 10) : '—'}</strong></div><div><span>Expected completion</span><strong>{selected.expectedCompletionDate ? String(selected.expectedCompletionDate).slice(0, 10) : '—'}</strong></div></div>
        <div className="portal-section"><h3>Milestones</h3>{(selected.milestones || []).length === 0 ? <div className="portal-muted">No milestones.</div> : selected.milestones.map(m => <div key={m.id} className="portal-row"><span><strong>{m.title}</strong><small>{m.description || ''}</small></span><span><span className="portal-status">{m.status}</span><small>{m.dueDate ? String(m.dueDate).slice(0, 10) : ''}</small></span></div>)}</div>
        <div className="portal-section"><h3>Deliverables</h3><pre className="portal-pre">{JSON.stringify(selected.deliverables || [], null, 2)}</pre></div>
        <div className="portal-section"><h3>Files</h3><pre className="portal-pre">{JSON.stringify(selected.files || [], null, 2)}</pre></div>
      </>}</section>
    </div>
  </div>
}
export default PortalProjectsPage
