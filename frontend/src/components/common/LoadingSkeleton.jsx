import { cx } from '../../utils/cx'

/**
 * Shimmer placeholder. Use `lines` for paragraph blocks or a single custom
 * bar. Dimensions accept any CSS length.
 */
export function LoadingSkeleton({
  width = '100%',
  height = 14,
  radius = 6,
  lines = 1,
  gap = 8,
  className,
  circle = false,
  label,
}) {
  const style = {
    '--skeleton-width': typeof width === 'number' ? `${width}px` : width,
    '--skeleton-height': circle ? width : typeof height === 'number' ? `${height}px` : height,
    '--skeleton-radius': circle ? '50%' : typeof radius === 'number' ? `${radius}px` : radius,
    '--skeleton-gap': typeof gap === 'number' ? `${gap}px` : gap,
  }

  if (lines > 1) {
    return (
      <span
        className={cx('skeleton-lines', className)}
        style={style}
        role={label ? 'status' : undefined}
        aria-label={label || undefined}
      >
        {Array.from({ length: lines }, (_, index) => (
          <span
            key={index}
            className="skeleton"
            aria-hidden="true"
            style={{
              width: index === lines - 1 ? '72%' : '100%',
              height: style['--skeleton-height'],
              borderRadius: style['--skeleton-radius'],
            }}
          />
        ))}
      </span>
    )
  }

  return (
    <span
      className={cx('skeleton', className)}
      style={style}
      role={label ? 'status' : undefined}
      aria-label={label || undefined}
    />
  )
}

export default LoadingSkeleton
