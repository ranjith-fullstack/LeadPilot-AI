import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { useOrganization } from '../../context/OrganizationContext'
import { workflowsService } from './services/workflowsService'

const TRIGGER_TYPES = [
  { value: 'lead_created', label: 'New lead created' },
  { value: 'lead_score_changed', label: 'Lead score changed' },
  { value: 'email_received', label: 'Email received' },
  { value: 'email_classified', label: 'Email classified' },
  { value: 'positive_reply_detected', label: 'Positive reply detected' },
  { value: 'campaign_completed', label: 'Campaign completed' },
  { value: 'deal_stage_changed', label: 'Deal stage changed' },
  { value: 'task_completed', label: 'Task completed' },
  { value: 'scheduled', label: 'Scheduled trigger' },
  { value: 'incoming_webhook', label: 'Incoming webhook' },
  { value: 'manual', label: 'Manual' },
]

const NODE_GROUPS = [
  { label: 'Flow', types: ['trigger', 'condition', 'filter', 'delay', 'end'] },
  { label: 'AI', types: ['ai_classification', 'ai_generation'] },
  {
    label: 'Lead actions',
    types: ['create_lead', 'update_lead', 'update_lead_score', 'create_task', 'assign_user', 'add_tag'],
  },
  { label: 'Sales', types: ['send_email', 'create_deal', 'move_deal_stage', 'notification', 'webhook'] },
]

const OPERATORS = [
  { value: 'equals', label: 'equals' },
  { value: 'not_equals', label: 'does not equal' },
  { value: 'greater_than', label: 'greater than' },
  { value: 'less_than', label: 'less than' },
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: 'does not contain' },
  { value: 'is_empty', label: 'is empty' },
  { value: 'is_not_empty', label: 'is not empty' },
]

function humanize(value) {
  return String(value || '').replace(/_/g, ' ')
}

function defaultConfig(type) {
  if (type === 'trigger') return { triggerType: 'manual' }
  if (type === 'condition' || type === 'filter') return { mode: 'AND', conditions: [{ field: 'leadScore', operator: 'greater_than', value: 50 }] }
  if (type === 'delay') return { seconds: 1 }
  if (type === 'webhook') return { url: '', method: 'POST' }
  if (type === 'send_email') return { to: '', subject: '', body: '', requiresApproval: true }
  return {}
}

function WorkflowNodeCard({ data, selected }) {
  const isBranch = data.nodeType === 'condition' || data.nodeType === 'filter'
  return (
    <div className={`workflow-node${selected ? ' is-selected' : ''}${isBranch ? ' is-branch' : ''}`}>
      <Handle type="target" position={Position.Left} />
      <span className="workflow-node__type">{humanize(data.nodeType)}</span>
      <strong className="workflow-node__label">{data.label || humanize(data.nodeType)}</strong>
      {isBranch ? (
        <>
          <Handle id="true" type="source" position={Position.Right} style={{ top: '35%' }} />
          <Handle id="false" type="source" position={Position.Right} style={{ top: '72%' }} />
          <span className="workflow-node__branch workflow-node__branch--true">yes</span>
          <span className="workflow-node__branch workflow-node__branch--false">no</span>
        </>
      ) : (
        <Handle type="source" position={Position.Right} />
      )}
    </div>
  )
}

const nodeTypes = { workflow: WorkflowNodeCard }

function configFromNode(node) {
  return node?.data?.config || {}
}

function toReactFlow(workflow) {
  const nodes = (workflow?.nodes || []).map((node) => ({
    id: node.id,
    type: 'workflow',
    position: { x: node.positionX || 0, y: node.positionY || 0 },
    data: { label: node.label || humanize(node.type), nodeType: node.type, config: node.config || {} },
  }))
  const edges = (workflow?.connections || []).map((connection) => ({
    id: `edge-${connection.id}`,
    source: connection.fromNodeId,
    target: connection.toNodeId,
    label: connection.condition?.branch ? String(connection.condition.branch) : undefined,
    data: { condition: connection.condition || null },
    markerEnd: { type: MarkerType.ArrowClosed },
  }))
  return { nodes, edges }
}

