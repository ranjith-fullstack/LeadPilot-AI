import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderHook } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../app/App'
import { useDiscoveryJob } from '../features/discovery/hooks/useDiscoveryJob'
import { parseCsv, parseManualLines } from '../features/discovery/utils/parseSources'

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

let saved = false
let searchPayload = null
let jobStatus = 'COMPLETED'

function discoveryJob(overrides = {}) {
  return {
    id: 'job-1',
    provider: 'MANUAL',
    status: jobStatus,
    totalResults: 1,
    processedResults: 1,
    savedResults: saved ? 1 : 0,
    failedResults: 0,
    errorMessage: null,
    createdAt: now,
    startedAt: now,
    completedAt: now,
    terminal: jobStatus === 'COMPLETED',
    ...overrides,
  }
}

function discoveryResult() {
  return {
    id: 'r1',
    businessName: 'Acme Dental',
    website: 'https://acme.example.com/',
    domain: 'acme.example.com',
    industry: 'Dental',
    businessCategory: 'Healthcare',
    city: 'Dallas',
    state: 'TX',
    country: 'USA',
    address: '1 Main St',
    publicEmail: 'hello@acme.example.com',
    publicPhone: '+15550100',
    provider: 'MANUAL',
    sourceUrl: 'https://acme.example.com/',
    externalId: 'manual-0',
    duplicateStatus: saved ? 'SAVED' : 'NEW',
    duplicateReason: null,
    duplicateConfidence: 0,
    savedAsLeadId: saved ? 'lead-1' : null,
    discoveredAt: now,
    rawData: { businessName: 'Acme Dental' },
  }
}

beforeEach(() => {
  saved = false
  searchPayload = null
  jobStatus = 'COMPLETED'
  global.fetch = vi.fn(async (url, options = {}) => {
    const path = String(url)
    const method = (options.method || 'GET').toUpperCase()

    if (path.includes('/api/v1/auth/csrf')) return jsonResponse({ csrfToken: 'test-csrf' })
    if (path.includes('/api/v1/auth/refresh')) return jsonResponse({ accessToken: 'test-access', user: mockUser })
    if (path.includes('/api/v1/organizations')) {
      return jsonResponse([{ id: 'o1', organization: { id: 'o1', name: 'Org' }, role: 'OWNER' }])
    }
    if (path.includes('/api/v1/discovery/providers/')) {
      const provider = path.split('/providers/')[1].split('/')[0]
      return jsonResponse({
        provider,
        healthy: provider !== 'OPEN_DATA',
        message: provider === 'OPEN_DATA' ? 'No open data source configured' : 'Provider ready',
      })
    }
    if (path.includes('/api/v1/discovery/providers')) {
      return jsonResponse([
        {
          name: 'MANUAL',
          label: 'Manual entry',
          capabilities: { filters: ['businessName', 'city'], requirements: ['user-supplied business records'] },
        },
        {
          name: 'CSV',
          label: 'User CSV',
          capabilities: { filters: ['file'], requirements: ['user-uploaded CSV'] },
        },
        {
          name: 'WEBSITE',
          label: 'User-provided websites',
          capabilities: { filters: ['url'], requirements: ['user-provided URL'] },
        },
        {
          name: 'OPEN_DATA',
          label: 'Open data',
          capabilities: { filters: [], requirements: ['No configured open data source'] },
        },
      ])
    }
    if (path.includes('/api/v1/discovery/search') && method === 'POST') {
      searchPayload = JSON.parse(options.body)
      return jsonResponse({ jobId: 'job-1', status: 'QUEUED', provider: 'MANUAL' }, 201)
    }
    if (path.includes('/api/v1/discovery/jobs?') || path.endsWith('/api/v1/discovery/jobs')) {
      return jsonResponse({ items: [discoveryJob()], total: 1 })
    }
    if (path.match(/\/api\/v1\/discovery\/jobs\/job-1\/results/)) {
      return jsonResponse({
        items: [discoveryResult()],
        pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
      })
    }
    if (path.match(/\/api\/v1\/discovery\/jobs\/job-1(\?|$)/)) {
      return jsonResponse({ job: discoveryJob() })
    }
    if (path.match(/\/api\/v1\/discovery\/results\/r1\/save-as-lead/)) {
      saved = true
      return jsonResponse({ leadId: 'lead-1', alreadySaved: false, linkedToExisting: false })
    }
    if (path.match(/\/api\/v1\/discovery\/results\/r1/)) {
      return jsonResponse({ result: discoveryResult() })
    }
    return {
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ success: false, message: 'not found', data: null }),
    }
  })
})

