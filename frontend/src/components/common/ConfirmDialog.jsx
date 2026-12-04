import { AlertTriangle } from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'

/**
 * Standard confirmation dialog. Destructive actions use the danger tone.
 */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title = 'Are you sure?',
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  children,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="confirm-dialog">
        {tone === 'danger' ? (
          <span className="confirm-dialog__icon" aria-hidden="true">
            <AlertTriangle size={20} />
          </span>
        ) : null}
        <div>
          {description ? (
            <p className="type-small">{description}</p>
          ) : null}
          {children}
        </div>
      </div>
    </Modal>
  )
}

export default ConfirmDialog
