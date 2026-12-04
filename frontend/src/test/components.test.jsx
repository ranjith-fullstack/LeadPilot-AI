import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import {
  render,
  screen,
  waitFor,
  waitForElementToBeRemoved,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Badge } from '../components/common/Badge'
import { Button } from '../components/common/Button'
import { DataTable } from '../components/common/DataTable'
import { EmptyState } from '../components/common/EmptyState'
import { Input } from '../components/common/Input'
import { Modal } from '../components/common/Modal'
import { ToastProvider, useToast } from '../components/common/Toast'

const columns = [
  { key: 'name', header: 'Name', sortable: true, sortValue: (row) => row.name },
  { key: 'status', header: 'Status' },
]

const rows = [
  { id: '1', name: 'Alpha', status: 'New' },
  { id: '2', name: 'Bravo', status: 'Qualified' },
  { id: '3', name: 'Charlie', status: 'New' },
  { id: '4', name: 'Delta', status: 'Contacted' },
  { id: '5', name: 'Echo', status: 'New' },
  { id: '6', name: 'Foxtrot', status: 'Nurturing' },
  { id: '7', name: 'Golf', status: 'New' },
  { id: '8', name: 'Hotel', status: 'Qualified' },
]

function ModalHarness() {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open dialog
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Test dialog"
        description="A dialog for testing."
        footer={
          <Button variant="secondary" onClick={() => setOpen(false)}>
            Done
          </Button>
        }
      >
        <p>Dialog body content.</p>
      </Modal>
    </div>
  )
}

function ToastHarness({ duration }) {
  const { toast } = useToast()
  return (
    <button
      type="button"
      onClick={() =>
        toast({
          type: 'success',
          title: 'Lead saved',
          description: 'The demo record was updated.',
          duration,
        })
      }
    >
      Show toast
    </button>
  )
}

describe('Button', () => {
  it('renders every visual variant and disabled state', () => {
    const { rerender } = render(<Button variant="primary">Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toHaveClass(
      'btn--primary',
    )

    rerender(<Button variant="danger">Delete</Button>)
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveClass(
      'btn--danger',
    )

    rerender(<Button disabled>Save</Button>)
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('blocks interaction and announces loading', () => {
    render(<Button loading>Saving</Button>)
    const button = screen.getByRole('button', { name: 'Saving' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button.querySelector('.btn__spinner')).toBeInTheDocument()
  })
})

describe('Input', () => {
  it('renders an accessible error message', () => {
    render(
      <Input
        label="Work email"
        defaultValue="not-an-email"
        error="Enter a valid work email"
        hint="This hint is replaced by the error"
      />,
    )

    const input = screen.getByLabelText('Work email')
    const error = screen.getByRole('alert')

    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', error.id)
    expect(error).toHaveTextContent('Enter a valid work email')
    expect(
      screen.queryByText('This hint is replaced by the error'),
    ).not.toBeInTheDocument()
  })

  it('renders helper text when valid', () => {
    render(<Input label="Company" hint="Use the legal company name." />)
    expect(
      screen.getByText('Use the legal company name.'),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Company')).not.toHaveAttribute('aria-invalid')
  })
})

describe('Badge', () => {
  it('renders semantic tones with a status dot', () => {
    render(
      <>
        <Badge tone="success" dot>
          Qualified
        </Badge>
        <Badge tone="danger">Disqualified</Badge>
      </>,
    )
    expect(screen.getByText('Qualified')).toHaveClass('badge--success')
    expect(screen.getByText('Disqualified')).toHaveClass('badge--danger')
  })
})

describe('DataTable', () => {
  it('renders the loading state', () => {
    render(<DataTable columns={columns} rows={[]} loading caption="Leads" />)
    expect(
      screen.getByRole('status', { name: 'Loading table data' }),
    ).toBeInTheDocument()
  })

  it('renders a custom empty state', () => {
    render(
      <DataTable
        columns={columns}
        rows={[]}
        caption="Leads"
        emptyState={
          <EmptyState title="No leads yet" description="Add a lead to begin." />
        }
      />,
    )
    expect(screen.getByText('No leads yet')).toBeInTheDocument()
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument()
  })

  it('paginates rows and updates the visible range', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <DataTable columns={columns} rows={rows} pageSize={5} caption="Leads" />,
    )

    expect(container.querySelector('.data-table__summary')).toHaveTextContent(
      'Showing 1–5 of 8',
    )
    expect(screen.getByText('Alpha')).toBeInTheDocument()
    expect(screen.queryByText('Hotel')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(container.querySelector('.data-table__summary')).toHaveTextContent(
      'Showing 6–8 of 8',
    )
    expect(screen.getByText('Hotel')).toBeInTheDocument()
    expect(screen.queryByText('Alpha')).not.toBeInTheDocument()
  })

  it('sorts through the column header interface', async () => {
    const user = userEvent.setup()
    render(
      <DataTable
        columns={columns}
        rows={[
          { id: 'b', name: 'Bravo', status: 'New' },
          { id: 'a', name: 'Alpha', status: 'New' },
        ]}
        caption="Leads"
        pagination={false}
      />,
    )

    await user.click(screen.getByRole('button', { name: /name/i }))
    const bodyRows = screen.getAllByRole('row').slice(1)
    expect(within(bodyRows[0]).getByText('Alpha')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /name/i }))
    const sortedRows = screen.getAllByRole('row').slice(1)
    expect(within(sortedRows[0]).getByText('Bravo')).toBeInTheDocument()
  })
})

describe('Modal', () => {
  it('opens, traps context, closes on Escape and restores focus', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)

    const trigger = screen.getByRole('button', { name: 'Open dialog' })
    await user.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Test dialog' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(within(dialog).getByText('Dialog body content.')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(
      screen.queryByRole('dialog', { name: 'Test dialog' }),
    ).not.toBeInTheDocument()

    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('closes through the footer action', async () => {
    const user = userEvent.setup()
    render(<ModalHarness />)

    await user.click(screen.getByRole('button', { name: 'Open dialog' }))
    const dialog = screen.getByRole('dialog', { name: 'Test dialog' })
    await user.click(within(dialog).getByRole('button', { name: 'Done' }))

    expect(
      screen.queryByRole('dialog', { name: 'Test dialog' }),
    ).not.toBeInTheDocument()
  })
})

describe('Toast', () => {
  it('can be dismissed manually', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <ToastHarness duration={0} />
      </ToastProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Show toast' }))
    expect(screen.getByText('Lead saved')).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', { name: 'Dismiss notification' }),
    )
    expect(screen.queryByText('Lead saved')).not.toBeInTheDocument()
  })

  it('auto-dismisses after its duration', async () => {
    const user = userEvent.setup()
    render(
      <ToastProvider>
        <ToastHarness duration={40} />
      </ToastProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Show toast' }))
    expect(screen.getByText('Lead saved')).toBeInTheDocument()

    await waitForElementToBeRemoved(() => screen.queryByText('Lead saved'), {
      timeout: 2000,
    })
  })
})
