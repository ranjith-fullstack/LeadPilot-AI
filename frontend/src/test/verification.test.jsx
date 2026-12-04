import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../app/App'
import { useVerificationJob } from '../features/verification/hooks/useVerificationJob'

const mockUser = {
  id: 'u1',
  firstName: 'Alex',
  lastName: 'Morgan',
  email: 'alex@example.com',
  status: 'ACTIVE',
  emailVerified: true,
}

const now = new Date('2026-12-01T10:00:00.000Z').toISOString()

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ success: status < 400, data, message: null }),
  }
}

function verificationRecord(overrides = {}) {
  return {
    id: 'ver-1',
    leadId: 'lead-1',
    email: 'John.Doe@Example.com',
    normalizedEmail: 'john.doe@example.com',
    domain: 'example.com',
    syntaxValid: true,
    domainValid: true,
    hasMxRecords: true,
    isDisposable: false,
    isRoleBased: false,
    rolePattern: null,
    mailboxExistence: 'UNKNOWN',
    status: 'DOMAIN_HAS_MX',
    confidence: 'TECHNICAL_ONLY',
    explanation:
      'The domain publishes MX records. This does not prove that the specific mailbox exists.',
    mxHost: 'mx.example.com',
    dnsErrorCode: null,
    checkedAt: now,
    ...overrides,
  }
}

function verificationJob(overrides = {}) {
  return {
    id: 'job-1',
    status: 'COMPLETED',
    totalRecords: 2,
    processedRecords: 2,
    validSyntaxCount: 2,
    mxCount: 1,
    invalidCount: 1,
    unknownCount: 0,
    failedCount: 0,
    errorMessage: null,
    errorSummary: null,
    createdAt: now,
    startedAt: now,
    completedAt: now,
    ...overrides,
  }
}

const summary = {
  totalChecked: 2,
  syntaxValidCount: 2,
  mxCount: 1,
  invalidCount: 1,
  unknownCount: 0,
  disposableCount: 0,
  roleBasedCount: 0,
  leadsWithEmail: 3,
  lastCheckedAt: now,
  statusBreakdown: { DOMAIN_HAS_MX: 1, INVALID_SYNTAX: 1 },
  mailboxExistence: 'UNKNOWN',
  confidence: 'TECHNICAL_ONLY',
  disposableList: { license: 'CC0-1.0', available: true, domainCount: 10487 },
}

let historyItems = []
let latestRecord = null
let job = verificationJob()
let jobsList = []
let verifyPayload = null
let bulkPayload = null
let cancelCalls = 0
let retryCalls = 0

const leads = [
  { id: 'lead-1', companyName: 'Acme Dental', firstName: null, lastName: null, email: 'john@example.com', status: 'NEW', source: 'MANUAL' },
  { id: 'lead-2', companyName: 'Beta Ltd', firstName: null, lastName: null, email: '', status: 'NEW', source: 'MANUAL' },
]

