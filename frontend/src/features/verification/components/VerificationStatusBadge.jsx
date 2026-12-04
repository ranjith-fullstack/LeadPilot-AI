import { Badge } from '../../../components/common/Badge'
import { statusMeta } from '../utils/verification'

/**
 * A technical-result badge. It never says "verified" and never uses a success
 * tone, because no check in this module proves mailbox existence.
 */
export function VerificationStatusBadge({ status, className }) {
  const meta = statusMeta(status)
  return (
    <Badge tone={meta.tone} dot className={className} title={meta.detail}>
      {meta.label}
    </Badge>
  )
}

export default VerificationStatusBadge
