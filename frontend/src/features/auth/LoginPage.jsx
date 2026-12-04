import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { useAuth } from '../../context/AuthContext'
import { AuthLayout } from './AuthLayout'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [mfaRequired, setMfaRequired] = useState(false)
  const [mfaCode, setMfaCode] = useState('')

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      await login({ email, password, mfaCode: mfaRequired ? mfaCode : undefined })
      const to = location.state?.from?.pathname || '/'
      navigate(to, { replace: true })
    } catch (err) {
      if (err?.payload?.data?.mfaRequired || err?.status === 401 && err?.payload?.errors?.[0]?.code === 'MFA_REQUIRED') {
        setMfaRequired(true)
        setError('Enter the 6-digit code from your authenticator app.')
      } else {
        setError(err?.message || 'Unable to sign in. Check your credentials.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your LeadPilot workspace."
      footer={
        <>
          <span>New to LeadPilot?</span>{' '}
          <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <Input
          label="Work email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {mfaRequired ? (
          <Input
            label="Authentication code"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
          />
        ) : null}
        {error && <p className="auth-form__error" role="alert">{error}</p>}
        <div className="auth-form__row">
          <Link to="/forgot-password" className="auth-form__link">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  )
}
