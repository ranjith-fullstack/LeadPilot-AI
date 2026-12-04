import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { Select } from '../../components/common/Select'
import { PageHeader } from '../../components/common/PageHeader'
import { useOrganization } from '../../context/OrganizationContext'
import { leadsService } from './services/leadsService'

export function LeadCreatePage() {
  const navigate = useNavigate()
  const { activeOrgId } = useOrganization()
  const [form, setForm] = useState({ companyName: '', firstName: '', lastName: '', email: '', phone: '', website: '', industry: '', city: '', country: '', status: 'NEW', source: 'MANUAL' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function set(field, value) { setForm((f) => ({ ...f, [field]: value })) }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const res = await leadsService.create({ organizationId: activeOrgId, ...form })
      navigate(`/leads/${res.data.lead.id}`)
    } catch (err) {
      setError(err?.message || 'Unable to create lead.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page">
      <PageHeader eyebrow="CRM" title="Create lead" description="Add a new lead to your organization." />
      {error && <p className="auth-form__error" role="alert">{error}</p>}
      <form className="auth-form" style={{ maxWidth: 640 }} onSubmit={handleSubmit} noValidate>
        <Input label="Company name" value={form.companyName} onChange={(e) => set('companyName', e.target.value)} required />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Input label="First name" value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
          <Input label="Last name" value={form.lastName} onChange={(e) => set('lastName', e.target.value)} />
        </div>
        <Input label="Email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        <Input label="Phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        <Input label="Website" value={form.website} onChange={(e) => set('website', e.target.value)} />
        <Input label="Industry" value={form.industry} onChange={(e) => set('industry', e.target.value)} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Input label="City" value={form.city} onChange={(e) => set('city', e.target.value)} />
          <Input label="Country" value={form.country} onChange={(e) => set('country', e.target.value)} />
        </div>
        <Select label="Status" value={form.status} onChange={(e) => set('status', e.target.value)} options={[
          { value: 'NEW', label: 'New' },
          { value: 'CONTACTED', label: 'Contacted' },
          { value: 'QUALIFIED', label: 'Qualified' },
        ]} />
        <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
          Create lead
        </Button>
      </form>
    </div>
  )
}
