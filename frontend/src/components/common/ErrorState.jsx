import { AlertCircle, RotateCw } from 'lucide-react'
import { Button } from './Button'
import { cx } from '../../utils/cx'

export function ErrorState({
  title = 'Something went wrong',
  description = 'We could not load this section. Please try again.',
  onRetry,
  retryLabel = 'Try again',
  action,
  className,
}) {
  return (
    <div className={cx('error-state', className)} role="alert">
      <span className="error-state__icon" aria-hidden="true">
        <AlertCircle size={22} />
      </span>
      <h3 className="error-state__title">{title}</h3>
      <p className="error-state__description">{description}</p>
      {action ||
        (onRetry ? (
          <Button
            variant="outline"
            size="sm"
            leadingIcon={RotateCw}
            onClick={onRetry}
          >
            {retryLabel}
          </Button>
        ) : null)}
    </div>
  )
}

export default ErrorState