function Counter({ label, value, tone = 'neutral' }) {
  return (
    <div className={`workflow-stat workflow-stat--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

export function WorkflowsPage() {
  const { activeOrgId } = useOrganization()
  const [workflows, setWorkflows] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [workflow, setWorkflow] = useState(null)
  const [nodes, setNodes, onNodesChange] = useNodesState([])
  const [edges, setEdges, onEdgesChange] = useEdgesState([])
  const [selectedNodeId, setSelectedNodeId] = useState('')
  const [selectedEdgeId, setSelectedEdgeId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [name, setName] = useState('')
  const [validation, setValidation] = useState(null)
  const [executions, setExecutions] = useState([])
  const [executionDetail, setExecutionDetail] = useState(null)
  const [publishOpen, setPublishOpen] = useState(false)
  const [testOpen, setTestOpen] = useState(false)
  const [testPayload, setTestPayload] = useState('{\n  "leadScore": 75,\n  "leadCategory": "HOT"\n}')

  const selectedNode = useMemo(() => nodes.find((node) => node.id === selectedNodeId) || null, [nodes, selectedNodeId])
  const selectedEdge = useMemo(() => edges.find((edge) => edge.id === selectedEdgeId) || null, [edges, selectedEdgeId])

  const loadWorkflows = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const response = await workflowsService.list(activeOrgId)
      const items = response?.data?.items ?? []
      setWorkflows(items)
      setSelectedId((current) => current || items[0]?.id || '')
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load workflows.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId])

  useEffect(() => {
    loadWorkflows()
  }, [loadWorkflows])

  const loadWorkflow = useCallback(
    async (id) => {
      if (!id || !activeOrgId) return
      setBusy('loading')
      setError('')
      try {
        const response = await workflowsService.get(id, activeOrgId)
        const item = response?.data?.workflow ?? null
        setWorkflow(item)
        setName(item?.name || '')
        const mapped = toReactFlow(item)
        setNodes(mapped.nodes)
        setEdges(mapped.edges)
        setSelectedNodeId('')
        setSelectedEdgeId('')
        setValidation(null)
        setExecutionDetail(null)
        const executionResponse = await workflowsService.executions(id, activeOrgId)
        setExecutions(executionResponse?.data?.items ?? [])
      } catch (loadError) {
        setError(loadError?.message || 'Unable to load workflow.')
      } finally {
        setBusy('')
      }
    },
    [activeOrgId, setEdges, setNodes],
  )

  useEffect(() => {
    loadWorkflow(selectedId)
  }, [selectedId, loadWorkflow])

  const onConnect = useCallback(
    (params) => {
      const sourceNode = nodes.find((node) => node.id === params.source)
      const branch = params.sourceHandle === 'false' ? 'false' : params.sourceHandle === 'true' ? 'true' : null
      const condition = branch ? { branch } : null
      setEdges((current) =>
        addEdge(
          {
            ...params,
            id: `edge-${Date.now()}`,
            label: branch || undefined,
            data: { condition },
            markerEnd: { type: MarkerType.ArrowClosed },
          },
          current,
        ),
      )
    },
    [nodes, setEdges],
  )

  function addNode(type) {
    const id = `node-${Date.now()}`
    const node = {
      id,
      type: 'workflow',
      position: { x: 80 + (nodes.length % 3) * 220, y: 80 + Math.floor(nodes.length / 3) * 140 },
      data: { label: humanize(type), nodeType: type, config: defaultConfig(type) },
    }
    setNodes((current) => [...current, node])
    setSelectedNodeId(id)
    setSelectedEdgeId('')
  }

  function updateNodeData(patch) {
    if (!selectedNode) return
    setNodes((current) =>
      current.map((node) => (node.id === selectedNode.id ? { ...node, data: { ...node.data, ...patch } } : node)),
    )
  }

  function updateConfig(patch) {
    if (!selectedNode) return
    updateNodeData({ config: { ...configFromNode(selectedNode), ...patch } })
  }

  function updateCondition(index, patch) {
    if (!selectedNode) return
    const config = configFromNode(selectedNode)
    const conditions = [...(config.conditions || [])]
    conditions[index] = { ...conditions[index], ...patch }
    updateConfig({ conditions })
  }

  function addCondition() {
    if (!selectedNode) return
    const config = configFromNode(selectedNode)
    updateConfig({ conditions: [...(config.conditions || []), { field: '', operator: 'equals', value: '' }] })
  }

  function removeCondition(index) {
    if (!selectedNode) return
    const config = configFromNode(selectedNode)
    updateConfig({ conditions: (config.conditions || []).filter((_, i) => i !== index) })
  }

  function updateEdgeBranch(branch) {
    if (!selectedEdge) return
    setEdges((current) =>
      current.map((edge) =>
        edge.id === selectedEdge.id
          ? { ...edge, label: branch || undefined, data: { ...edge.data, condition: branch ? { branch } : null } }
          : edge,
      ),
    )
    setSelectedEdgeId(selectedEdge.id)
  }

  function deleteSelectedNode() {
    if (!selectedNode) return
    setNodes((current) => current.filter((node) => node.id !== selectedNode.id))
    setEdges((current) => current.filter((edge) => edge.source !== selectedNode.id && edge.target !== selectedNode.id))
    setSelectedNodeId('')
  }

  function deleteSelectedEdge() {
    if (!selectedEdge) return
    setEdges((current) => current.filter((edge) => edge.id !== selectedEdge.id))
    setSelectedEdgeId('')
  }

  function serialize() {
    return {
      nodes: nodes.map((node) => ({
        id: node.id,
        type: node.data.nodeType,
        label: node.data.label,
        position: node.position,
        config: node.data.config || {},
      })),
      connections: edges.map((edge) => ({
        source: edge.source,
        target: edge.target,
        condition: edge.data?.condition || null,
      })),
    }
  }

  async function saveWorkflow(extra = {}) {
    if (!selectedId || !activeOrgId) return null
    setSaving(true)
    setError('')
    try {
      const payload = { ...serialize(), ...extra }
      if (name.trim()) payload.name = name.trim()
      const response = await workflowsService.update(selectedId, activeOrgId, payload)
      const item = response?.data?.workflow
      if (item) {
        setWorkflow(item)
        setName(item.name)
        const mapped = toReactFlow(item)
        setNodes(mapped.nodes)
        setEdges(mapped.edges)
        setSelectedNodeId('')
        setSelectedEdgeId('')
      }
      setNotice('Draft saved.')
      await loadWorkflows()
      return item
    } catch (saveError) {
      setError(saveError?.message || 'Unable to save workflow.')
      return null
    } finally {
      setSaving(false)
    }
  }

  async function runValidation() {
    if (!selectedId || !activeOrgId) return null
    setBusy('validate')
    setError('')
    try {
      const saved = await saveWorkflow()
      if (!saved) return null
      const response = await workflowsService.validate(selectedId, activeOrgId)
      const result = response?.data ?? null
      setValidation(result)
      setNotice(result?.valid ? 'Workflow is valid.' : 'Workflow needs attention.')
      return result
    } catch (validationError) {
      setError(validationError?.message || 'Unable to validate workflow.')
      return null
    } finally {
      setBusy('')
    }
  }

  async function handlePublish() {
    setBusy('publish')
    setError('')
    try {
      const result = await runValidation()
      if (!result?.valid) {
        setPublishOpen(false)
        return
      }
      await workflowsService.publish(selectedId, activeOrgId)
      setPublishOpen(false)
      setNotice('Workflow published. It is now live.')
      await loadWorkflow(selectedId)
      await loadWorkflows()
    } catch (publishError) {
      setError(publishError?.message || 'Unable to publish workflow.')
    } finally {
      setBusy('')
    }
  }

  async function changeStatus(action) {
    if (!selectedId || !activeOrgId) return
    setBusy(action)
    setError('')
    try {
      await workflowsService[action](selectedId, activeOrgId)
      setNotice(action === 'pause' ? 'Workflow paused.' : 'Workflow resumed.')
      await loadWorkflow(selectedId)
      await loadWorkflows()
    } catch (statusError) {
      setError(statusError?.message || `Unable to ${action} workflow.`)
    } finally {
      setBusy('')
    }
  }

  async function duplicateWorkflow() {
    if (!selectedId || !activeOrgId) return
    setBusy('duplicate')
    setError('')
    try {
      const response = await workflowsService.duplicate(selectedId, activeOrgId)
      const copy = response?.data?.workflow
      await loadWorkflows()
      if (copy?.id) setSelectedId(copy.id)
      setNotice('Workflow duplicated as a draft.')
    } catch (duplicateError) {
      setError(duplicateError?.message || 'Unable to duplicate workflow.')
    } finally {
      setBusy('')
    }
  }

  async function deleteWorkflow() {
    if (!selectedId || !activeOrgId) return
    if (!window.confirm('Delete this workflow and all of its execution history?')) return
    setBusy('delete')
    setError('')
    try {
      await workflowsService.remove(selectedId, activeOrgId)
      setSelectedId('')
      setWorkflow(null)
      setNodes([])
      setEdges([])
      setExecutions([])
      setNotice('Workflow deleted.')
      await loadWorkflows()
    } catch (deleteError) {
      setError(deleteError?.message || 'Unable to delete workflow.')
    } finally {
      setBusy('')
    }
  }

  async function createWorkflow() {
    if (!activeOrgId) return
    const trimmed = name.trim() || 'Untitled workflow'
    setBusy('create')
    setError('')
    try {
      const response = await workflowsService.create(activeOrgId, { name: trimmed, description: 'Visual automation' })
      const created = response?.data?.workflow
      await loadWorkflows()
      if (created?.id) setSelectedId(created.id)
      setName(created?.name || trimmed)
      setNotice('Workflow created.')
    } catch (createError) {
      setError(createError?.message || 'Unable to create workflow.')
    } finally {
      setBusy('')
    }
  }

  async function runTest() {
    if (!selectedId || !activeOrgId) return
    setBusy('test')
    setError('')
    try {
      let payload = {}
      try {
        payload = testPayload ? JSON.parse(testPayload) : {}
      } catch {
        throw new Error('Test payload must be valid JSON.')
      }
      const saved = await saveWorkflow()
      if (!saved) return
      const response = await workflowsService.test(selectedId, activeOrgId, payload)
      const execution = response?.data?.execution
      setTestOpen(false)
      setExecutionDetail(execution || null)
      setNotice('Test execution finished.')
      const executionResponse = await workflowsService.executions(selectedId, activeOrgId)
      setExecutions(executionResponse?.data?.items ?? [])
      if (execution?.id) {
        const detail = await workflowsService.getExecution(execution.id, activeOrgId)
        setExecutionDetail(detail?.data?.execution ?? execution)
      }
    } catch (testError) {
      setError(testError?.message || 'Unable to test workflow.')
    } finally {
      setBusy('')
    }
  }

  async function openExecution(executionId) {
    if (!activeOrgId) return
    setBusy('execution')
    try {
      const response = await workflowsService.getExecution(executionId, activeOrgId)
      setExecutionDetail(response?.data?.execution ?? null)
    } catch (executionError) {
      setError(executionError?.message || 'Unable to load execution.')
    } finally {
      setBusy('')
    }
  }

  async function cancelExecution(executionId) {
    if (!activeOrgId) return
    try {
      await workflowsService.cancelExecution(executionId, activeOrgId)
      setNotice('Execution cancelled.')
      await openExecution(executionId)
      const executionResponse = await workflowsService.executions(selectedId, activeOrgId)
      setExecutions(executionResponse?.data?.items ?? [])
    } catch (cancelError) {
      setError(cancelError?.message || 'Unable to cancel execution.')
    }
  }

  if (!activeOrgId) {
    return (
      <div className="page">
        <PageHeader title="Workflow automation" description="Select an organization to build automations." />
        <EmptyState title="No organization selected" description="Choose or create an organization to view workflows." />
      </div>
    )
  }

  if (loading) return <LoadingSkeleton height={420} />

  const statusTone = workflow?.status === 'PUBLISHED' ? 'success' : workflow?.status === 'PAUSED' ? 'warning' : 'neutral'

  return (
    <div className="page workflow-page">
      <PageHeader
        eyebrow="Automation"
        title="Visual workflow builder"
        description="Drag nodes onto the canvas, connect them, and validate before publishing. Published workflows execute on the server, never in your browser."
        actions={
          <div className="workflow-header-actions">
            <Button variant="secondary" size="sm" onClick={createWorkflow} loading={busy === 'create'}>
              New workflow
            </Button>
            <Button size="sm" onClick={() => setPublishOpen(true)} disabled={!selectedId}>
              Publish
            </Button>
          </div>
        }
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <div className="workflow-layout">
        <aside className="workflow-list card" aria-label="Workflows">
          <div className="workflow-list__header">
            <h2>Workflows</h2>
            <span className="workflow-list__count">{workflows.length}</span>
          </div>
          <div className="workflow-list__items">
            {workflows.length === 0 ? (
              <p className="workflow-empty">No workflows yet. Create one to get started.</p>
            ) : (
              workflows.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`workflow-list__item${item.id === selectedId ? ' is-active' : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <span className="workflow-list__name">{item.name}</span>
                  <Badge tone={item.status === 'PUBLISHED' ? 'success' : item.status === 'PAUSED' ? 'warning' : 'neutral'}>
                    {item.status}
                  </Badge>
                </button>
              ))
            )}
          </div>
        </aside>

        <section className="workflow-editor">
          {!workflow ? (
            <div className="card workflow-editor__blank">
              <EmptyState title="Select a workflow" description="Pick a workflow from the list or create a new one." />
            </div>
          ) : (
            <>
              <div className="workflow-toolbar card">
                <div className="workflow-toolbar__identity">
                  <Input
                    label="Workflow name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    wrapperClassName="workflow-toolbar__name"
                  />
                  <div className="workflow-toolbar__meta">
                    <Badge tone={statusTone}>{workflow.status}</Badge>
                    <span>v{workflow.currentVersion}</span>
                    <span>{nodes.length} nodes</span>
                    <span>{edges.length} connections</span>
                  </div>
                </div>
                <div className="workflow-toolbar__actions">
                  <Button variant="secondary" size="sm" onClick={() => saveWorkflow()} loading={saving}>Save draft</Button>
                  <Button variant="secondary" size="sm" onClick={runValidation} loading={busy === 'validate'}>Validate</Button>
                  <Button variant="secondary" size="sm" onClick={() => setTestOpen(true)} disabled={!selectedId}>Test run</Button>
                  {workflow.status === 'PUBLISHED' ? (
                    <Button variant="secondary" size="sm" onClick={() => changeStatus('pause')} loading={busy === 'pause'}>Pause</Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => changeStatus('resume')}
                      loading={busy === 'resume'}
                      disabled={workflow.status !== 'PAUSED'}
                    >
                      Resume
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={duplicateWorkflow} loading={busy === 'duplicate'}>Duplicate</Button>
                  <Button variant="ghost" size="sm" onClick={deleteWorkflow} loading={busy === 'delete'}>Delete</Button>
                </div>
              </div>

              <div className="workflow-builder">
                <aside className="workflow-builder__palette" aria-label="Node palette">
                  <h3>Add nodes</h3>
                  {NODE_GROUPS.map((group) => (
                    <div key={group.label} className="workflow-palette__group">
                      <span className="workflow-palette__label">{group.label}</span>
                      {group.types.map((type) => (
                        <button key={type} type="button" className="workflow-palette__item" onClick={() => addNode(type)}>
                          {humanize(type)}
                        </button>
                      ))}
                    </div>
                  ))}
                </aside>

                <div className="workflow-builder__canvas">
                  <ReactFlow
                    nodes={nodes}
                    edges={edges}
                    nodeTypes={nodeTypes}
                    onNodesChange={onNodesChange}
                    onEdgesChange={onEdgesChange}
                    onConnect={onConnect}
                    onNodeClick={(_, node) => {
                      setSelectedNodeId(node.id)
                      setSelectedEdgeId('')
                    }}
                    onEdgeClick={(_, edge) => {
                      setSelectedEdgeId(edge.id)
                      setSelectedNodeId('')
                    }}
                    onPaneClick={() => {
                      setSelectedNodeId('')
                      setSelectedEdgeId('')
                    }}
                    fitView
                  >
                    <Background gap={18} size={1} />
                    <Controls />
                    <MiniMap pannable zoomable />
                  </ReactFlow>
                </div>

                <aside className="workflow-config" aria-label="Configuration">
                  <div className="workflow-config__header">
                    <h3>{selectedNode ? 'Node settings' : selectedEdge ? 'Connection' : 'Details'}</h3>
                    {selectedNode ? (
                      <Button variant="ghost" size="sm" onClick={deleteSelectedNode}>Remove</Button>
                    ) : selectedEdge ? (
                      <Button variant="ghost" size="sm" onClick={deleteSelectedEdge}>Remove</Button>
                    ) : null}
                  </div>

                  {selectedNode ? (
                    <NodeConfig
                      node={selectedNode}
                      onLabel={(label) => updateNodeData({ label })}
                      onConfig={updateConfig}
                      onCondition={updateCondition}
                      onAddCondition={addCondition}
                      onRemoveCondition={removeCondition}
                    />
                  ) : selectedEdge ? (
                    <div className="workflow-config__body">
                      <p className="workflow-config__hint">Use branches to route a condition or filter down the true or false path.</p>
                      <Select
                        label="Branch"
                        value={selectedEdge.data?.condition?.branch || ''}
                        onChange={(event) => updateEdgeBranch(event.target.value)}
                        options={[
                          { value: '', label: 'Always' },
                          { value: 'true', label: 'True branch' },
                          { value: 'false', label: 'False branch' },
                        ]}
                      />
                    </div>
                  ) : (
                    <div className="workflow-config__body">
                      <p className="workflow-config__hint">Select a node to edit its configuration, or drag from a handle to connect nodes.</p>
                      <dl className="workflow-summary">
                        <div><dt>Status</dt><dd>{workflow.status}</dd></div>
                        <div><dt>Version</dt><dd>{workflow.currentVersion}</dd></div>
                        <div><dt>Execution limit</dt><dd>{workflow.executionLimit}</dd></div>
                        <div><dt>Max depth</dt><dd>{workflow.maxDepth}</dd></div>
                      </dl>
                    </div>
                  )}
                </aside>
              </div>

              <div className="workflow-panels">
                <section className="card workflow-panel" aria-label="Validation">
                  <div className="workflow-panel__header">
                    <h3>Validation</h3>
                    <Button variant="ghost" size="sm" onClick={runValidation} loading={busy === 'validate'}>Run</Button>
                  </div>
                  {!validation ? (
                    <p className="workflow-empty">Run validation to check required nodes, connections, cycles and node settings.</p>
                  ) : validation.valid ? (
                    <p className="scoring-notice">Workflow is valid and ready to publish.</p>
                  ) : (
                    <ul className="workflow-errors">
                      {validation.errors.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="card workflow-panel" aria-label="Execution history">
                  <div className="workflow-panel__header">
                    <h3>Execution history</h3>
                    <span className="workflow-list__count">{executions.length}</span>
                  </div>
                  {executions.length === 0 ? (
                    <p className="workflow-empty">No executions yet. Publish the workflow, then run a test.</p>
                  ) : (
                    <ul className="workflow-executions">
                      {executions.map((execution) => (
                        <li key={execution.id}>
                          <button type="button" className="workflow-execution" onClick={() => openExecution(execution.id)}>
                            <span>
                              <strong>{execution.triggerType}</strong>
                              <small>{new Date(execution.createdAt).toLocaleString()}</small>
                            </span>
                            <Badge tone={execution.status === 'COMPLETED' ? 'success' : execution.status === 'FAILED' ? 'danger' : execution.status === 'CANCELLED' ? 'warning' : 'info'}>
                              {execution.status}
                            </Badge>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>

              {executionDetail ? (
                <ExecutionDetail
                  execution={executionDetail}
                  onClose={() => setExecutionDetail(null)}
                  onCancel={() => cancelExecution(executionDetail.id)}
                  busy={busy === 'execution'}
                />
              ) : null}
            </>
          )}
        </section>
      </div>

      <Modal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title="Publish this workflow?"
        description="Publishing activates the workflow for its trigger. Existing drafts are versioned automatically and the workflow will run on the server."
        footer={
          <div className="workflow-modal-actions">
            <Button variant="secondary" onClick={() => setPublishOpen(false)}>Cancel</Button>
            <Button onClick={handlePublish} loading={busy === 'publish'}>Publish workflow</Button>
          </div>
        }
      >
        <div className="workflow-publish-summary">
          <Counter label="Nodes" value={nodes.length} />
          <Counter label="Connections" value={edges.length} />
          <Counter label="Current status" value={workflow?.status || 'DRAFT'} tone={statusTone} />
        </div>
        <p className="workflow-config__hint">
          Email nodes require human approval by default, and recipients who unsubscribed or are suppressed are skipped.
        </p>
      </Modal>

      <Modal
        open={testOpen}
        onClose={() => setTestOpen(false)}
        title="Run a test execution"
        description="Test runs execute the saved workflow with the payload below. Test runs do not require the workflow to be published."
        footer={
          <div className="workflow-modal-actions">
            <Button variant="secondary" onClick={() => setTestOpen(false)}>Cancel</Button>
            <Button onClick={runTest} loading={busy === 'test'}>Run test</Button>
          </div>
        }
      >
        <label className="field__label" htmlFor="workflow-test-payload">Trigger payload (JSON)</label>
        <textarea
          id="workflow-test-payload"
          className="textarea workflow-test-payload"
          rows={8}
          value={testPayload}
          onChange={(event) => setTestPayload(event.target.value)}
        />
      </Modal>
    </div>
  )
}

function NodeConfig({ node, onLabel, onConfig, onCondition, onAddCondition, onRemoveCondition }) {
  const config = node.data.config || {}
  const type = node.data.nodeType
  const isCondition = type === 'condition' || type === 'filter'
  const [rawConfig, setRawConfig] = useState(() => JSON.stringify(config, null, 2))
  const usesJsonEditor = !isCondition && !['trigger', 'delay', 'webhook', 'send_email'].includes(type)

  useEffect(() => {
    setRawConfig(JSON.stringify(node.data.config || {}, null, 2))
    // Reset the editor only when a different node is selected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id])

  function handleRawConfig(value) {
    setRawConfig(value)
    try {
      onConfig(JSON.parse(value))
    } catch {
      // Keep the draft text visible while the user is still typing.
    }
  }

  return (
    <div className="workflow-config__body">
      <Input label="Label" value={node.data.label} onChange={(event) => onLabel(event.target.value)} />

      {type === 'trigger' ? (
        <Select
          label="Trigger"
          value={config.triggerType || 'manual'}
          onChange={(event) => onConfig({ triggerType: event.target.value })}
          options={TRIGGER_TYPES}
        />
      ) : null}

      {isCondition ? (
        <div className="workflow-conditions">
          <Select
            label="Match"
            value={config.mode || 'AND'}
            onChange={(event) => onConfig({ mode: event.target.value })}
            options={[
              { value: 'AND', label: 'All conditions (AND)' },
              { value: 'OR', label: 'Any condition (OR)' },
            ]}
          />
          {(config.conditions || []).map((condition, index) => (
            <div key={index} className="workflow-condition">
              <Input
                label="Field"
                value={condition.field || ''}
                placeholder="leadScore"
                onChange={(event) => onCondition(index, { field: event.target.value })}
              />
              <Select
                label="Operator"
                value={condition.operator || 'equals'}
                onChange={(event) => onCondition(index, { operator: event.target.value })}
                options={OPERATORS}
              />
              <Input
                label="Value"
                value={condition.value ?? ''}
                onChange={(event) => onCondition(index, { value: event.target.value })}
              />
              <Button variant="ghost" size="sm" onClick={() => onRemoveCondition(index)}>Remove</Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={onAddCondition}>Add condition</Button>
        </div>
      ) : null}

      {type === 'delay' ? (
        <Input
          label="Delay (seconds, max 5)"
          type="number"
          min="0"
          max="5"
          value={config.seconds ?? 1}
          onChange={(event) => onConfig({ seconds: Number(event.target.value) })}
        />
      ) : null}

      {type === 'webhook' ? (
        <>
          <Input label="Webhook URL" value={config.url || ''} placeholder="https://example.com/hook" onChange={(event) => onConfig({ url: event.target.value })} />
          <Select
            label="Method"
            value={config.method || 'POST'}
            onChange={(event) => onConfig({ method: event.target.value })}
            options={[{ value: 'POST', label: 'POST' }, { value: 'PUT', label: 'PUT' }, { value: 'PATCH', label: 'PATCH' }]}
          />
          <p className="workflow-config__hint">Private and local addresses are blocked to prevent SSRF.</p>
        </>
      ) : null}

      {type === 'send_email' ? (
        <>
          <Input label="Recipient" value={config.to || ''} placeholder="Use context email if blank" onChange={(event) => onConfig({ to: event.target.value })} />
          <Input label="Subject" value={config.subject || ''} onChange={(event) => onConfig({ subject: event.target.value })} />
          <label className="field__label" htmlFor={`email-body-${node.id}`}>Body</label>
          <textarea
            id={`email-body-${node.id}`}
            className="textarea"
            rows={4}
            value={config.body || ''}
            onChange={(event) => onConfig({ body: event.target.value })}
          />
          <label className="workflow-checkbox">
            <input
              type="checkbox"
              checked={config.requiresApproval !== false}
              onChange={(event) => onConfig({ requiresApproval: event.target.checked })}
            />
            Require human approval before sending
          </label>
        </>
      ) : null}

      {usesJsonEditor ? (
        <>
          <label className="field__label" htmlFor={`node-config-${node.id}`}>Configuration (JSON)</label>
          <textarea
            id={`node-config-${node.id}`}
            className="textarea"
            rows={6}
            value={rawConfig}
            onChange={(event) => handleRawConfig(event.target.value)}
          />
        </>
      ) : null}
    </div>
  )
}

function ExecutionDetail({ execution, onClose, onCancel, busy }) {
  return (
    <div className="workflow-execution-detail card">
      <div className="workflow-panel__header">
        <div>
          <h3>Execution {execution.id.slice(0, 8)}</h3>
          <p className="workflow-config__hint">
            {execution.triggerType} · {new Date(execution.createdAt).toLocaleString()}
          </p>
        </div>
        <div className="workflow-execution-detail__actions">
          {['PENDING', 'RUNNING'].includes(execution.status) ? (
            <Button variant="secondary" size="sm" onClick={onCancel} loading={busy}>Cancel</Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>
      <div className="workflow-publish-summary">
        <Counter label="Status" value={execution.status} tone={execution.status === 'COMPLETED' ? 'success' : execution.status === 'FAILED' ? 'danger' : 'neutral'} />
        <Counter label="Steps" value={execution.steps?.length || 0} />
        <Counter label="Depth" value={execution.depth || 0} />
      </div>
      {execution.error ? <p className="auth-form__error">{execution.error}</p> : null}
      <ol className="workflow-steps">
        {(execution.steps || []).map((step) => (
          <li key={step.id} className={`workflow-step workflow-step--${String(step.status).toLowerCase()}`}>
            <div className="workflow-step__main">
              <strong>{step.node?.label || step.node?.type || 'Node'}</strong>
              <Badge tone={step.status === 'COMPLETED' ? 'success' : step.status === 'FAILED' ? 'danger' : 'info'}>{step.status}</Badge>
            </div>
            {step.error ? <p className="workflow-step__error">{step.error}</p> : null}
            {step.output ? <pre className="workflow-step__output">{JSON.stringify(step.output, null, 2)}</pre> : null}
          </li>
        ))}
      </ol>
    </div>
  )
}

export default WorkflowsPage
