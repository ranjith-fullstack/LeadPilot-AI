import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { api } from '../../services/api'
import { AuthLayout } from './AuthLayout'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setMessage('')
    try {
      await api.post('/api/v1/auth/forgot-password', { email })
      setMessage('If an account exists for that email, a reset link has been sent.')
    } catch (err) {
      setMessage('If an account exists for that email, a reset link has been sent.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="We will email you a secure reset link."
      footer={
        <>
          <Link to="/login">Back to sign in</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <Input
          label="Work email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        {message && <p className="auth-form__success" role="status">{message}</p>}
        <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  )
}
