import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { Select } from '../../components/common/Select'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { leadsService } from './services/leadsService'

export function LeadEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    leadsService.get(id).then((res) => {
      const l = res?.data?.lead
      setForm({
        companyName: l?.companyName || '',
        firstName: l?.firstName || '',
        lastName: l?.lastName || '',
        email: l?.email || '',
        phone: l?.phone || '',
        website: l?.website || '',
        industry: l?.industry || '',
        city: l?.city || '',
        country: l?.country || '',
        status: l?.status || 'NEW',
      })
    }).catch((e) => setError(e?.message || 'Unable to load lead.'))
  }, [id])

  function set(field, value) { setForm((f) => ({ ...f, [field]: value })) }

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await leadsService.update(id, form)
      navigate(`/leads/${id}`)
    } catch (err) {
      setError(err?.message || 'Unable to update lead.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!form) return <LoadingSkeleton height={240} />

  return (
    <div className="page">
      <PageHeader eyebrow="CRM" title="Edit lead" description="Update lead information." />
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
          { value: 'UNQUALIFIED', label: 'Unqualified' },
          { value: 'CONVERTED', label: 'Converted' },
          { value: 'LOST', label: 'Lost' },
        ]} />
        <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
          Save changes
        </Button>
      </form>
    </div>
  )
}
