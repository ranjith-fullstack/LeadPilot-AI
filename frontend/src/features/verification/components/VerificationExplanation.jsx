import { Info, ShieldQuestion } from 'lucide-react'
import { confidenceLabel, mailboxExistenceLabel } from '../utils/verification'

/**
 * Explains exactly what the result does and does not prove. The mailbox
 * statement is always present and always unknown unless a future, permitted
 * mechanism is added.
 */
export function VerificationExplanation({ explanation, confidence, mailboxExistence }) {
  return (
    <div className="verification-explanation">
      <div className="verification-explanation__head">
        <Info size={15} aria-hidden="true" />
        <strong>What this result means</strong>
      </div>
      <p>{explanation || 'No explanation was recorded for this check.'}</p>
      <div className="verification-explanation__limits">
        <span>
          <ShieldQuestion size={14} aria-hidden="true" />
          Mailbox existence: {mailboxExistenceLabel(mailboxExistence)}
        </span>
        <span>Confidence: {confidenceLabel(confidence)}</span>
      </div>
    </div>
  )
}

export default VerificationExplanation
