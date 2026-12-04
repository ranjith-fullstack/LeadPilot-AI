import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '../../components/common/Badge'
import { Button } from '../../components/common/Button'
import { Modal } from '../../components/common/Modal'
import { PageHeader } from '../../components/common/PageHeader'
import { useAuth } from '../../context/AuthContext'
import { useOrganization } from '../../context/OrganizationContext'
import { billingService } from './services/billingService'
import { Check, Sparkles, ArrowRight, ShieldCheck } from 'lucide-react'
import './billing.css'

function formatMoney(value, currency = 'USD') {
  const n = Number(value || 0)
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
  } catch {
    return `${currency} ${n}`
  }
}

function limitLabel(value, suffix = '') {
  if (value === null || value === undefined) return 'Unlimited'
  return `${Number(value).toLocaleString()}${suffix}`
}

const LIMIT_ROWS = [
  ['users', 'Team members', ''],
  ['leads', 'Leads', ''],
  ['campaigns', 'Campaigns', ''],
  ['aiGenerations', 'AI generations', ''],
  ['apiRequests', 'API requests', ''],
  ['storageMb', 'Storage', ' MB'],
]

const FEATURE_ORDER = [
  ['ai_lead_scoring', 'AI lead scoring'],
  ['email_campaigns', 'Email campaigns'],
  ['advanced_ai_assistant', 'Advanced AI assistant'],
  ['workflow_automation', 'Workflow automation'],
  ['advanced_analytics', 'Advanced analytics'],
  ['multiple_team_members', 'Multiple team members'],
  ['priority_support', 'Priority support'],
  ['api_access', 'API access'],
  ['basic_analytics', 'Basic analytics'],
]

