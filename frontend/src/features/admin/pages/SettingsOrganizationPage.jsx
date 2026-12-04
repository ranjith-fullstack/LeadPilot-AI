import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import { PageHeader } from '../../../components/common/PageHeader'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'
import { EmptyState } from '../../../components/common/EmptyState'
import { useOrganization } from '../../../context/OrganizationContext'
import { adminService } from '../services/adminService'

const EMPTY = { defaultLeadStatus: 'NEW', defaultTimezone: 'UTC', dateFormat: 'MM/DD/YYYY' }

export function SettingsOrganizationPage() {
  const { activeOrg } = useOrganization()
  const orgId = activeOrg?.organization?.id
  const [form, setForm] = useState(EMPTY)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!orgId) {
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    adminService.orgSettings(orgId)
      .then((res) => {
        if (!active) return
        const settings = res?.data?.settings ?? {}
        setForm({
          defaultLeadStatus: settings.defaultLeadStatus || 'NEW',
          defaultTimezone: settings.defaultTimezone || 'UTC',
          dateFormat: settings.dateFormat || 'MM/DD/YYYY',
        })
      })
      .catch((err) => active && setError(err?.message || 'Unable to load settings.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [orgId])

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }))

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      await adminService.updateOrgSettings(orgId, form)
      setMessage('Organization settings saved.')
    } catch (err) {
      setError(err?.message || 'Unable to save settings.')
    } finally {
      setSaving(false)
    }
  }

  if (!orgId) {
    return (
      <div className="page">
        <PageHeader title="Organization settings" description="Select an organization first." />
        <EmptyState
          icon={Building2}
          title="No active organization"
          description="Create or join an organization to configure its settings."
          action={<Link to="/organizations" className="btn btn--primary btn--md"><span className="btn__label">View organizations</span></Link>}
        />
      </div>
    )
  }

  return (
    <div className="page admin-settings-page">
      <PageHeader
        eyebrow="Settings"
        title="Organization settings"
        description={`Defaults for ${activeOrg?.organization?.name || 'this organization'}.`}
      />

      {loading ? <LoadingSkeleton height={200} /> : (
        <form className="admin-card admin-settings-form" onSubmit={save}>
          <Input label="Default lead status" value={form.defaultLeadStatus} onChange={set('defaultLeadStatus')} placeholder="NEW" />
          <Input label="Default timezone" value={form.defaultTimezone} onChange={set('defaultTimezone')} placeholder="UTC" />
          <Input label="Date format" value={form.dateFormat} onChange={set('dateFormat')} placeholder="MM/DD/YYYY" />
          {error ? <p className="admin-alert admin-alert--danger" role="alert">{error}</p> : null}
          {message ? <p className="admin-alert admin-alert--success" role="status">{message}</p> : null}
          <div className="admin-form__actions">
            <Button type="submit" loading={saving}>Save settings</Button>
          </div>
        </form>
      )}
    </div>
  )
}

export default SettingsOrganizationPage
