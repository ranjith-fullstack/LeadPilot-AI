import { formatNumber } from '../data/demoData'

const COLORS = [
  'var(--color-chart-1)',
  'var(--color-chart-2)',
  'var(--color-chart-3)',
  'var(--color-chart-4)',
  'var(--color-chart-5)',
]

export function LeadSourceChart({ sources, total }) {
  let cursor = 0
  const segments = sources.map((source, index) => {
    const start = cursor
    cursor += source.value
    return { ...source, start, end: cursor, color: COLORS[index % COLORS.length] }
  })

  const gradient = segments
    .map(
      (segment) =>
        `${segment.color} ${segment.start}% ${segment.end}%`,
    )
    .join(', ')

  return (
    <figure className="source-chart">
      <div
        className="donut"
        style={{ backgroundImage: `conic-gradient(${gradient})` }}
        role="img"
        aria-label={`Lead sources: ${segments
          .map((segment) => `${segment.label} ${segment.value} percent`)
          .join(', ')}`}
      >
        <div className="donut__hole">
          <span className="donut__value">{formatNumber(total)}</span>
          <span className="donut__label">leads</span>
        </div>
      </div>

      <figcaption className="source-chart__caption">
        <ul className="source-legend">
          {segments.map((segment) => (
            <li className="source-legend__item" key={segment.id}>
              <span
                className="source-legend__dot"
                style={{ backgroundColor: segment.color }}
                aria-hidden="true"
              />
              <span className="source-legend__label">{segment.label}</span>
              <span className="source-legend__value">{segment.value}%</span>
            </li>
          ))}
        </ul>
        <p className="chart__caption">Illustrative demo data</p>
      </figcaption>
    </figure>
  )
}

export default LeadSourceChart
