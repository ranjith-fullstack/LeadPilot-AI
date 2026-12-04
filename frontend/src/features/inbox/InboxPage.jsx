import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { inboxService } from './services/inboxService'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'OPEN', label: 'Open' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'ARCHIVED', label: 'Archived' },
  { value: 'SPAM', label: 'Spam' },
]

export function InboxPage() {
  const { activeOrgId } = useOrganization()
  const [conversations, setConversations] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [conversation, setConversation] = useState(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [replyHtml, setReplyHtml] = useState('')
  const [mailboxes, setMailboxes] = useState([])
  const [mailboxForm, setMailboxForm] = useState({ name: '', emailAddress: '', imapHost: '', imapPort: 993, smtpHost: '', smtpPort: 587, username: '', secret: '' })
  const [mailboxOpen, setMailboxOpen] = useState(false)

  const loadConversations = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const response = await inboxService.listConversations(activeOrgId, { status: status || undefined, unread: unreadOnly || undefined, search: search || undefined, limit: 50 })
      setConversations(response?.data?.items ?? [])
    } catch (loadError) {
      setError(loadError?.message || 'Unable to load conversations.')
    } finally {
      setLoading(false)
    }
  }, [activeOrgId, status, unreadOnly, search])

  const loadMailboxes = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await inboxService.listMailboxes(activeOrgId)
      setMailboxes(response?.data?.items ?? [])
    } catch {
      setMailboxes([])
    }
  }, [activeOrgId])

  useEffect(() => {
    loadConversations()
    loadMailboxes()
  }, [loadConversations, loadMailboxes])

  async function openConversation(id) {
    if (!activeOrgId) return
    setSelectedId(id)
    setDetailLoading(true)
    setError('')
    try {
      const response = await inboxService.getConversation(id, activeOrgId)
      setConversation(response?.data?.conversation ?? null)
      await inboxService.markRead(id, activeOrgId)
      await loadConversations()
    } catch (detailError) {
      setError(detailError?.message || 'Unable to load conversation.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function sendReply() {
    if (!selectedId || !activeOrgId) return
    setError('')
    setNotice('')
    try {
      await inboxService.reply(selectedId, activeOrgId, { textBody: replyText, htmlBody: replyHtml })
      setReplyText('')
      setReplyHtml('')
      setNotice('Reply sent.')
      await openConversation(selectedId)
    } catch (sendError) {
      setError(sendError?.message || 'Unable to send reply.')
    }
  }

  async function archive() {
    if (!selectedId || !activeOrgId) return
    try {
      await inboxService.archive(selectedId, activeOrgId)
      setNotice('Conversation archived.')
      setSelectedId('')
      setConversation(null)
      await loadConversations()
    } catch (archiveError) {
      setError(archiveError?.message || 'Unable to archive.')
    }
  }

  async function createMailbox() {
    if (!activeOrgId) return
    try {
      await inboxService.createMailbox(activeOrgId, mailboxForm)
      setMailboxOpen(false)
      setNotice('Mailbox saved. Credentials are masked in responses.')
      await loadMailboxes()
    } catch (mailboxError) {
      setError(mailboxError?.message || 'Unable to save mailbox.')
    }
  }

  async function syncMailbox(id) {
    if (!activeOrgId) return
    try {
      const response = await inboxService.syncMailbox(id, activeOrgId)
      setNotice(`Synced ${response?.data?.messagesAdded ?? 0} new messages.`)
      await loadConversations()
    } catch (syncError) {
      setError(syncError?.message || 'Unable to sync mailbox.')
    }
  }

  if (!activeOrgId) {
    return <div className="page"><PageHeader title="Unified inbox" description="Select an organization." /></div>
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Communication"
        title="Unified inbox"
        description="Manage incoming replies, conversations and lead communication. HTML is sanitized and attachments are validated."
      />

      {error ? <p className="auth-form__error" role="alert">{error}</p> : null}
      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}

      <div className="inbox-layout">
        <aside className="inbox__folders" aria-label="Inbox folders">
          <h3>Folders</h3>
          <button type="button" onClick={() => { setStatus(''); setUnreadOnly(false) }}>All</button>
          <button type="button" onClick={() => { setStatus(''); setUnreadOnly(true) }}>Unread</button>
          <button type="button" onClick={() => setStatus('OPEN')}>Open</button>
          <button type="button" onClick={() => setStatus('PENDING')}>Pending</button>
          <button type="button" onClick={() => setStatus('RESOLVED')}>Resolved</button>
          <button type="button" onClick={() => setStatus('ARCHIVED')}>Archived</button>

          <h3>Mailboxes</h3>
          <Button variant="secondary" size="sm" onClick={() => setMailboxOpen(true)}>Add mailbox</Button>
          {mailboxes.map((mailbox) => (
            <div key={mailbox.id} className="inbox__mailbox">
              <span>{mailbox.name}</span>
              <span className="scoring-muted">{mailbox.emailAddress}</span>
              <Button variant="ghost" size="sm" onClick={() => syncMailbox(mailbox.id)}>Sync</Button>
            </div>
          ))}
        </aside>

        <section className="inbox__list" aria-label="Conversations">
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <Input placeholder="Search..." value={search} onChange={(event) => setSearch(event.target.value)} style={{ flex: 1 }} />
            <Select hideLabel label="Status" value={status} onChange={(event) => setStatus(event.target.value)} options={STATUS_OPTIONS} style={{ maxWidth: 140 }} />
          </div>
          {loading ? <LoadingSkeleton height={240} /> : conversations.length === 0 ? (
            <EmptyState title="No conversations" description="Sync a mailbox or log messages to populate the inbox." />
          ) : (
            <div className="verification-history">
              {conversations.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`verification-history__row ${selectedId === item.id ? 'is-active' : ''}`}
                  onClick={() => openConversation(item.id)}
                >
                  <strong>{item.messages?.[0]?.sender || 'Unknown sender'}</strong>
                  <span>{item.subject}</span>
                  <span className="scoring-muted">{item.messages?.[0]?.textBody?.slice(0, 80) || ''}</span>
                  <span className="scoring-muted">{item.lastMessageAt ? new Date(item.lastMessageAt).toLocaleString() : ''}</span>
                  {item.unreadCount ? <Badge tone="info">{item.unreadCount}</Badge> : null}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="inbox__detail" aria-label="Conversation detail">
          {detailLoading ? <LoadingSkeleton height={240} /> : !conversation ? (
            <EmptyState title="Select a conversation" description="Choose a conversation to view and reply." />
          ) : (
            <>
              <div className="inbox__detail-head">
                <h3>{conversation.subject}</h3>
                <div className="verification-actions">
                  <Button variant="secondary" size="sm" onClick={archive}>Archive</Button>
                </div>
              </div>
              <div className="verification-history" style={{ maxHeight: 300, overflowY: 'auto' }}>
                {conversation.messages.map((message) => (
                  <article key={message.id} className="verification-history__row">
                    <strong>{message.direction === 'INBOUND' ? 'From' : 'To'}: {message.sender}</strong>
                    <p className="scoring-muted">{message.textBody}</p>
                    <span className="scoring-muted">{new Date(message.createdAt).toLocaleString()}</span>
                  </article>
                ))}
              </div>
              <div className="email-studio__editor" style={{ marginTop: 12 }}>
                <textarea className="email-studio__body" value={replyText} onChange={(event) => setReplyText(event.target.value)} rows={6} placeholder="Write a reply..." />
                <Input label="HTML (optional)" value={replyHtml} onChange={(event) => setReplyHtml(event.target.value)} />
                <div className="email-studio__actions">
                  <Button variant="primary" size="sm" onClick={sendReply}>Send reply</Button>
                </div>
              </div>
              {conversation.lead ? (
                <div className="email-studio__lead-card" style={{ marginTop: 12 }}>
                  <p><strong>Lead:</strong> {conversation.lead.companyName}</p>
                  <p>{conversation.lead.email || 'No email'}</p>
                  <p>{conversation.lead.industry || 'Unknown industry'}</p>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <Modal open={mailboxOpen} onClose={() => setMailboxOpen(false)} title="Add mailbox" size="md">
        <div className="scoring-dialog">
          <Input label="Name" value={mailboxForm.name} onChange={(event) => setMailboxForm({ ...mailboxForm, name: event.target.value })} />
          <Input label="Email address" value={mailboxForm.emailAddress} onChange={(event) => setMailboxForm({ ...mailboxForm, emailAddress: event.target.value })} />
          <Input label="IMAP host" value={mailboxForm.imapHost} onChange={(event) => setMailboxForm({ ...mailboxForm, imapHost: event.target.value })} />
          <Input label="IMAP port" value={mailboxForm.imapPort} onChange={(event) => setMailboxForm({ ...mailboxForm, imapPort: Number(event.target.value) })} />
          <Input label="SMTP host" value={mailboxForm.smtpHost} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpHost: event.target.value })} />
          <Input label="SMTP port" value={mailboxForm.smtpPort} onChange={(event) => setMailboxForm({ ...mailboxForm, smtpPort: Number(event.target.value) })} />
          <Input label="Username" value={mailboxForm.username} onChange={(event) => setMailboxForm({ ...mailboxForm, username: event.target.value })} />
          <Input label="Password" type="password" value={mailboxForm.secret} onChange={(event) => setMailboxForm({ ...mailboxForm, secret: event.target.value })} />
          <div className="scoring-dialog__actions">
            <Button variant="ghost" size="sm" onClick={() => setMailboxOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={createMailbox}>Save mailbox</Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

export default InboxPage
