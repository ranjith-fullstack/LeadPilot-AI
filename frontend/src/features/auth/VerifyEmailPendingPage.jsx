import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { api } from '../../services/api'
import { AuthLayout } from './AuthLayout'

export function VerifyEmailPendingPage() {
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email || '')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleResend(e) {
    e.preventDefault()
    setSubmitting(true)
    setMessage('')
    try {
      await api.post('/api/v1/auth/resend-verification', { email })
      setMessage('If an account exists, a new verification link has been sent.')
    } catch {
      setMessage('If an account exists, a new verification link has been sent.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Verify your email"
      subtitle="We sent a verification link to your inbox."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      <form className="auth-form" onSubmit={handleResend} noValidate>
        <p className="auth-form__hint">
          Click the link in the email to activate your account. You can resend it below.
        </p>
        <Input
          label="Work email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {message && <p className="auth-form__success" role="status">{message}</p>}
        <Button type="submit" variant="secondary" fullWidth loading={submitting} disabled={submitting}>
          Resend verification
        </Button>
      </form>
    </AuthLayout>
  )
}
