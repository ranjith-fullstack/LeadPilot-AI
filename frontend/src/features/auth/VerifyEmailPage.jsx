import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { api } from '../../services/api'
import { AuthLayout } from './AuthLayout'

export function VerifyEmailPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [status, setStatus] = useState('loading') // loading | success | error
  const [message, setMessage] = useState('')

  const attempted = useRef(false)
  useEffect(() => {
    if (!token || attempted.current) return
    attempted.current = true
    let cancelled = false
    api
      .post('/api/v1/auth/verify-email', { token })
      .then(() => {
        if (cancelled) return
        setStatus('success')
        setMessage('Your email has been verified. You can now sign in.')
      })
      .catch((err) => {
        if (cancelled) return
        const msg = err?.message || ''
        if (/already used/i.test(msg)) {
          setStatus('success')
          setMessage('Your email has been verified. You can now sign in.')
        } else {
          setStatus('error')
          setMessage(msg || 'Verification failed or token expired.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Confirming your address."
      footer={<Link to="/login">Back to sign in</Link>}
    >
      {status === 'loading' && <p role="status">Verifying…</p>}
      {status === 'success' && (
        <>
          <p className="auth-form__success" role="status">{message}</p>
          <Button variant="primary" fullWidth onClick={() => navigate('/login', { replace: true })}>
            Continue to sign in
          </Button>
        </>
      )}
      {status === 'error' && (
        <p className="auth-form__error" role="alert">{message}</p>
      )}
    </AuthLayout>
  )
}
