import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserPlus, Users, ShieldCheck } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Button } from '../../../components/common/Button'
import { Badge } from '../../../components/common/Badge'
import { DataTable } from '../../../components/common/DataTable'
import { Modal } from '../../../components/common/Modal'
import { Input } from '../../../components/common/Input'
import { Select } from '../../../components/common/Select'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { EmptyState } from '../../../components/common/EmptyState'
import { useAuth } from '../../../context/AuthContext'
import { useOrganization } from '../../../context/OrganizationContext'
import { adminService } from '../services/adminService'
import { ASSIGNABLE_ROLES, ROLE_OPTIONS, date, roleLabel, statusTone, titleCase } from '../adminUtils'

function InviteModal({ open, orgId, onClose, onSaved }) {
  const [form, setForm] = useState({ email: '', role: 'MEMBER' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [token, setToken] = useState('')

  useEffect(() => {
    if (!open) return
    setForm({ email: '', role: 'MEMBER' })
    setError('')
    setToken('')
  }, [open])

  async function submit() {
    if (!form.email.trim()) return setError('Email is required.')
    setBusy(true)
    setError('')
    try {
      const res = await adminService.inviteMember(orgId, { email: form.email.trim(), role: form.role })
      setToken(res?.data?.invitationToken || '')
      await onSaved?.()
    } catch (err) {
      setError(err?.message || 'Unable to send invitation.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      title="Invite team member"
      description="They will receive an email invitation to join this organization."
      footer={(
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>Close</Button>
          <Button onClick={submit} loading={busy} leadingIcon={UserPlus}>Send invitation</Button>
        </>
      )}
    >
      <div className="admin-form">
        <Input
          label="Email"
          type="email"
          value={form.email}
          onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
          placeholder="teammate@company.com"
          required
        />
        <Select
          label="Role"
          value={form.role}
          onChange={(event) => setForm((current) => ({ ...current, role: event.target.value }))}
          options={ASSIGNABLE_ROLES}
        />
        {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
        {token ? (
          <p className="admin-alert admin-alert--success">
            Invitation created. Test token: <code>{token}</code>
          </p>
        ) : null}
      </div>
    </Modal>
  )
}

export function SettingsTeamPage() {
  const { user } = useAuth()
  const { activeOrg } = useOrganization()
  const orgId = activeOrg?.organization?.id
  const [members, setMembers] = useState([])
  const [access, setAccess] = useState({ currentRole: null, permissions: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [inviting, setInviting] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    if (!orgId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const [membersRes, permissionsRes] = await Promise.all([
        adminService.members(orgId),
        adminService.permissions(orgId),
      ])
      setMembers(membersRes?.data ?? [])
      setAccess(permissionsRes?.data ?? { currentRole: null, permissions: [] })
    } catch (err) {
      setError(err?.message || 'Unable to load team members.')
    } finally {
      setLoading(false)
    }
  }, [orgId])

  useEffect(() => { load() }, [load])

  const permissions = new Set(access.permissions || [])
  const can = (permission) => permissions.has(permission)

  async function changeRole(membershipId, role) {
    setBusyId(membershipId)
    setError('')
    try {
      await adminService.changeMemberRole(orgId, membershipId, role)
      await load()
    } catch (err) {
      setError(err?.message || 'Unable to change role.')
    } finally {
      setBusyId(null)
    }
  }

  async function act(membershipId, action) {
    setBusyId(membershipId)
    setError('')
    try {
      if (action === 'deactivate') await adminService.deactivateMember(orgId, membershipId, 'Deactivated by administrator')
      if (action === 'reactivate') await adminService.reactivateMember(orgId, membershipId)
      if (action === 'remove') {
        if (!window.confirm('Remove this member from the organization?')) return
        await adminService.removeMember(orgId, membershipId)
      }
      await load()
    } catch (err) {
      setError(err?.message || 'Unable to update member.')
    } finally {
      setBusyId(null)
    }
  }

  if (!orgId) {
    return (
      <div className="page">
        <PageHeader title="Team" description="Select an organization first." />
        <EmptyState
          icon={Users}
          title="No active organization"
          description="Create or join an organization to manage its team."
          action={<Link to="/organizations" className="btn btn--primary btn--md"><span className="btn__label">View organizations</span></Link>}
        />
      </div>
    )
  }

  const columns = [
    {
      key: 'member',
      header: 'Member',
      render: (row) => (
        <div className="admin-stack">
          <span>{row.user.firstName} {row.user.lastName}{row.user.id === user?.id ? ' (you)' : ''}</span>
          <small>{row.user.email}</small>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row) => {
        const self = row.user.id === user?.id
        const editable = can('MEMBERS_UPDATE_ROLE') && row.role !== 'OWNER' && !self
        if (!editable) return <Badge tone="brand">{roleLabel(row.role)}</Badge>
        return (
          <select
            className="select admin-inline-select"
            value={row.role}
            disabled={busyId === row.id}
            onChange={(event) => changeRole(row.id, event.target.value)}
            aria-label={`Role for ${row.user.email}`}
          >
            {ROLE_OPTIONS.filter((option) => option.value !== 'OWNER').map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        )
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <Badge tone={statusTone(row.status)} dot>{titleCase(row.status)}</Badge>,
    },
    { key: 'joinedAt', header: 'Joined', render: (row) => date(row.joinedAt) },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (row) => {
        const self = row.user.id === user?.id
        if (self) return null
        return (
          <div className="admin-actions">
            {row.status === 'SUSPENDED' && can('MEMBERS_DEACTIVATE') ? (
              <Button size="sm" variant="ghost" loading={busyId === row.id} onClick={() => act(row.id, 'reactivate')}>Reactivate</Button>
            ) : null}
            {row.status !== 'SUSPENDED' && can('MEMBERS_DEACTIVATE') && row.role !== 'OWNER' ? (
              <Button size="sm" variant="ghost" loading={busyId === row.id} onClick={() => act(row.id, 'deactivate')}>Deactivate</Button>
            ) : null}
            {can('MEMBERS_REMOVE') && row.role !== 'OWNER' ? (
              <Button size="sm" variant="danger" loading={busyId === row.id} onClick={() => act(row.id, 'remove')}>Remove</Button>
            ) : null}
          </div>
        )
      },
    },
  ]

  return (
    <div className="page">
      <PageHeader
        eyebrow="Settings"
        title="Team"
        description={`Manage members and roles for ${activeOrg?.organization?.name || 'this organization'}.`}
        actions={can('MEMBERS_INVITE') ? (
          <Button leadingIcon={UserPlus} onClick={() => setInviting(true)}>Invite member</Button>
        ) : null}
        meta={<Badge tone="brand"><ShieldCheck size={11} /> Your role: {roleLabel(access.currentRole) || '—'}</Badge>}
      />

      {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}

      <div className="admin-card admin-card--flush">
        {loading ? <LoadingSkeleton height={200} /> : (
          <DataTable
            columns={columns}
            rows={members}
            pagination={false}
            caption="Organization team"
            emptyState={<div className="admin-empty">No members yet.</div>}
          />
        )}
      </div>

      <InviteModal open={inviting} orgId={orgId} onClose={() => setInviting(false)} onSaved={load} />
    </div>
  )
}

export default SettingsTeamPage