function renderApp(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('discovery parsing', () => {
  it('parses manual pipe-separated businesses', () => {
    const rows = parseManualLines('Acme Dental | https://acme.test | Dallas | TX | USA\n\nNorthwind')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ businessName: 'Acme Dental', website: 'https://acme.test', city: 'Dallas' })
    expect(rows[1]).toEqual({ businessName: 'Northwind' })
  })

  it('parses quoted CSV and maps known headers', () => {
    const rows = parseCsv('Company Name,Website,City,Country\n"Acme, Inc",https://acme.test,Dallas,USA\nNorthwind,,Austin,USA')
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ businessName: 'Acme, Inc', website: 'https://acme.test', city: 'Dallas' })
    expect(rows[1]).toMatchObject({ businessName: 'Northwind', city: 'Austin' })
  })
})

describe('discovery page', () => {
  it('creates a manual search and saves a discovered result as a lead', async () => {
    const user = userEvent.setup()
    renderApp('/discovery')

    expect(await screen.findByRole('heading', { level: 1, name: 'Lead Discovery' })).toBeInTheDocument()
    expect((await screen.findAllByText(/Provider ready/)).length).toBeGreaterThan(0)

    const textarea = await screen.findByLabelText('Businesses (one per line)')
    await user.type(textarea, 'Acme Dental | https://acme.example.com | Dallas | USA')
    await user.click(screen.getByRole('button', { name: 'Start discovery' }))

    await waitFor(() => expect(searchPayload).not.toBeNull())
    expect(searchPayload).toMatchObject({ organizationId: 'o1', provider: 'MANUAL' })
    expect(searchPayload.businesses).toHaveLength(1)

    expect(await screen.findByRole('heading', { level: 1, name: 'Job job-1' })).toBeInTheDocument()
    expect(await screen.findByText('Acme Dental')).toBeInTheDocument()
    expect(screen.getByText('hello@acme.example.com')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Save lead' }))
    expect(await screen.findByText(/Lead created from this discovery result/)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Open lead' })).toBeInTheDocument()
  })

  it('shows the failed state and terminal controls on a job page', async () => {
    jobStatus = 'FAILED'
    global.fetch = vi.fn(async (url, options = {}) => {
      const path = String(url)
      const method = (options.method || 'GET').toUpperCase()
      if (path.includes('/api/v1/auth/csrf')) return jsonResponse({ csrfToken: 'test-csrf' })
      if (path.includes('/api/v1/auth/refresh')) return jsonResponse({ accessToken: 'test-access', user: mockUser })
      if (path.includes('/api/v1/organizations')) {
        return jsonResponse([{ id: 'o1', organization: { id: 'o1', name: 'Org' }, role: 'OWNER' }])
      }
      if (path.match(/\/api\/v1\/discovery\/jobs\/job-1\/results/)) {
        return jsonResponse({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } })
      }
      if (path.match(/\/api\/v1\/discovery\/jobs\/job-1(\?|$)/)) {
        return jsonResponse({ job: discoveryJob({ status: 'FAILED', totalResults: 0, processedResults: 0, errorMessage: 'Provider exploded' }) })
      }
      return { ok: false, status: 404, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ message: 'not found' }) }
    })

    renderApp('/discovery/jobs/job-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Job job-1' })).toBeInTheDocument()
    expect(await screen.findByText('Provider exploded')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancel job' })).not.toBeInTheDocument()
  })
})

describe('useDiscoveryJob', () => {
  it('stops polling once the job reaches a terminal status', async () => {
    let calls = 0
    jobStatus = 'RUNNING'
    global.fetch = vi.fn(async (url) => {
      const path = String(url)
      if (path.includes('/api/v1/auth/csrf')) return jsonResponse({ csrfToken: 'test-csrf' })
      if (path.match(/\/api\/v1\/discovery\/jobs\/job-1(\?|$)/)) {
        calls += 1
        if (calls >= 2) return jsonResponse({ job: discoveryJob({ status: 'COMPLETED' }) })
        return jsonResponse({ job: discoveryJob({ status: 'RUNNING', totalResults: 0 }) })
      }
      return { ok: false, status: 404, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ message: 'not found' }) }
    })

    const { result } = renderHook(() => useDiscoveryJob('job-1', 'o1', { intervalMs: 40 }))

    await waitFor(() => expect(result.current.job?.status).toBe('COMPLETED'))
    const callsAtTerminal = calls
    await new Promise((resolve) => setTimeout(resolve, 160))
    expect(calls).toBe(callsAtTerminal)
  })
})
