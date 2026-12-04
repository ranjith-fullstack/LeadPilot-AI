import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Modal } from '../../components/common/Modal'
import { orgService } from '../../services/orgService'

export function InvitationsPage() {
  const { organizationId } = useParams()
  const [invitations, setInvitations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('MEMBER')
  const [submitting, setSubmitting] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await orgService.listInvitations(organizationId)
      setInvitations(res?.data ?? [])
    } catch (e) {
      setError(e?.message || 'Unable to load invitations.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [organizationId])

  async function handleInvite(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await orgService.invite({ organizationId, email, role })
      setModalOpen(false)
      setEmail('')
      await load()
    } catch (err) {
      setError(err?.message || 'Unable to send invitation.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRevoke(id) {
    if (!window.confirm('Revoke this invitation?')) return
    try {
      await orgService.revokeInvitation(organizationId, id)
      await load()
    } catch (e) {
      setError(e?.message || 'Unable to revoke.')
    }
  }

  async function handleResend(id) {
    try {
      await orgService.resendInvitation(organizationId, id)
      await load()
    } catch (e) {
      setError(e?.message || 'Unable to resend.')
    }
  }

  const columns = [
    { key: 'email', header: 'Email' },
    { key: 'role', header: 'Role', render: (row) => <Badge tone="brand">{row.role}</Badge> },
    { key: 'status', header: 'Status', render: (row) => <Badge tone="neutral">{row.status}</Badge> },
    {
      key: 'actions',
      header: '',
      render: (row) =>
        row.status === 'PENDING' ? (
          <div style={{ display: 'flex', gap: 6 }}>
            <Button variant="ghost" size="sm" onClick={() => handleResend(row.id)}>
              Resend
            </Button>
            <Button variant="danger" size="sm" onClick={() => handleRevoke(row.id)}>
              Revoke
            </Button>
          </div>
        ) : null,
    },
  ]

  return (
    <div className="page">
      <PageHeader
        eyebrow="Team"
        title="Invitations"
        description="Invite new members to this organization."
        actions={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            Invite member
          </Button>
        }
      />
      {error && <p className="auth-form__error" role="alert">{error}</p>}
      {loading ? (
        <LoadingSkeleton height={200} />
      ) : invitations.length === 0 ? (
        <EmptyState title="No invitations" description="Invite teammates to get started." />
      ) : (
        <DataTable columns={columns} rows={invitations} getRowId={(r) => r.id} caption="Invitations" />
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Invite a member"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="invite-form" loading={submitting}>
              Send invitation
            </Button>
          </>
        }
      >
        <form id="invite-form" className="auth-form" onSubmit={handleInvite} noValidate>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Select
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            options={[
              { value: 'VIEWER', label: 'Viewer' },
              { value: 'MEMBER', label: 'Member' },
              { value: 'MANAGER', label: 'Manager' },
              { value: 'ADMIN', label: 'Admin' },
            ]}
          />
        </form>
      </Modal>
    </div>
  )
}
