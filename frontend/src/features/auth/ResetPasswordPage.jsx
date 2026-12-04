import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { api } from '../../services/api'
import { AuthLayout } from './AuthLayout'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await api.post('/api/v1/auth/reset-password', { token, password })
      setSuccess(true)
      setTimeout(() => navigate('/login', { replace: true }), 1500)
    } catch (err) {
      setError(err?.message || 'Unable to reset password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Your new password must be strong and unique."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      {!token ? (
        <p className="auth-form__error" role="alert">
          Missing reset token. Request a new link.
        </p>
      ) : success ? (
        <p className="auth-form__success" role="status">
          Password updated. Redirecting to sign in…
        </p>
      ) : (
        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <Input
            label="New password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <Input
            label="Confirm password"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          {error && <p className="auth-form__error" role="alert">{error}</p>}
          <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
            Update password
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
