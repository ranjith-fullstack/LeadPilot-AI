import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Bot,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  FileText,
  History,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  Trash2,
  User,
  Workflow,
  X,
} from 'lucide-react'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { ConfirmDialog } from '../../components/common/ConfirmDialog'
import { EmptyState } from '../../components/common/EmptyState'
import { IconButton } from '../../components/common/IconButton'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { aiAssistantService } from './services/aiAssistantService'

const SUGGESTED_PROMPTS = [
  'Which leads should I contact today?',
  'Show my highest-scoring leads.',
  'Which deals are at risk?',
  'Which follow-ups are overdue?',
  'Summarize the latest email conversation.',
  'Suggest a reply.',
  'Prepare a proposal outline.',
  'What should I do next?',
]

const SOURCE_ICONS = {
  lead: User,
  deal: Briefcase,
  task: CheckCircle2,
  conversation: Mail,
  campaign: Target,
  workflow_execution: Workflow,
  company: Building2,
}

const ACTION_STATUS_TONE = {
  PENDING: 'warning',
  APPROVED: 'info',
  EXECUTED: 'success',
  REJECTED: 'neutral',
  FAILED: 'danger',
}

function newId() {
  return `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatTime(value) {
  if (!value) return ''
  try {
    return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function renderInline(text) {
  return String(text)
    .split(/(\*\*[^*]+\*\*)/g)
    .filter(Boolean)
    .map((part, index) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        <span key={index}>{part}</span>
      ),
    )
}

function RichText({ text }) {
  const lines = String(text || '').split('\n')
  return (
    <div className="assistant-richtext">
      {lines.map((line, index) => {
        if (!line.trim()) return <span key={index} className="assistant-richtext__gap" />
        const bullet = /^\s*[-*]\s+/.test(line)
        const numbered = /^\s*\d+[.)]\s+/.test(line)
        if (bullet) {
          return (
            <p key={index} className="assistant-richtext__line assistant-richtext__line--bullet">
              <span className="assistant-richtext__marker" aria-hidden="true">•</span>
              {renderInline(line.replace(/^\s*[-*]\s+/, ''))}
            </p>
          )
        }
        if (numbered) {
          const marker = line.match(/^\s*(\d+)[.)]\s+/)?.[1]
          return (
            <p key={index} className="assistant-richtext__line assistant-richtext__line--bullet">
              <span className="assistant-richtext__marker" aria-hidden="true">{marker}.</span>
              {renderInline(line.replace(/^\s*\d+[.)]\s+/, ''))}
            </p>
          )
        }
        return (
          <p key={index} className="assistant-richtext__line">
            {renderInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function ConfidenceBadge({ value }) {
  const number = Number(value)
  if (!Number.isFinite(number)) return null
  return <Badge tone={number >= 0.7 ? 'success' : number >= 0.45 ? 'warning' : 'neutral'}>{Math.round(number * 100)}% confidence</Badge>
}

function ActionCard({ action, onApprove, onReject, busy }) {
  const pending = action.status === 'PENDING'
  return (
    <article className={`assistant-action ${pending ? 'is-pending' : ''}`}>
      <div className="assistant-action__head">
        <Badge tone={ACTION_STATUS_TONE[action.status] || 'neutral'}>{action.status}</Badge>
        <span className="assistant-action__type">{String(action.actionType || '').replaceAll('_', ' ')}</span>
      </div>
      <p className="assistant-action__summary">{action.summary}</p>
      {action.targetType || action.targetId ? (
        <p className="assistant-action__target">
          Affected record: {action.targetType || 'record'}
          {action.targetId ? <code>{action.targetId.slice(0, 8)}…</code> : null}
        </p>
      ) : null}
      {action.execution?.error ? <p className="assistant-action__error">{action.execution.error}</p> : null}
      {pending ? (
        <div className="assistant-action__actions">
          <Button size="sm" variant="primary" onClick={() => onApprove(action)} disabled={busy}>
            Review & approve
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onReject(action)} disabled={busy}>
            Reject
          </Button>
        </div>
      ) : null}
    </article>
  )
}

export function AssistantPage() {
  const { activeOrgId } = useOrganization()

  const [conversations, setConversations] = useState([])
  const [activeConversationId, setActiveConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [sources, setSources] = useState([])
  const [recommendations, setRecommendations] = useState([])
  const [actions, setActions] = useState([])
  const [aiWarning, setAiWarning] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [conversationLoading, setConversationLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [input, setInput] = useState('')
  const [confirmAction, setConfirmAction] = useState(null)
  const [actionBusy, setActionBusy] = useState(false)
  const [actionFeedback, setActionFeedback] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const bottomRef = useRef(null)
  const streamIdRef = useRef(null)

  const loadConversations = useCallback(async () => {
    if (!activeOrgId) return []
    const response = await aiAssistantService.listConversations(activeOrgId)
    const items = response?.data?.items ?? []
    setConversations(items)
    return items
  }, [activeOrgId])

  const loadRecommendations = useCallback(async () => {
    if (!activeOrgId) return
    const response = await aiAssistantService.listRecommendations(activeOrgId)
    setRecommendations(response?.data?.items ?? [])
  }, [activeOrgId])

  const loadActions = useCallback(
    async (conversationId) => {
      if (!activeOrgId) return
      const response = await aiAssistantService.listActions(activeOrgId, conversationId || undefined)
      setActions(response?.data?.items ?? [])
    },
    [activeOrgId],
  )

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!activeOrgId) {
        setLoading(false)
        return
      }
      setLoading(true)
      setError('')
      try {
        await Promise.all([loadConversations(), loadRecommendations(), loadActions()])
      } catch (loadError) {
        if (!cancelled) setError(loadError?.message || 'Unable to load the AI assistant.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [activeOrgId, loadConversations, loadRecommendations, loadActions])

  useEffect(() => {
    bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  const startNewConversation = useCallback(() => {
    setActiveConversationId(null)
    setMessages([])
    setSources([])
    setActions([])
    setAiWarning('')
    setError('')
    setInput('')
    setActionFeedback('')
  }, [])

  const openConversation = useCallback(
    async (id) => {
      if (!activeOrgId || sending) return
      setConversationLoading(true)
      setError('')
      setAiWarning('')
      setActionFeedback('')
      try {
        const response = await aiAssistantService.getConversation(id, activeOrgId)
        const conversation = response?.data?.conversation
        setActiveConversationId(id)
        setMessages(conversation?.messages ?? [])
        setActions(response?.data?.actions ?? [])
        const lastAssistant = [...(conversation?.messages ?? [])].reverse().find((message) => message.role === 'ASSISTANT')
        setSources(lastAssistant?.metadata?.sources ?? [])
      } catch (loadError) {
        setError(loadError?.message || 'Unable to open that conversation.')
      } finally {
        setConversationLoading(false)
      }
    },
    [activeOrgId, sending],
  )

  const handleStreamEvent = useCallback(
    (event) => {
      if (event.event === 'meta') {
        if (event.data?.conversation?.id) setActiveConversationId(event.data.conversation.id)
        setSources(event.data?.sources ?? [])
        setAiWarning(event.data?.warning || '')
        if (!event.data?.aiAvailable && event.data?.warning) {
          // The fallback warning is enough; no separate error banner is needed.
        }
        return
      }
      if (event.event === 'chunk' && streamIdRef.current) {
        const text = event.data?.text || ''
        setMessages((current) =>
          current.map((message) =>
            message.id === streamIdRef.current
              ? { ...message, content: `${message.content}${text}` }
              : message,
          ),
        )
        return
      }
      if (event.event === 'done') {
        const assistant = event.data?.assistantMessage
        if (assistant && streamIdRef.current) {
          setMessages((current) =>
            current.map((message) => (message.id === streamIdRef.current ? assistant : message)),
          )
          streamIdRef.current = null
        }
        if (Array.isArray(event.data?.recommendations)) {
          setRecommendations((current) => {
            const merged = new Map(current.map((item) => [item.id, item]))
            event.data.recommendations.forEach((item) => merged.set(item.id, item))
            return Array.from(merged.values())
          })
        }
        if (Array.isArray(event.data?.actions)) {
          setActions((current) => {
            const merged = new Map(current.map((item) => [item.id, item]))
            event.data.actions.forEach((item) => merged.set(item.id, item))
            return Array.from(merged.values())
          })
        }
      }
    },
    [],
  )

  const sendMessage = useCallback(
    async (rawMessage) => {
      const message = String(rawMessage ?? input).trim()
      if (!activeOrgId || !message || sending) return
      setSending(true)
      setError('')
      setAiWarning('')
      setActionFeedback('')
      setInput('')

      const userMessage = {
        id: newId(),
        role: 'USER',
        content: message,
        createdAt: new Date().toISOString(),
      }
      const streamId = newId()
      streamIdRef.current = streamId
      setMessages((current) => [
        ...current,
        userMessage,
        { id: streamId, role: 'ASSISTANT', content: '', createdAt: new Date().toISOString(), metadata: {} },
      ])

      try {
        await aiAssistantService.chat(
          activeOrgId,
          { message, conversationId: activeConversationId || undefined },
          handleStreamEvent,
        )
        await loadConversations()
        await loadRecommendations()
      } catch (sendError) {
        streamIdRef.current = null
        setMessages((current) => current.filter((item) => item.id !== streamId && item.id !== userMessage.id))
        setInput(message)
        setError(sendError?.message || 'The assistant could not answer. Check that the local AI is running, or try again.')
      } finally {
        setSending(false)
      }
    },
    [activeOrgId, activeConversationId, handleStreamEvent, input, loadConversations, loadRecommendations, sending],
  )

  const handleComposerKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendMessage()
    }
  }

  const dismissRecommendation = async (recommendation) => {
    if (!activeOrgId) return
    try {
      await aiAssistantService.dismissRecommendation(recommendation.id, activeOrgId)
      setRecommendations((current) => current.filter((item) => item.id !== recommendation.id))
    } catch (dismissError) {
      setError(dismissError?.message || 'Unable to dismiss the recommendation.')
    }
  }

  const rejectAction = async (action) => {
    if (!activeOrgId) return
    setActionBusy(true)
    setActionFeedback('')
    try {
      const response = await aiAssistantService.rejectAction(action.id, activeOrgId)
      const updated = response?.data?.action
      setActions((current) => current.map((item) => (item.id === action.id ? { ...item, ...updated } : item)))
      setActionFeedback('Action rejected. Nothing was changed.')
    } catch (rejectError) {
      setError(rejectError?.message || 'Unable to reject that action.')
    } finally {
      setActionBusy(false)
    }
  }

  const confirmApprovedAction = async () => {
    if (!activeOrgId || !confirmAction) return
    setActionBusy(true)
    setActionFeedback('')
    try {
      const response = await aiAssistantService.approveAction(confirmAction.id, activeOrgId)
      const updated = response?.data?.action
      setActions((current) => current.map((item) => (item.id === confirmAction.id ? { ...item, ...updated } : item)))
      setActionFeedback(`Action completed: ${confirmAction.summary}`)
      setConfirmAction(null)
    } catch (approveError) {
      setError(approveError?.message || 'The action could not be completed.')
      setConfirmAction(null)
    } finally {
      setActionBusy(false)
    }
  }

  const deleteConversation = async () => {
    if (!activeOrgId || !deleteTarget) return
    setDeleting(true)
    try {
      await aiAssistantService.deleteConversation(deleteTarget.id, activeOrgId)
      setConversations((current) => current.filter((item) => item.id !== deleteTarget.id))
      if (activeConversationId === deleteTarget.id) startNewConversation()
      setDeleteTarget(null)
    } catch (deleteError) {
      setError(deleteError?.message || 'Unable to delete that conversation.')
    } finally {
      setDeleting(false)
    }
  }

  const clearContext = async () => {
    if (!activeOrgId || !activeConversationId) return
    try {
      await aiAssistantService.clearConversation(activeConversationId, activeOrgId)
      setAiWarning('Context cleared. Earlier messages stay visible but are no longer sent to the model.')
    } catch (clearError) {
      setError(clearError?.message || 'Unable to clear the conversation context.')
    }
  }

  const activeConversation = useMemo(
    () => conversations.find((item) => item.id === activeConversationId) || null,
    [activeConversationId, conversations],
  )

  const pendingActions = actions.filter((action) => action.status === 'PENDING')

  if (!activeOrgId) {
    return (
      <div className="page assistant-page">
        <PageHeader title="AI Assistant" description="Select an organization to use the sales assistant." />
        <EmptyState icon={Bot} title="No organization selected" description="Choose an organization from the switcher to continue." />
      </div>
    )
  }

  return (
    <div className="page assistant-page">
      <PageHeader
        eyebrow="Intelligence"
        title="AI Assistant"
        description="Ask about leads, accounts, conversations and deals. Answers use your workspace data and clearly separate facts from suggestions."
        meta={
          <div className="assistant-page__meta">
            <Badge tone="brand" dot>Local Ollama · no paid API</Badge>
            <span className="assistant-page__meta-text">The assistant can propose changes, but never sends email or deletes records.</span>
          </div>
        }
        actions={
          <Button leadingIcon={Plus} onClick={startNewConversation} disabled={sending}>
            New conversation
          </Button>
        }
      />

      {error ? (
        <div className="assistant-banner assistant-banner--danger" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
          <IconButton label="Dismiss error" onClick={() => setError('')}><X size={14} /></IconButton>
        </div>
      ) : null}
      {aiWarning ? (
        <div className="assistant-banner assistant-banner--warning" role="status">
          <AlertCircle size={16} />
          <span>{aiWarning}</span>
          <IconButton label="Dismiss notice" onClick={() => setAiWarning('')}><X size={14} /></IconButton>
        </div>
      ) : null}
      {actionFeedback ? (
        <div className="assistant-banner assistant-banner--success" role="status">
          <CheckCircle2 size={16} />
          <span>{actionFeedback}</span>
          <IconButton label="Dismiss notice" onClick={() => setActionFeedback('')}><X size={14} /></IconButton>
        </div>
      ) : null}

      <div className="assistant-layout">
        <aside className="assistant-panel assistant-history" aria-label="Conversation history">
          <div className="assistant-panel__head">
            <h2 className="assistant-panel__title"><History size={15} /> History</h2>
            <IconButton label="New conversation" onClick={startNewConversation}><Plus size={15} /></IconButton>
          </div>
          {loading ? (
            <LoadingSkeleton rows={4} />
          ) : conversations.length === 0 ? (
            <p className="assistant-muted">No saved conversations yet.</p>
          ) : (
            <ul className="assistant-conversation-list">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <div className={`assistant-conversation ${conversation.id === activeConversationId ? 'is-active' : ''}`}>
                    <button type="button" className="assistant-conversation__main" onClick={() => openConversation(conversation.id)}>
                      <span className="assistant-conversation__title">{conversation.title}</span>
                      <span className="assistant-conversation__meta">
                        {conversation.messageCount || 0} messages · {formatTime(conversation.updatedAt)}
                      </span>
                    </button>
                    <IconButton label={`Delete ${conversation.title}`} onClick={() => setDeleteTarget(conversation)}>
                      <Trash2 size={13} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="assistant-panel assistant-chat" aria-label="Assistant chat">
          <div className="assistant-chat__head">
            <div>
              <h2 className="assistant-panel__title">
                <Sparkles size={15} />
                {activeConversation?.title || 'New conversation'}
              </h2>
              <p className="assistant-muted">
                {messages.length ? `${messages.length} messages in this thread` : 'Grounded in your workspace data'}
              </p>
            </div>
            <div className="assistant-chat__head-actions">
              {activeConversationId ? (
                <Button size="sm" variant="ghost" onClick={clearContext} disabled={sending}>
                  Clear context
                </Button>
              ) : null}
            </div>
          </div>

          <div className="assistant-chat__messages" aria-live="polite">
            {conversationLoading ? (
              <LoadingSkeleton rows={5} />
            ) : messages.length === 0 ? (
              <div className="assistant-welcome">
                <span className="assistant-welcome__icon"><Bot size={22} /></span>
                <h3>What do you want to know?</h3>
                <p>
                  I can review leads, summarize accounts and conversations, spot risky deals and overdue tasks,
                  and propose safe CRM actions for your approval.
                </p>
                <div className="assistant-prompts">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button key={prompt} type="button" className="assistant-prompt" onClick={() => sendMessage(prompt)}>
                      <ChevronRight size={13} />
                      {prompt}
                    </button>
                  ))}
                </div>
                <p className="assistant-welcome__note">
                  Facts come from your CRM records. Suggestions are labelled. If the data cannot answer a question,
                  the assistant says so instead of inventing an answer.
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const isUser = message.role === 'USER'
                const metadata = message.metadata || {}
                return (
                  <article key={message.id} className={`assistant-message ${isUser ? 'is-user' : 'is-assistant'}`}>
                    <div className="assistant-message__avatar" aria-hidden="true">
                      {isUser ? <User size={15} /> : <Bot size={15} />}
                    </div>
                    <div className="assistant-message__body">
                      <div className="assistant-message__meta">
                        <span>{isUser ? 'You' : 'LeadPilot AI'}</span>
                        <span>{formatTime(message.createdAt)}</span>
                        {!isUser && metadata.aiAvailable === false ? <Badge tone="neutral">Fallback analysis</Badge> : null}
                      </div>
                      {isUser ? (
                        <p className="assistant-message__text">{message.content}</p>
                      ) : message.content ? (
                        <RichText text={message.content} />
                      ) : (
                        <p className="assistant-typing"><Loader2 size={14} className="assistant-spin" /> Thinking with your workspace data…</p>
                      )}
                      {!isUser && metadata.facts?.length ? (
                        <div className="assistant-evidence">
                          <span className="assistant-evidence__label"><CheckCircle2 size={12} /> Verified CRM facts</span>
                          <ul>
                            {metadata.facts.map((fact, index) => <li key={index}>{fact}</li>)}
                          </ul>
                        </div>
                      ) : null}
                      {!isUser && metadata.suggestions?.length ? (
                        <div className="assistant-evidence assistant-evidence--suggestions">
                          <span className="assistant-evidence__label"><Sparkles size={12} /> AI suggestions</span>
                          <ul>
                            {metadata.suggestions.map((suggestion, index) => <li key={index}>{suggestion}</li>)}
                          </ul>
                        </div>
                      ) : null}
                      {!isUser && metadata.warning ? <p className="assistant-message__warning">{metadata.warning}</p> : null}
                      {!isUser && metadata.sources?.length ? (
                        <div className="assistant-message__sources">
                          {metadata.sources.slice(0, 6).map((source) => {
                            const Icon = SOURCE_ICONS[source.type] || FileText
                            return (
                              <span key={`${source.type}-${source.id}`} className="assistant-source-chip" title={source.label}>
                                <Icon size={11} />
                                {source.label}
                              </span>
                            )
                          })}
                        </div>
                      ) : null}
                    </div>
                  </article>
                )
              })
            )}
            <div ref={bottomRef} />
          </div>

          {messages.length > 0 && !sending ? (
            <div className="assistant-followups">
              {SUGGESTED_PROMPTS.slice(0, 4).map((prompt) => (
                <button key={prompt} type="button" className="assistant-prompt assistant-prompt--sm" onClick={() => sendMessage(prompt)}>
                  {prompt}
                </button>
              ))}
            </div>
          ) : null}

          <form
            className="assistant-composer"
            onSubmit={(event) => {
              event.preventDefault()
              sendMessage()
            }}
          >
            <label className="sr-only" htmlFor="assistant-input">Message the AI assistant</label>
            <textarea
              id="assistant-input"
              className="assistant-composer__input"
              rows={2}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder="Ask about a lead, company, conversation or deal…"
              maxLength={4000}
              disabled={sending}
            />
            <div className="assistant-composer__footer">
              <span className="assistant-muted">Enter to send · Shift+Enter for a new line</span>
              <Button type="submit" leadingIcon={sending ? undefined : Send} loading={sending} disabled={!input.trim()}>
                {sending ? 'Thinking' : 'Send'}
              </Button>
            </div>
          </form>
        </section>

        <aside className="assistant-panel assistant-side" aria-label="Assistant context">
          <div className="assistant-side__section">
            <div className="assistant-panel__head">
              <h2 className="assistant-panel__title"><Sparkles size={15} /> Recommendations</h2>
              <IconButton label="Refresh recommendations" onClick={loadRecommendations}><RefreshCw size={14} /></IconButton>
            </div>
            {recommendations.length === 0 ? (
              <p className="assistant-muted">Recommendations appear after a conversation.</p>
            ) : (
              <div className="assistant-reco-list">
                {recommendations.slice(0, 6).map((recommendation) => (
                  <article key={recommendation.id} className="assistant-reco">
                    <div className="assistant-reco__head">
                      <Badge tone="info">{String(recommendation.type || '').replaceAll('_', ' ')}</Badge>
                      <ConfidenceBadge value={recommendation.confidence} />
                    </div>
                    <h3>{recommendation.title}</h3>
                    <p>{recommendation.summary}</p>
                    <button type="button" className="assistant-link" onClick={() => dismissRecommendation(recommendation)}>
                      Dismiss
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>

          <div className="assistant-side__section">
            <div className="assistant-panel__head">
              <h2 className="assistant-panel__title"><CircleDollarSign size={15} /> Proposed actions</h2>
              {pendingActions.length ? <Badge tone="warning">{pendingActions.length} pending</Badge> : null}
            </div>
            {actions.length === 0 ? (
              <p className="assistant-muted">No actions proposed in this conversation.</p>
            ) : (
              <div className="assistant-action-list">
                {actions.slice(0, 8).map((action) => (
                  <ActionCard
                    key={action.id}
                    action={action}
                    onApprove={setConfirmAction}
                    onReject={rejectAction}
                    busy={actionBusy}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="assistant-side__section">
            <div className="assistant-panel__head">
              <h2 className="assistant-panel__title"><FileText size={15} /> Sources</h2>
            </div>
            {sources.length === 0 ? (
              <p className="assistant-muted">Sources for the latest answer will appear here.</p>
            ) : (
              <ul className="assistant-sources">
                {sources.slice(0, 12).map((source) => {
                  const Icon = SOURCE_ICONS[source.type] || FileText
                  return (
                    <li key={`${source.type}-${source.id}`}>
                      <Icon size={13} />
                      <span>{source.label}</span>
                      <Badge tone="neutral">{String(source.type || '').replaceAll('_', ' ')}</Badge>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </aside>
      </div>

      <Modal
        open={Boolean(confirmAction)}
        onClose={() => (actionBusy ? null : setConfirmAction(null))}
        title="Confirm this action"
        description="The assistant proposed a change. Review it before anything is written to the CRM."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmAction(null)} disabled={actionBusy}>
              Cancel
            </Button>
            <Button onClick={confirmApprovedAction} loading={actionBusy}>
              Confirm and run
            </Button>
          </>
        }
      >
        {confirmAction ? (
          <div className="assistant-confirm">
            <div className="assistant-confirm__row">
              <span>Proposed action</span>
              <strong>{confirmAction.summary}</strong>
            </div>
            <div className="assistant-confirm__row">
              <span>Action type</span>
              <Badge tone="info">{String(confirmAction.actionType || '').replaceAll('_', ' ')}</Badge>
            </div>
            <div className="assistant-confirm__row">
              <span>Affected record</span>
              <strong>
                {confirmAction.targetType || 'Record'}
                {confirmAction.targetId ? ` · ${confirmAction.targetId}` : ' · not specified'}
              </strong>
            </div>
            {confirmAction.payload ? (
              <details className="assistant-confirm__payload">
                <summary>Review payload</summary>
                <pre>{JSON.stringify(confirmAction.payload, null, 2)}</pre>
              </details>
            ) : null}
            <p className="assistant-confirm__note">
              This action is recorded in the audit history. The assistant will not send external email, delete records,
              change permissions or run arbitrary code.
            </p>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => (deleting ? null : setDeleteTarget(null))}
        onConfirm={deleteConversation}
        title="Delete conversation?"
        description={`“${deleteTarget?.title || 'This conversation'}” and its messages will be removed for your account.`}
        confirmLabel="Delete conversation"
        loading={deleting}
      />
    </div>
  )
}

export default AssistantPage
