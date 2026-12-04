import { useId } from 'react'

/**
 * LeadPilot mark: an upward "flight path" chevron inside a rounded tile,
 * finished with an amber waypoint. The wordmark is set beside it in the
 * sidebar, so the mark itself is decorative there.
 */
export function LogoMark({ size = 32, className, title }) {
  const gradientId = useId()

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      role={title ? 'img' : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : 'true'}
      focusable="false"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="4"
          y1="2"
          x2="28"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#7A83FF" />
          <stop offset="1" stopColor="#3B44D0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9.5" fill={`url(#${gradientId})`} />
      <path
        d="M8.25 22.6 16 8.2l7.75 14.4-7.75-4.4-7.75 4.4Z"
        fill="white"
        fillOpacity="0.96"
      />
      <path
        d="M16 8.2v10"
        stroke="#3B44D0"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeOpacity="0.55"
      />
      <circle cx="24.4" cy="23.4" r="2.2" fill="#F6B545" />
    </svg>
  )
}

export default LogoMark