function mockApi() {
  global.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url)
    const method = (options.method || 'GET').toUpperCase()

    if (path.includes('/api/v1/auth/csrf')) return jsonResponse({ csrfToken: 'test-csrf' })
    if (path.includes('/api/v1/auth/refresh')) return jsonResponse({ accessToken: 'test-access', user: mockUser })
    if (path.includes('/api/v1/organizations')) {
      return jsonResponse([{ id: 'o1', organization: { id: 'o1', name: 'Org' }, role: 'OWNER' }])
    }

    // Single lead verification.
    if (path.match(/\/api\/v1\/leads\/lead-1\/verify-email/)) {
      verifyPayload = JSON.parse(options.body)
      return jsonResponse({ jobId: job.id, status: job.status, leadId: 'lead-1', totalRecords: 1 }, 201)
    }
    if (path.includes('/api/v1/leads/lead-1/verifications')) {
      const url = new URL(path, 'http://localhost')
      const statusFilter = url.searchParams.get('status')
      const filtered = statusFilter
        ? historyItems.filter((item) => item.status === statusFilter)
        : historyItems
      return jsonResponse({
        items: filtered,
        total: filtered.length,
        latest: latestRecord,
        originalEmail: 'John.Doe@Example.com',
        mailboxExistence: 'UNKNOWN',
        confidence: 'TECHNICAL_ONLY',
      })
    }
    if (path.match(/\/api\/v1\/leads\/lead-1\/notes/)) return jsonResponse([])
    if (path.match(/\/api\/v1\/leads\/lead-1(\?|$)/)) {
      return jsonResponse({
        lead: {
          id: 'lead-1',
          companyName: 'Acme Dental',
          firstName: null,
          lastName: null,
          email: 'John.Doe@Example.com',
          status: 'NEW',
          source: 'MANUAL',
          owner: null,
        },
      })
    }
    if (path.match(/\/api\/v1\/leads\/lead-2(\?|$)/)) {
      return jsonResponse({
        lead: {
          id: 'lead-2',
          companyName: 'Beta Ltd',
          firstName: null,
          lastName: null,
          email: '',
          status: 'NEW',
          source: 'MANUAL',
          owner: null,
        },
      })
    }
    if (path.match(/\/api\/v1\/leads(\?|$)/) && method === 'GET') {
      return jsonResponse({
        items: leads,
        pagination: { page: 1, limit: 20, total: leads.length, totalPages: 1 },
      })
    }

    if (path.includes('/api/v1/verification/summary')) return jsonResponse(summary)
    if (path.match(/\/api\/v1\/verification\/jobs\/job-1\/cancel/)) {
      cancelCalls += 1
      return jsonResponse({ cancelled: true, job: { ...job, status: 'CANCELLED' } })
    }
    if (path.match(/\/api\/v1\/verification\/jobs\/job-1\/retry/)) {
      retryCalls += 1
      return jsonResponse({ jobId: 'job-2', status: 'QUEUED', totalRecords: 1, sourceJobId: 'job-1' }, 201)
    }
    if (path.includes('/api/v1/verification/jobs/job-1')) {
      return jsonResponse({ job, items: historyItems })
    }
    if (path.match(/\/api\/v1\/verification\/jobs(\?|$)/) && method === 'GET') {
      return jsonResponse({ items: jobsList })
    }
    if (path.includes('/api/v1/verification/bulk')) {
      bulkPayload = JSON.parse(options.body)
      return jsonResponse({ jobId: 'job-1', status: job.status, totalRecords: bulkPayload.leadIds.length }, 201)
    }

    return {
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ success: false, message: 'not found', data: null }),
    }
  })
}

beforeEach(() => {
  historyItems = []
  latestRecord = null
  job = verificationJob()
  jobsList = [verificationJob()]
  verifyPayload = null
  bulkPayload = null
  cancelCalls = 0
  retryCalls = 0
  mockApi()
})

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('lead verification tab', () => {
  it('shows an honest empty state and never claims the mailbox exists', async () => {
    renderApp('/leads/lead-1?tab=verification')

    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Dental' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Email verification' })).toBeInTheDocument()
    expect(screen.getByText(/No email check has been stored/)).toBeInTheDocument()
    expect(screen.getByText(/never confirms that a mailbox exists/i)).toBeInTheDocument()
    expect(screen.queryByText(/^verified$/i)).not.toBeInTheDocument()
  })

  it('runs a check and renders the persisted result with every independent signal', async () => {
    historyItems = [verificationRecord()]
    latestRecord = verificationRecord()

    renderApp('/leads/lead-1?tab=verification')
    await screen.findByRole('heading', { name: 'Email verification' })

    await userEvent.setup().click(within(screen.getByLabelText('Email verification details')).getByRole('button', { name: 'Check again' }))

    await waitFor(() => expect(verifyPayload).not.toBeNull())
    expect(verifyPayload).toMatchObject({ organizationId: 'o1' })
    expect((await screen.findAllByText('Domain has MX')).length).toBeGreaterThan(0)
    expect(screen.getByText('John.Doe@Example.com')).toBeInTheDocument()
    expect(screen.getAllByText('john.doe@example.com').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Mailbox existence: Unknown/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/Technical checks only/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/does not prove/i).length).toBeGreaterThan(0)
    expect(screen.queryByText(/^verified$/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/deliverable/i)).not.toBeInTheDocument()
  })

  it('filters stored history by technical status', async () => {
    historyItems = [
      verificationRecord(),
      verificationRecord({
        id: 'ver-2',
        email: 'bad',
        normalizedEmail: 'bad',
        syntaxValid: false,
        domainValid: false,
        hasMxRecords: false,
        status: 'INVALID_SYNTAX',
        explanation: 'The address does not have a valid email shape.',
      }),
    ]
    latestRecord = historyItems[1]

    renderApp('/leads/lead-1?tab=verification')
    await screen.findByRole('heading', { name: 'Email verification' })

    expect((await screen.findAllByText('Invalid syntax')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Domain has MX').length).toBeGreaterThan(0)

    await userEvent.setup().selectOptions(screen.getByLabelText('Filter by result'), 'INVALID_SYNTAX')

    await waitFor(() => expect(screen.getByText('Showing 1 of 1')).toBeInTheDocument())
    expect(screen.getAllByText('Invalid syntax').length).toBeGreaterThan(0)
  })
})

