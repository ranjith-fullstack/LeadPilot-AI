import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../app/App'
import { useEnrichmentJob } from '../features/enrichment/hooks/useEnrichmentJob'

const mockUser = {
  id: 'u1',
  firstName: 'Alex',
  lastName: 'Morgan',
  email: 'alex@example.com',
  status: 'ACTIVE',
  emailVerified: true,
}

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => ({ success: status < 400, data, message: null }),
  }
}

const now = new Date('2026-12-01T10:00:00.000Z').toISOString()

let suggestions = []
let historyItems = []
let leadIndustry = 'Manufacturing'
let acceptedPayload = null
let bulkPayload = null
let startPayload = null
let jobStatus = 'COMPLETED'
let jobId = 'job-1'

function suggestionRecord(overrides = {}) {
  return {
    id: 'rec-industry',
    fieldName: 'industry',
    oldValue: 'Manufacturing',
    newValue: 'Dental services',
    sourceUrl: 'https://acme.example.com/',
    sourceType: 'WEBSITE_METADATA',
    confidence: 0.9,
    verificationStatus: 'PENDING',
    collectedAt: now,
    ...overrides,
  }
}

function enrichmentJob(overrides = {}) {
  return {
    id: jobId,
    status: jobStatus,
    sourceUrl: 'https://acme.example.com/',
    requestedFields: ['WEBSITE_METADATA', 'COMPANY_DESCRIPTION', 'PUBLIC_CONTACT'],
    startedAt: now,
    completedAt: jobStatus === 'COMPLETED' ? now : null,
    errorCode: jobStatus === 'FAILED' ? 'TIMEOUT' : null,
    errorMessage: jobStatus === 'FAILED' ? 'Request timed out' : null,
    createdAt: now,
    ...overrides,
  }
}

const snapshot = {
  id: 'snap-1',
  website: 'https://acme.example.com/',
  httpStatus: 200,
  websiteAvailable: true,
  pageTitle: 'Acme Dental',
  metaDescription: 'Family dental clinic in Leeds.',
  canonicalUrl: 'https://acme.example.com/',
  contactPageUrl: 'https://acme.example.com/contact-us',
  language: 'en-GB',
  robotsStatus: 'ALLOWED',
  sitemapAvailable: true,
  contactPageAvailable: true,
  checkedAt: now,
  errorMessage: null,
}

