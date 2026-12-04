import { describe, expect, it, vi, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../app/App'

const mockUser = {
  id: 'u1',
  firstName: 'Alex',
  lastName: 'Morgan',
  email: 'alex@example.com',
  status: 'ACTIVE',
  emailVerified: true,
}

beforeEach(() => {
  global.fetch = vi.fn(async (url, options) => {
    const path = String(url)
    if (path.includes('/api/v1/auth/csrf')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: { csrfToken: 'test-csrf' } }),
      }
    }
    if (path.includes('/api/v1/auth/refresh')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: { accessToken: 'test-access', user: mockUser },
        }),
      }
    }
    if (path.includes('/api/v1/dashboard')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ success: true, data: {} }),
      }
    }
    if (path.includes('/api/v1/organizations')) {
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          success: true,
          data: [{ id: 'o1', organization: { id: 'o1', name: 'Org' }, role: 'OWNER' }],
        }),
      }
    }
    return {
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ success: false, message: 'not found' }),
    }
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

const ROUTES = [
  { path: '/', heading: 'Good morning, Alex' },
  { path: '/leads', heading: 'Leads' },
  { path: '/discovery', heading: 'Lead Discovery' },
  { path: '/discovery/jobs', heading: 'Discovery jobs' },
  { path: '/enrichment', heading: 'Company enrichment' },
  { path: '/scoring', heading: 'AI lead scoring' },
  { path: '/pipeline', heading: 'Sales pipeline' },
  { path: '/campaigns', heading: 'Campaign management' },
  { path: '/email-studio', heading: 'AI Email Studio' },
  { path: '/automations', heading: 'Automations' },
  { path: '/assistant', heading: 'AI Assistant' },
  { path: '/analytics', heading: 'Analytics' },
  { path: '/settings', heading: 'Settings' },
]

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('application shell', () => {
  it.each(ROUTES)('loads the $path route', async ({ path, heading }) => {
    renderApp(path)
    expect(
      await screen.findByRole('heading', { level: 1, name: heading }),
    ).toBeInTheDocument()
  })

  it('renders the not-found page for unknown routes', async () => {
    renderApp('/this-page-does-not-exist')
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: /this route drifted off course/i,
      }),
    ).toBeInTheDocument()
    expect(await screen.findByText('/this-page-does-not-exist')).toBeInTheDocument()
  })

  it('does not emit console errors while rendering the dashboard', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderApp('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Good morning, Alex' }),
    ).toBeInTheDocument()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('renders the live dashboard for authenticated users', async () => {
    renderApp('/')
    expect(
      await screen.findByRole('heading', { level: 1, name: /Good morning/ }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: /Recent leads/i })).toBeInTheDocument()
  })
})

describe('sidebar', () => {
  it('collapses and expands, persisting the preference', async () => {
    const user = userEvent.setup()
    const { container } = renderApp('/')
    const collapseBtn = await screen.findByRole('button', { name: 'Collapse sidebar' })
    const shell = container.querySelector('.app-shell')

    expect(shell).toHaveAttribute('data-collapsed', 'false')

    await user.click(collapseBtn)
    expect(shell).toHaveAttribute('data-collapsed', 'true')
    expect(window.localStorage.getItem('leadpilot:sidebar-collapsed')).toBe(
      'true',
    )

    const expandBtn = await screen.findByRole('button', { name: 'Expand sidebar' })
    await user.click(expandBtn)
    expect(shell).toHaveAttribute('data-collapsed', 'false')
    expect(window.localStorage.getItem('leadpilot:sidebar-collapsed')).toBe(
      'false',
    )
  })

  it('closes the mobile drawer after navigating', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Open navigation' }))
    const drawer = await screen.findByRole('dialog', { name: 'Main navigation' })
    expect(drawer).toBeInTheDocument()

    await user.click(within(drawer).getByRole('link', { name: 'Leads' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Leads' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: 'Main navigation' }),
    ).not.toBeInTheDocument()
  })

  it('closes the mobile drawer with Escape', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Open navigation' }))
    expect(
      await screen.findByRole('dialog', { name: 'Main navigation' }),
    ).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('dialog', { name: 'Main navigation' }),
    ).not.toBeInTheDocument()
  })
})

describe('theme switching', () => {
  it('applies and persists dark mode', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: /^theme:/i }))
    await user.click(await screen.findByRole('menuitem', { name: /^dark/i }))

    await waitFor(() => {
      expect(document.documentElement).toHaveAttribute('data-theme', 'dark')
    })
    expect(window.localStorage.getItem('leadpilot:theme')).toBe('dark')
    expect(
      screen.getByRole('button', { name: 'Theme: Dark' }),
    ).toBeInTheDocument()
  })

  it('exposes all three theme modes', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: /^theme:/i }))
    expect(await screen.findAllByRole('menuitem')).toHaveLength(3)
    expect(screen.getByRole('menuitem', { name: /^light/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /^dark/i })).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: /^system/i }),
    ).toBeInTheDocument()
  })
})

describe('dialogs', () => {
  it('opens and closes the keyboard shortcuts modal', async () => {
    const user = userEvent.setup()
    renderApp('/')

    await user.click(await screen.findByRole('button', { name: 'Help' }))
    await user.click(
      await screen.findByRole('menuitem', { name: /keyboard shortcuts/i }),
    )

    expect(
      await screen.findByRole('dialog', { name: 'Keyboard shortcuts' }),
    ).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Keyboard shortcuts' }),
      ).not.toBeInTheDocument(),
    )
  })

  it('shows the live dashboard KPI grid', async () => {
    renderApp('/')
    expect(await screen.findByText(/Total leads/i)).toBeInTheDocument()
  })
})

describe('global search', () => {
  it('shows an honest unconnected state', async () => {
    const user = userEvent.setup()
    renderApp('/')

    const search = await screen.findByRole('searchbox', {
      name: /search across the workspace/i,
    })
    await user.click(search)

    expect(await screen.findByText(/search is not connected yet/i)).toBeInTheDocument()
    expect(screen.queryByText(/results for/i)).not.toBeInTheDocument()
  })
})