describe('bulk verification from the leads table', () => {
  it('selects leads, confirms the dialog and shows persisted job progress', async () => {
    renderApp('/leads')

    expect(await screen.findByRole('heading', { level: 1, name: 'Leads' })).toBeInTheDocument()
    expect(await screen.findByText('Acme Dental')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByLabelText('Select Acme Dental'))
    await userEvent.setup().click(screen.getByLabelText('Select Beta Ltd'))

    expect(screen.getByLabelText('Bulk actions')).toHaveTextContent('2 leads selected')

    await userEvent.setup().click(screen.getByRole('button', { name: 'Verify emails' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('heading', { name: 'Verify selected emails' })).toBeInTheDocument()
    expect(dialog).toHaveTextContent('1 selected lead has no email')

    await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Verify 2 leads' }))

    await waitFor(() => expect(bulkPayload).not.toBeNull())
    expect(bulkPayload).toMatchObject({ organizationId: 'o1', leadIds: ['lead-1', 'lead-2'] })
    expect(await screen.findByText(/Verification finished/)).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByRole('link', { name: /Open this job/ })).toHaveAttribute(
      'href',
      '/verification?jobId=job-1',
    )
  })
})

describe('verification workspace', () => {
  it('separates syntax, MX, invalid and unknown counts without a single verified metric', async () => {
    renderApp('/verification')

    expect(await screen.findByRole('heading', { level: 1, name: 'Email verification' })).toBeInTheDocument()
    expect(await screen.findByText('Verification overview')).toBeInTheDocument()

    const stats = screen.getByLabelText('Verification summary')
    await waitFor(() =>
      expect(within(stats).getByText('Leads checked').previousSibling).toHaveTextContent('2'),
    )
    expect(within(stats).getByText('Syntax valid').previousSibling).toHaveTextContent('2')
    expect(within(stats).getByText('Domain has MX').previousSibling).toHaveTextContent('1')
    expect(within(stats).getByText('Invalid').previousSibling).toHaveTextContent('1')
    expect(within(stats).getByText('Unknown').previousSibling).toHaveTextContent('0')

    expect(screen.getAllByText(/never confirmed/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { name: /^verified$/i })).not.toBeInTheDocument()
    expect(await screen.findByText(/Verification jobs/)).toBeInTheDocument()
  })

  it('opens a stored job and retries it, creating a new job id', async () => {
    renderApp('/verification?jobId=job-1')

    expect(await screen.findByRole('heading', { name: 'Verification job' })).toBeInTheDocument()
    expect(screen.getByText(/2 of 2 processed/)).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry inconclusive checks' }))
    await waitFor(() => expect(retryCalls).toBe(1))
  })
})

describe('useVerificationJob', () => {
  it('stops polling once a job reaches a terminal status', async () => {
    let calls = 0
    global.fetch = vi.fn(async (url) => {
      const path = String(url)
      if (path.includes('/api/v1/verification/jobs/job-1')) {
        calls += 1
        if (calls >= 2) {
          return jsonResponse({ job: verificationJob({ status: 'COMPLETED' }), items: [] })
        }
        return jsonResponse({
          job: verificationJob({ status: 'RUNNING', completedAt: null, processedRecords: 1 }),
          items: [],
        })
      }
      return jsonResponse({}, 404)
    })

    const { result } = renderHook(() => useVerificationJob('job-1', 'o1', { intervalMs: 5 }))

    await waitFor(() => expect(result.current.job?.status).toBe('COMPLETED'))
    const settledCalls = calls
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(calls).toBe(settledCalls)
  })
})
