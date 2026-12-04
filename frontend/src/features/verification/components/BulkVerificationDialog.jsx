import { AlertTriangle, MailCheck } from 'lucide-react'
import { Button } from '../../../components/common/Button'
import { Modal } from '../../../components/common/Modal'
import { leadDisplayName } from '../utils/verification'

/**
 * Confirmation for a bulk verification job. Nothing is sent until the user
 * confirms. The dialog states clearly that this is a technical check and that
 * leads without an email will be reported as failed by the job.
 */
export function BulkVerificationDialog({
  open,
  onClose,
  leads = [],
  onConfirm,
  loading = false,
  error = '',
}) {
  const withEmail = leads.filter((lead) => lead.email && String(lead.email).trim())
  const withoutEmail = leads.length - withEmail.length
  const canConfirm = withEmail.length > 0 && !loading

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title="Verify selected emails"
      description="Syntax, domain format, disposable and role signals, and MX records are checked. Mailbox existence is not confirmed."
      size="md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            leadingIcon={MailCheck}
            loading={loading}
            disabled={!canConfirm}
            onClick={() => onConfirm?.(leads)}
          >
            Verify {leads.length} lead{leads.length === 1 ? '' : 's'}
          </Button>
        </>
      }
    >
      <div className="verification-dialog">
        <p className="type-small">
          A background job will process <strong>{leads.length}</strong> selected lead
          {leads.length === 1 ? '' : 's'} with bounded DNS concurrency. Every result is stored
          separately and the full history is preserved.
        </p>

        {withoutEmail > 0 ? (
          <p className="verification-inline-error" role="status">
            <AlertTriangle size={15} aria-hidden="true" /> {withoutEmail} selected lead
            {withoutEmail === 1 ? ' has' : 's have'} no email. {withoutEmail === 1 ? 'It' : 'They'} will be
            counted as failed by the job instead of being skipped silently.
          </p>
        ) : null}

        {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

        <ul className="verification-dialog__list">
          {leads.slice(0, 40).map((lead) => (
            <li key={lead.id}>
              <span>{leadDisplayName(lead)}</span>
              <code>{lead.email || 'No email'}</code>
            </li>
          ))}
        </ul>
        {leads.length > 40 ? (
          <p className="verification-muted">and {leads.length - 40} more…</p>
        ) : null}

        <p className="verification-disclaimer">
          This module never sends email and never performs SMTP probing. A valid syntax or MX
          record is not proof that a mailbox exists.
        </p>
      </div>
    </Modal>
  )
}

export default BulkVerificationDialog
