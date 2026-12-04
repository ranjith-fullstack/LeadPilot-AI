import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { pipelineService } from './services/pipelineService'

export function PipelinePage() {
  const { activeOrgId } = useOrganization()
  const [pipelines, setPipelines] = useState([])
  const [pipelineId, setPipelineId] = useState('')
  const [pipeline, setPipeline] = useState(null)
  const [deals, setDeals] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [draggedDealId, setDraggedDealId] = useState('')
  const [newDeal, setNewDeal] = useState({ name: '', value: '', stageId: '', leadId: '' })
  const [createOpen, setCreateOpen] = useState(false)

  const load = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const pipelinesResponse = await pipelineService.listPipelines(activeOrgId)
      const items = pipelinesResponse?.data?.items ?? []
      setPipelines(items)
      const selected = pipelineId || (items[0]?.id ?? '')
      if (selected && selected !== pipelineId) setPipelineId(selected)
      const targetId = selected || pipelineId
      if (targetId) {
        const [pipelineResponse, dealsResponse, analyticsResponse] = await Promise.all([
          pipelineService.getPipeline(targetId, activeOrgId),
          pipelineService.listDeals(activeOrgId, { pipelineId: targetId, limit: 200 }),
          pipelineService.analytics(activeOrgId, { pipelineId: targetId }),
        ])
        setPipeline(pipelineResponse?.data?.pipeline ?? null)
        setDeals(dealsResponse?.data?.items ?? [])
        setAnalytics(analyticsResponse?.data ?? null)
      }
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load pipeline.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId, pipelineId])

  useEffect(() => {
    load()
  }, [load])

  async function createDeal() {
    if (!activeOrgId || !pipelineId || !newDeal.name) return
    try {
      await pipelineService.createDeal(activeOrgId, {
        pipelineId,
        stageId: newDeal.stageId || pipeline?.stages?.[0]?.id,
        name: newDeal.name,
        value: newDeal.value ? Number(newDeal.value) : 0,
        leadId: newDeal.leadId || undefined,
      })
      setCreateOpen(false)
      setNewDeal({ name: '', value: '', stageId: '', leadId: '' })
      setNotice('Deal created.')
      await load()
    } catch (createError) {
      setError(createError?.message || 'Unable to create deal.')
    }
  }

  async function moveDeal(dealId, stageId) {
    if (!activeOrgId) return
    try {
      await pipelineService.moveDeal(dealId, activeOrgId, { stageId })
      setNotice('Deal moved.')
      await load()
    } catch (moveError) {
      setError(moveError?.message || 'Unable to move deal.')
    }
  }

  const stages = pipeline?.stages ?? []

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Pipeline" description="Select an organization." /></div>
  }

  if (loading) return <LoadingSkeleton height={320} />

  return (
    <div className="page">
      <PageHeader
        eyebrow="CRM"
        title="Sales pipeline"
        description="Kanban pipeline for deals. Drag cards between stages to update status."
        actions={<Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>New deal</Button>}
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <Select
          hideLabel
          label="Pipeline"
          value={pipelineId}
          onChange={(event) => setPipelineId(event.target.value)}
          options={pipelines.map((item) => ({ value: item.id, label: item.name }))}
          style={{ maxWidth: 260 }}
        />
      </div>

      {analytics ? (
        <div className="scoring-stats">
          <div className="scoring-stat"><strong>{analytics.openDeals}</strong><span>Open deals</span></div>
          <div className="scoring-stat"><strong>{analytics.totalPipelineValue}</strong><span>Pipeline value</span></div>
          <div className="scoring-stat"><strong>{analytics.weightedPipelineValue.toFixed?.(2) ?? analytics.weightedPipelineValue}</strong><span>Weighted value</span></div>
          <div className="scoring-stat"><strong>{analytics.wonDeals}</strong><span>Won deals</span></div>
          <div className="scoring-stat"><strong>{analytics.winRate}%</strong><span>Win rate</span></div>
        </div>
      ) : null}

      <div className="pipeline-board" aria-label="Pipeline board">
        {stages.map((stage) => {
          const stageDeals = deals.filter((deal) => deal.stageId === stage.id)
          return (
            <section
              key={stage.id}
              className="pipeline-column"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                if (draggedDealId) moveDeal(draggedDealId, stage.id)
                setDraggedDealId('')
              }}
            >
              <header className="pipeline-column__head">
                <strong>{stage.name}</strong>
                <Badge tone="neutral">{stageDeals.length}</Badge>
              </header>
              <div className="pipeline-column__cards">
                {stageDeals.map((deal) => (
                  <article
                    key={deal.id}
                    className="pipeline-card"
                    draggable
                    onDragStart={() => setDraggedDealId(deal.id)}
                  >
                    <strong>{deal.name}</strong>
                    <span className="scoring-muted">{deal.lead?.companyName || deal.description || 'No company'}</span>
                    <span>Value: {deal.value}</span>
                    <span className="scoring-muted">Close: {deal.expectedCloseDate ? new Date(deal.expectedCloseDate).toLocaleDateString() : 'TBD'}</span>
                    <span className="scoring-muted">Owner: {deal.assignedUser ? `${deal.assignedUser.firstName} ${deal.assignedUser.lastName}` : 'Unassigned'}</span>
                  </article>
                ))}
              </div>
            </section>
          )
        })}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create deal" size="md">
        <div className="scoring-dialog">
          <Input label="Deal name" value={newDeal.name} onChange={(event) => setNewDeal({ ...newDeal, name: event.target.value })} />
          <Input label="Value" value={newDeal.value} onChange={(event) => setNewDeal({ ...newDeal, value: event.target.value })} />
          <Select label="Stage" value={newDeal.stageId} onChange={(event) => setNewDeal({ ...newDeal, stageId: event.target.value })} options={(pipeline?.stages || []).map((stage) => ({ value: stage.id, label: stage.name }))} />
          <div className="scoring-dialog__actions">
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={createDeal} disabled={!newDeal.name}>Create</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default PipelinePage
