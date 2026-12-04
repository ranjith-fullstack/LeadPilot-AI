import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { Input } from '../../components/common/Input'
import { useAuth } from '../../context/AuthContext'
import { AuthLayout } from './AuthLayout'

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [terms, setTerms] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    if (!terms) {
      setError('You must accept the terms to continue.')
      return
    }
    setSubmitting(true)
    try {
      const data = await register({
        firstName,
        lastName,
        email,
        password,
        acceptTerms: true,
      })
      // store token in sessionStorage? No. Use query param for verify page.
      const token = data?.verificationToken
      if (token) {
        navigate(`/verify-email?token=${encodeURIComponent(token)}`, { replace: true })
      } else {
        navigate('/verify-email/pending', { replace: true, state: { email } })
      }
    } catch (err) {
      setError(err?.message || 'Unable to create account.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start your 14-day LeadPilot trial."
      footer={
        <>
          <span>Already have an account?</span>{' '}
          <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        <div className="auth-form__row-2">
          <Input
            label="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
          />
          <Input
            label="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
          />
        </div>
        <Input
          label="Work email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 10 characters with upper, lower, number and symbol."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <Input
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
        />
        <label className="auth-form__terms">
          <input
            type="checkbox"
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
          />
          <span>I agree to the Terms of Service and Privacy Policy.</span>
        </label>
        {error && <p className="auth-form__error" role="alert">{error}</p>}
        <Button type="submit" variant="primary" fullWidth loading={submitting} disabled={submitting}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  )
}
