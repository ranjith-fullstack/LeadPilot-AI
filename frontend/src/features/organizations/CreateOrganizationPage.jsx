import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { Select } from '../../components/common/Select'
import { PageHeader } from '../../components/common/PageHeader'
import { orgService } from '../../services/orgService'
import { useOrganization } from '../../context/OrganizationContext'

export function CreateOrganizationPage() {
  const navigate = useNavigate()
  const { refresh, switchOrg } = useOrganization()
  const [name, setName] = useState('')
  const [industry, setIndustry] = useState('')
  const [country, setCountry] = useState('')
  const [timezone, setTimezone] = useState('UTC')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await orgService.create({ name, industry, country, timezone })
      await refresh()
      switchOrg(res.data.organization.id)
      navigate(`/organizations/${res.data.organization.id}/settings`, { replace: true })
    } catch (err) {
      setError(err?.message || 'Unable to create organization.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Workspace"
        title="Create organization"
        description="Set up a new workspace for your team."
      />
      <form className="auth-form" style={{ maxWidth: 520 }} onSubmit={handleSubmit} noValidate>
        <Input label="Organization name" value={name} onChange={(e) => setName(e.target.value)} required />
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
        {error && <p className="auth-form__error" role="alert">{error}</p>}
        <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
          Create organization
        </Button>
      </form>
    </div>
  )
}
