import {
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  Gauge,
  Reply,
  Users,
} from 'lucide-react'

const ICONS = {
  qualified: Users,
  pipeline: CircleDollarSign,
  reply: Reply,
  score: Gauge,
}

function Sparkline({ values }) {
  const width = 92
  const height = 32
  const padding = 3
  const max = Math.max(...values)
  const min = Math.min(...values)
  const range = max - min || 1
  const step =
    values.length > 1 ? (width - padding * 2) / (values.length - 1) : 0

  const points = values
    .map((value, index) => {
      const x = padding + index * step
      const y =
        height - padding - ((value - min) / range) * (height - padding * 2)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg
      className="sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <polyline
        points={points}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {values.length > 0 ? (
        <circle
          cx={padding + (values.length - 1) * step}
          cy={
            height -
            padding -
            ((values[values.length - 1] - min) / range) *
              (height - padding * 2)
          }
          r="2.5"
          fill="currentColor"
        />
      ) : null}
    </svg>
  )
}

export function KpiCard({ metric }) {
  const Icon = ICONS[metric.id] || Gauge
  const hasChange = metric.change !== null && metric.change !== undefined
  const TrendIcon = metric.direction === 'down' ? ArrowDownRight : ArrowUpRight
  const sentiment = metric.sentiment || 'neutral'
  const spark = Array.isArray(metric.spark) && metric.spark.length > 0 ? metric.spark : [0, 0]

  return (
    <article className="kpi-card">
      <div className="kpi-card__top">
        <span className="kpi-card__icon" aria-hidden="true">
          <Icon size={17} />
        </span>
        <h3 className="kpi-card__label">{metric.label}</h3>
      </div>

      <div className="kpi-card__main">
        <p className="kpi-card__value">
          {metric.value === null || metric.value === undefined ? 'N/A' : metric.value}
          {metric.suffix ? (
            <span className="kpi-card__suffix">{metric.suffix}</span>
          ) : null}
        </p>
        <Sparkline values={spark} />
      </div>

      <div className="kpi-card__meta">
        {hasChange ? (
          <span className={`kpi-card__delta kpi-card__delta--${sentiment}`}>
            <TrendIcon size={13} aria-hidden="true" />
            {metric.change}%
          </span>
        ) : (
          <span className="kpi-card__delta kpi-card__delta--neutral">—</span>
        )}
        <span className="kpi-card__note">{metric.note}</span>
      </div>
    </article>
  )
}

export default KpiCard
