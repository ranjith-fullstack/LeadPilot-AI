import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { Select } from '../../components/common/Select'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { orgService } from '../../services/orgService'

export function OrgSettingsPage() {
  const { organizationId } = useParams()
  const [org, setOrg] = useState(null)
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // org fields
  const [name, setName] = useState('')
  const [industry, setIndustry] = useState('')
  const [country, setCountry] = useState('')
  const [timezone, setTimezone] = useState('UTC')
  const [defaultLeadStatus, setDefaultLeadStatus] = useState('NEW')
  const [dateFormat, setDateFormat] = useState('YYYY-MM-DD')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [o, s] = await Promise.all([
        orgService.get(organizationId),
        orgService.getSettings(organizationId),
      ])
      const organization = o?.data?.organization
      const st = s?.data?.settings
      setOrg(organization)
      setSettings(st)
      setName(organization?.name || '')
      setIndustry(organization?.industry || '')
      setCountry(organization?.country || '')
      setTimezone(organization?.timezone || 'UTC')
      setDefaultLeadStatus(st?.defaultLeadStatus || 'NEW')
      setDateFormat(st?.dateFormat || 'YYYY-MM-DD')
    } catch (e) {
      setError(e?.message || 'Unable to load organization.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [organizationId])

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await orgService.update(organizationId, { name, industry, country, timezone })
      await orgService.updateSettings(organizationId, { defaultLeadStatus, defaultTimezone: timezone, dateFormat })
      await load()
    } catch (err) {
      setError(err?.message || 'Unable to save.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingSkeleton height={240} />

  return (
    <div className="page">
      <PageHeader eyebrow="Organization" title={org?.name || 'Settings'} description="Profile and defaults for this workspace." />
      {error && <p className="auth-form__error" role="alert">{error}</p>}
      <form className="auth-form" style={{ maxWidth: 560 }} onSubmit={handleSave} noValidate>
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <Input label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} />
        <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
        <Select
          label="Timezone"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          options={[
            { value: 'UTC', label: 'UTC' },
            { value: 'America/New_York', label: 'America/New_York' },
            { value: 'Europe/London', label: 'Europe/London' },
            { value: 'Asia/Kolkata', label: 'Asia/Kolkata' },
          ]}
        />
        <Input label="Default lead status" value={defaultLeadStatus} onChange={(e) => setDefaultLeadStatus(e.target.value)} />
        <Input label="Date format" value={dateFormat} onChange={(e) => setDateFormat(e.target.value)} />
        <Button type="submit" variant="primary" fullWidth loading={saving} disabled={saving}>
          Save changes
        </Button>
      </form>
    </div>
  )
}
