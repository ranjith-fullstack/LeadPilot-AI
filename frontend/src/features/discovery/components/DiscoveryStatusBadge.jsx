import { Badge } from '../../../components/common/Badge'

const STATUS_META = {
  QUEUED: { label: 'Queued', tone: 'info' },
  RUNNING: { label: 'Running', tone: 'brand' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  PARTIALLY_COMPLETED: { label: 'Partially completed', tone: 'warning' },
  FAILED: { label: 'Failed', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
}

export function DiscoveryStatusBadge({ status }) {
  const meta = STATUS_META[status] || { label: status || 'Unknown', tone: 'neutral' }
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}

export default DiscoveryStatusBadge