function mockApi() {
  global.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url)
    const method = (options.method || 'GET').toUpperCase()

    if (path.includes('/api/v1/auth/csrf')) return jsonResponse({ csrfToken: 'test-csrf' })
    if (path.includes('/api/v1/auth/refresh')) return jsonResponse({ accessToken: 'test-access', user: mockUser })
    if (path.includes('/api/v1/organizations')) {
      return jsonResponse([{ id: 'o1', organization: { id: 'o1', name: 'Org' }, role: 'OWNER' }])
    }

    if (path.includes('/api/v1/leads/lead-1/enrichment/history')) {
      return jsonResponse({
        items: historyItems,
        jobs: [enrichmentJob()],
        snapshot,
        populationPolicy: 'ALL_SUGGESTIONS_MANUAL',
      })
    }
    if (path.includes('/api/v1/leads/lead-1/enrichment/suggestions')) {
      return jsonResponse({ items: suggestions, populationPolicy: 'ALL_SUGGESTIONS_MANUAL' })
    }
    if (path.match(/\/api\/v1\/leads\/lead-1\/enrichment$/)) {
      startPayload = JSON.parse(options.body)
      return jsonResponse({ jobId: 'job-1', status: 'QUEUED', leadId: 'lead-1' }, 201)
    }
    if (path.includes('/api/v1/enrichment/jobs/job-1')) {
      return jsonResponse({ job: enrichmentJob() })
    }
    if (path.match(/\/api\/v1\/enrichment\/records\/rec-1\/accept/)) {
      acceptedPayload = { path, method }
      suggestions = suggestions.filter((item) => item.id !== 'rec-1')
      historyItems = [
        { ...suggestionRecord({ id: 'rec-1', fieldName: 'websiteTitle', newValue: 'Acme Dental', oldValue: null }), verificationStatus: 'ACCEPTED', acceptedAt: now, acceptedBy: { firstName: 'Alex', lastName: 'Morgan' } },
        ...historyItems,
      ]
      return jsonResponse({ record: { id: 'rec-1', verificationStatus: 'ACCEPTED' }, lead: {} })
    }
    if (path.match(/\/api\/v1\/enrichment\/records\/rec-1\/reject/)) {
      suggestions = suggestions.filter((item) => item.id !== 'rec-1')
      historyItems = [
        { ...suggestionRecord({ id: 'rec-1', fieldName: 'email', newValue: 'hello@acme.example.com', oldValue: null }), verificationStatus: 'REJECTED' },
        ...historyItems,
      ]
      return jsonResponse({ record: { id: 'rec-1', verificationStatus: 'REJECTED' } })
    }
    if (path.includes('/api/v1/enrichment/records/bulk-accept')) {
      bulkPayload = JSON.parse(options.body)
      suggestions = []
      return jsonResponse({ accepted: bulkPayload.recordIds.length, failed: 0, results: [] })
    }
    if (path.match(/\/api\/v1\/leads\/lead-1\/notes/)) return jsonResponse([])
    if (path.match(/\/api\/v1\/leads\/lead-1(\?|$)/)) {
      return jsonResponse({
        lead: {
          id: 'lead-1',
          companyName: 'Acme Dental',
          firstName: null,
          lastName: null,
          fullName: null,
          website: 'https://acme.example.com',
          domain: 'acme.example.com',
          industry: leadIndustry,
          status: 'NEW',
          source: 'MANUAL',
          owner: null,
        },
      })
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
  suggestions = []
  historyItems = []
  leadIndustry = 'Manufacturing'
  acceptedPayload = null
  bulkPayload = null
  startPayload = null
  jobStatus = 'COMPLETED'
  jobId = 'job-1'
  mockApi()
})

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('lead enrichment tab', () => {
  it('shows website intelligence and suggestions with provenance, then accepts a field', async () => {
    suggestions = [
      suggestionRecord({ id: 'rec-1', fieldName: 'websiteTitle', oldValue: null, newValue: 'Acme Dental', confidence: 0.95 }),
    ]

    renderApp('/leads/lead-1?tab=enrichment')

    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Dental' })).toBeInTheDocument()
    expect(await screen.findByText('Website intelligence')).toBeInTheDocument()
    expect(screen.getByText('Reachable')).toBeInTheDocument()
    expect(screen.getByText('ALLOWED')).toBeInTheDocument()
    expect((await screen.findAllByText('Acme Dental')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('Website metadata').length).toBeGreaterThan(0)
    expect(screen.getByText(/Confidence 95%/)).toBeInTheDocument()
    expect(screen.getByText('Empty')).toBeInTheDocument()
    expect(screen.getAllByText('acme.example.com').length).toBeGreaterThan(0)

    const card = screen.getByRole('article')
    await userEvent.setup().click(within(card).getByRole('button', { name: 'Accept' }))

    await waitFor(() => expect(acceptedPayload).not.toBeNull())
    expect(await screen.findByText(/was accepted and the lead was updated/)).toBeInTheDocument()
    expect(await screen.findByText(/Accepted fields/)).toBeInTheDocument()
  })

  it('bulk accepts selected suggestions', async () => {
    suggestions = [
      suggestionRecord({ id: 'a1', fieldName: 'websiteTitle', oldValue: null }),
      suggestionRecord({ id: 'a2', fieldName: 'metaDescription', oldValue: null, newValue: 'Family dental clinic' }),
    ]

    renderApp('/leads/lead-1?tab=enrichment')
    await screen.findByText('Suggested changes')

    const selectAll = await screen.findByLabelText('Select all pending suggestions')
    await userEvent.setup().click(selectAll)
    expect(screen.getByText('2 of 2 selected')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: 'Accept selected' }))

    await waitFor(() => expect(bulkPayload).not.toBeNull())
    expect(bulkPayload).toMatchObject({ organizationId: 'o1' })
    expect(bulkPayload.recordIds).toEqual(expect.arrayContaining(['a1', 'a2']))
    expect(await screen.findByText(/2 suggestions accepted/)).toBeInTheDocument()
  })

  it('starts enrichment and shows the completed job', async () => {
    renderApp('/leads/lead-1?tab=enrichment')
    await screen.findByRole('heading', { name: 'Enrich company' })

    await userEvent.setup().click(screen.getByRole('button', { name: 'Enrich company' }))

    await waitFor(() => expect(startPayload).not.toBeNull())
    expect(startPayload).toMatchObject({
      organizationId: 'o1',
      website: 'https://acme.example.com',
      fields: ['WEBSITE_METADATA', 'COMPANY_DESCRIPTION', 'PUBLIC_CONTACT'],
    })
    expect(await screen.findByText(/Enrichment finished/)).toBeInTheDocument()
  })

  it('shows a retry affordance when the job failed', async () => {
    jobStatus = 'FAILED'
    renderApp('/leads/lead-1?tab=enrichment')

    await screen.findByRole('heading', { name: 'Enrich company' })
    await userEvent.setup().click(screen.getByRole('button', { name: 'Enrich company' }))

    expect(await screen.findByText('Request timed out')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeInTheDocument()
  })
})

describe('useEnrichmentJob', () => {
  it('stops polling at a terminal status', async () => {
    let calls = 0
    jobStatus = 'RUNNING'
    global.fetch = vi.fn(async (url) => {
      const path = String(url)
      if (path.includes('/api/v1/auth/csrf')) return jsonResponse({ csrfToken: 'test-csrf' })
      if (path.includes('/api/v1/enrichment/jobs/job-1')) {
        calls += 1
        if (calls >= 2) return jsonResponse({ job: enrichmentJob({ status: 'COMPLETED' }) })
        return jsonResponse({ job: enrichmentJob({ status: 'RUNNING', completedAt: null }) })
      }
      return jsonResponse({}, 404)
    })

    const { result } = renderHook(() => useEnrichmentJob('job-1', 'o1', { intervalMs: 40 }))
    await waitFor(() => expect(result.current.job?.status).toBe('COMPLETED'))

    const callsAtTerminal = calls
    await new Promise((resolve) => setTimeout(resolve, 160))
    expect(calls).toBe(callsAtTerminal)
  })
})