export function PricingPage({ embedded = false }) {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { activeOrg, activeOrgId } = useOrganization()
  const [plans, setPlans] = useState([])
  const [subscription, setSubscription] = useState(null)
  const [interval, setInterval] = useState('MONTHLY')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [checkout, setCheckout] = useState(null)
  const [authorized, setAuthorized] = useState(false)
  const [simulatePayment, setSimulatePayment] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')

  useEffect(() => {
    let mounted = true
    setLoading(true)
    billingService.plans()
      .then((res) => { if (mounted) setPlans(res?.data?.plans ?? []) })
      .catch((e) => { if (mounted) setError(e?.message || 'Unable to load plans.') })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (!isAuthenticated || !activeOrgId) { setSubscription(null); return }
    billingService.subscription(activeOrgId)
      .then((res) => setSubscription(res?.data?.subscription ?? null))
      .catch(() => setSubscription(null))
  }, [isAuthenticated, activeOrgId])

  const featureKeys = useMemo(() => {
    const keys = new Set(FEATURE_ORDER.map(([k]) => k))
    for (const plan of plans) for (const f of plan.features || []) keys.add(f.key)
    return Array.from(keys)
  }, [plans])

  const featureLabels = useMemo(() => {
    const map = Object.fromEntries(FEATURE_ORDER)
    for (const plan of plans) for (const f of plan.features || []) map[f.key] = f.label || map[f.key] || f.key
    return map
  }, [plans])

  function priceFor(plan) {
    return interval === 'ANNUAL' ? plan.annualPrice : plan.monthlyPrice
  }

  const currentRank = subscription?.plan?.sortOrder ?? -1

  function openCheckout(plan) {
    if (!isAuthenticated || !activeOrgId) { navigate('/register'); return }
    setCheckout(plan)
    setAuthorized(false)
    setSimulatePayment(true)
    setCheckoutError('')
  }

  async function submitCheckout() {
    if (!checkout) return
    if (Number(priceFor(checkout)) > 0 && !authorized) {
      setCheckoutError('Please confirm you authorize recurring billing for this plan.')
      return
    }
    setSubmitting(true)
    setCheckoutError('')
    try {
      const planRank = checkout.sortOrder ?? 0
      const isChange = Boolean(subscription?.plan)
      if (isChange && planRank > currentRank) {
        await billingService.upgrade(activeOrgId, { planCode: checkout.code, billingInterval: interval, confirm: authorized })
      } else if (isChange && planRank < currentRank) {
        await billingService.downgrade(activeOrgId, { planCode: checkout.code, billingInterval: interval, confirm: authorized })
      } else {
        await billingService.subscribe(activeOrgId, { planCode: checkout.code, billingInterval: interval, confirm: authorized, simulatePayment })
      }
      navigate('/billing')
    } catch (e) {
      setCheckoutError(e?.message || 'Checkout failed.')
    } finally {
      setSubmitting(false)
    }
  }

  const body = (
    <div className="billing-page">
      {!embedded ? (
        <PageHeader
          eyebrow="Plans"
          title="Pricing that grows with you"
          description="Start with a 14-day trial on any plan. Change or cancel at any time."
          actions={<Badge tone="brand">Test billing available</Badge>}
        />
      ) : null}

      <div className="billing-pricing__toggle" role="group" aria-label="Billing interval">
        <button type="button" className={interval === 'MONTHLY' ? 'is-active' : ''} onClick={() => setInterval('MONTHLY')}>Monthly</button>
        <button type="button" className={interval === 'ANNUAL' ? 'is-active' : ''} onClick={() => setInterval('ANNUAL')}>Annual <span>save 2 months</span></button>
      </div>

      {error ? <div className="billing-alert billing-alert--danger">{error}</div> : null}

      <div className="billing-plan-grid">
        {(loading ? [] : plans).map((plan) => {
          const isCurrent = subscription?.plan?.id === plan.id
          const isPaid = Number(priceFor(plan)) > 0
          return (
            <article key={plan.id} className={`billing-plan-card${plan.code === 'PROFESSIONAL' ? ' is-featured' : ''}${isCurrent ? ' is-current' : ''}`}>
              {plan.code === 'PROFESSIONAL' ? <span className="billing-plan-card__ribbon">Most popular</span> : null}
              <div className="billing-plan-card__head">
                <h3>{plan.name}</h3>
                {isCurrent ? <Badge tone="success">Current plan</Badge> : null}
              </div>
              <p className="billing-plan-card__description">{plan.description}</p>
              <div className="billing-plan-card__price">
                <span className="billing-plan-card__amount">{formatMoney(priceFor(plan), plan.currency)}</span>
                <span className="billing-plan-card__period">/{interval === 'ANNUAL' ? 'year' : 'month'}</span>
              </div>
              <p className="billing-plan-card__trial">{plan.trialDays > 0 ? `${plan.trialDays}-day free trial` : 'No trial period'}</p>
              <Button
                variant={isCurrent ? 'ghost' : plan.code === 'PROFESSIONAL' ? 'primary' : 'secondary'}
                fullWidth
                disabled={isCurrent}
                onClick={() => openCheckout(plan)}
              >
                {isCurrent ? 'Current plan' : !isAuthenticated || !activeOrgId ? (isPaid ? 'Get started' : 'Start free') : isPaid ? 'Choose plan' : 'Switch to Free'}
              </Button>
              <ul className="billing-plan-card__features">
                {LIMIT_ROWS.slice(0, 5).map(([key, label, suffix]) => (
                  <li key={key}><Check size={14} /> {limitLabel(plan.limits?.[key], suffix)} {label.toLowerCase()}</li>
                ))}
                {(plan.features || []).filter((f) => f.included).slice(0, 4).map((f) => (
                  <li key={f.key}><Check size={14} /> {f.label}</li>
                ))}
              </ul>
            </article>
          )
        })}
        {loading ? <div className="billing-loading">Loading plans…</div> : null}
      </div>

      {plans.length > 0 ? (
        <section className="billing-compare">
          <div className="billing-section-head">
            <div>
              <p className="eyebrow">Compare</p>
              <h2>Plan comparison</h2>
            </div>
            <Badge tone="neutral">{plans.length} plans</Badge>
          </div>
          <div className="billing-compare__scroll">
            <table className="billing-compare__table">
              <thead>
                <tr>
                  <th>Features &amp; limits</th>
                  {plans.map((p) => <th key={p.id}>{p.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {LIMIT_ROWS.map(([key, label, suffix]) => (
                  <tr key={key} className="billing-compare__group"><td>{label}</td>{plans.map((p) => <td key={p.id}>{limitLabel(p.limits?.[key], suffix)}</td>)}</tr>
                ))}
                {featureKeys.map((key) => (
                  <tr key={key}>
                    <td>{featureLabels[key] || key}</td>
                    {plans.map((p) => {
                      const included = (p.features || []).some((f) => f.key === key && f.included)
                      return <td key={p.id}>{included ? <Check size={15} className="billing-check" /> : <span className="billing-dash">—</span>}</td>
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <div className="billing-note">
        <ShieldCheck size={15} />
        <span>Prices are configured by your workspace administrator. No card is charged automatically; choosing a paid plan records your explicit authorization and uses test billing until a payment gateway is configured.</span>
      </div>
    </div>
  )

  return (
    <>
      {body}
      <Modal
        open={Boolean(checkout)}
        onClose={submitting ? undefined : () => setCheckout(null)}
        title={checkout ? `Choose ${checkout.name}` : 'Checkout'}
        description={checkout ? `${formatMoney(priceFor(checkout), checkout.currency)} / ${interval === 'ANNUAL' ? 'year' : 'month'} · billed ${interval.toLowerCase()}` : ''}
        footer={
          <>
            <Button variant="ghost" onClick={() => setCheckout(null)} disabled={submitting}>Cancel</Button>
            <Button onClick={submitCheckout} loading={submitting} leadingIcon={Sparkles}>
              {Number(priceFor(checkout)) > 0 ? 'Authorize & continue' : 'Confirm plan'}
            </Button>
          </>
        }
      >
        {checkout ? (
          <div className="billing-checkout">
            <div className="billing-checkout__summary">
              <div><span>Plan</span><strong>{checkout.name}</strong></div>
              <div><span>Billing</span><strong>{interval === 'ANNUAL' ? 'Annual' : 'Monthly'}</strong></div>
              <div><span>Total</span><strong>{formatMoney(priceFor(checkout), checkout.currency)}</strong></div>
            </div>
            <ul className="billing-checkout__limits">
              {LIMIT_ROWS.map(([key, label, suffix]) => (
                <li key={key}><span>{label}</span><strong>{limitLabel(checkout.limits?.[key], suffix)}</strong></li>
              ))}
            </ul>
            {Number(priceFor(checkout)) > 0 ? (
              <label className="billing-checkout__authorize">
                <input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} />
                <span>I authorize LeadPilot AI to bill this plan on a recurring basis until I cancel. I understand I can cancel at any time.</span>
              </label>
            ) : null}
            <label className="billing-checkout__authorize">
              <input type="checkbox" checked={simulatePayment} onChange={(e) => setSimulatePayment(e.target.checked)} />
              <span>Use test billing (no real charge). Turn this off to leave the invoice unpaid.</span>
            </label>
            {checkoutError ? <div className="billing-alert billing-alert--danger">{checkoutError}</div> : null}
            <p className="billing-checkout__legal">This is a test-mode checkout. No payment method is stored and no automatic charge occurs.</p>
          </div>
        ) : null}
      </Modal>
    </>
  )
}

export default PricingPage
