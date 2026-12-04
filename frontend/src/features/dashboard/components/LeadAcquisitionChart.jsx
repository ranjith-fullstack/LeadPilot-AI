import { useId } from 'react'

function buildPath(values, xScale, yScale) {
  return values
    .map(
      (value, index) =>
        `${index === 0 ? 'M' : 'L'} ${xScale(index).toFixed(1)} ${yScale(value).toFixed(1)}`,
    )
    .join(' ')
}

export function LeadAcquisitionChart({ data }) {
  const rawId = useId()
  const gradientId = `acquisition-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`

  const width = 720
  const height = 280
  const padding = { top: 18, right: 18, bottom: 38, left: 38 }
  const innerWidth = width - padding.left - padding.right
  const innerHeight = height - padding.top - padding.bottom
  const pointCount = data.labels.length
  const maxValue = Math.max(...data.newLeads, ...data.qualified, 1)
  const axisMax = Math.ceil(maxValue / 25) * 25 || 25
  const bottom = padding.top + innerHeight

  const xScale = (index) =>
    pointCount > 1
      ? padding.left + (index / (pointCount - 1)) * innerWidth
      : padding.left + innerWidth / 2
  const yScale = (value) =>
    padding.top + innerHeight - (value / axisMax) * innerHeight

  const newPath = buildPath(data.newLeads, xScale, yScale)
  const qualifiedPath = buildPath(data.qualified, xScale, yScale)
  const areaPath = `${newPath} L ${xScale(pointCount - 1)} ${bottom} L ${xScale(0)} ${bottom} Z`
  const ticks = [0, 0.25, 0.5, 0.75, 1]

  const totalNew = data.newLeads.reduce((sum, value) => sum + value, 0)
  const totalQualified = data.qualified.reduce((sum, value) => sum + value, 0)

  return (
    <figure className="chart">
      <div className="chart__legend" aria-hidden="true">
        <span className="chart-legend">
          <span className="chart-legend__dot chart-legend__dot--primary" />
          New leads
        </span>
        <span className="chart-legend">
          <span className="chart-legend__dot chart-legend__dot--secondary" />
          Qualified
        </span>
      </div>

      <svg
        className="chart__svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby={`acquisition-title-${gradientId} acquisition-desc-${gradientId}`}
      >
        <title id={`acquisition-title-${gradientId}`}>
          Demo lead acquisition trend
        </title>
        <desc id={`acquisition-desc-${gradientId}`}>
          Illustrative demo data showing {totalNew} new leads and{' '}
          {totalQualified} qualified leads across the selected period.
        </desc>

        <defs>
          <linearGradient
            id={gradientId}
            x1="0"
            y1="0"
            x2="0"
            y2="1"
          >
            <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity="0.18" />
            <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {ticks.map((tick) => {
          const y = padding.top + innerHeight - tick * innerHeight
          const value = Math.round(tick * axisMax)
          return (
            <g key={tick}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                className="chart__grid-line"
              />
              <text
                x={padding.left - 10}
                y={y + 3.5}
                textAnchor="end"
                className="chart__axis-text"
              >
                {value}
              </text>
            </g>
          )
        })}

        <path d={areaPath} fill={`url(#${gradientId})`} />
        <path d={newPath} className="chart__line chart__line--primary" />
        <path d={qualifiedPath} className="chart__line chart__line--secondary" />

        {data.newLeads.map((value, index) => (
          <circle
            key={`new-${data.labels[index]}`}
            cx={xScale(index)}
            cy={yScale(value)}
            r="3"
            className="chart__dot chart__dot--primary"
          >
            <title>{`${data.labels[index]}: ${value} new leads`}</title>
          </circle>
        ))}

        {data.qualified.map((value, index) => (
          <circle
            key={`qualified-${data.labels[index]}`}
            cx={xScale(index)}
            cy={yScale(value)}
            r="2.6"
            className="chart__dot chart__dot--secondary"
          >
            <title>{`${data.labels[index]}: ${value} qualified leads`}</title>
          </circle>
        ))}

        {data.labels.map((label, index) => (
          <text
            key={label}
            x={xScale(index)}
            y={height - 12}
            textAnchor="middle"
            className="chart__axis-text"
          >
            {label}
          </text>
        ))}
      </svg>

      <figcaption className="chart__caption">
        Illustrative demo data · New leads and qualified leads over time
      </figcaption>
    </figure>
  )
}

export default LeadAcquisitionChart
