import { useEffect, useState } from 'react'
import { Modal } from '../../../components/common/Modal'
import { Button } from '../../../components/common/Button'
import { LoadingSkeleton } from '../../../components/common/LoadingSkeleton'

export function BulkScoringDialog({ open, onClose, leads = [], onConfirm, loading = false, error = '' }) {
  const [useAi, setUseAi] = useState(false)

  useEffect(() => {
    if (open) setUseAi(false)
  }, [open])

  return (
    <Modal open={open} onClose={onClose} title="Score selected leads" size="md">
      <div className="scoring-dialog">
        <p className="scoring-muted">
          {leads.length} lead{leads.length === 1 ? '' : 's'} selected. Scoring uses stored lead, website and
          verification data. AI narration is optional.
        </p>

        <label className="scoring-dialog__option">
          <input
            type="checkbox"
            checked={useAi}
            onChange={(event) => setUseAi(event.target.checked)}
          />
          <span>
            <strong>Use Ollama narration</strong>
            <small>Slower. Falls back to deterministic analysis if Ollama is unavailable.</small>
          </span>
        </label>

        {loading ? <LoadingSkeleton height={60} /> : null}
        {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

        <div className="scoring-dialog__actions">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={loading}
            onClick={() => onConfirm({ useAi })}
          >
            Score {leads.length} lead{leads.length === 1 ? '' : 's'}
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default BulkScoringDialog
