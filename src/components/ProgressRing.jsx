import { useId } from 'react'

const SIZE = 112
const STROKE = 9

/** Orange accent ring: completed study blocks over the day's total. */
export default function ProgressRing({ done, total, pct }) {
  const gradientId = `ring-${useId().replace(/:/g, '')}`
  const radius = (SIZE - STROKE) / 2
  const circumference = 2 * Math.PI * radius
  const value = Math.min(100, Math.max(0, pct))
  const offset = circumference * (1 - value / 100)

  return (
    <div
      className="progress-ring"
      role="img"
      aria-label={`${done} of ${total} study blocks complete, ${value}%`}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffe0b8" />
            <stop offset="55%" stopColor="#f7b267" />
            <stop offset="100%" stopColor="#ff8f6b" />
          </linearGradient>
        </defs>
        <circle
          className="ring-track"
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          strokeWidth={STROKE}
        />
        <circle
          className="ring-value"
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
        />
      </svg>
      <span className="ring-center" aria-hidden="true">
        <strong>{value}%</strong>
        <span>
          {done}/{total}
        </span>
      </span>
    </div>
  )
}
