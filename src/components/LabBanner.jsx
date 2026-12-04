import { LAB_SLOT_TYPES } from '../data.js'
import { practicalLabel, slotClockRange, slotMinutes } from '../utils/labs.js'
import { formatCountdown, formatDuration } from '../utils/time.js'

function titleOf(event) {
  return (
    event.slot.title ||
    practicalLabel(event.practical) ||
    LAB_SLOT_TYPES.find((type) => type.id === event.slot.type)?.label ||
    'Lab session'
  )
}

/**
 * The lab twin of the "next session" card: it borrows the existing now-banner
 * design so a lab slot reads as part of the same dashboard, not a second app.
 */
export default function LabBanner({ event, onDone }) {
  const range = slotClockRange(event.slot)
  const duration = formatDuration(slotMinutes(event.slot))
  const type = LAB_SLOT_TYPES.find((entry) => entry.id === event.slot.type)
  const typeLabel = type ? type.label : 'Lab session'
  const kicker =
    event.mode === 'live'
      ? `${typeLabel} in progress`
      : event.mode === 'next'
        ? `Next ${typeLabel.toLowerCase()}`
        : `${typeLabel} ended`

  return (
    <div className={`now-banner lab-banner ${event.lab.tone}${event.mode === 'live' ? ' is-lab-live' : ''}`}>
      <div className="now-main">
        <p className="now-kicker">
          {event.mode === 'live' && <i className="live-dot" aria-hidden="true" />}
          {kicker}
        </p>
        <p className="now-title">
          <span className="lab-banner-tag">{event.lab.short}</span> {titleOf(event)}
        </p>

        <p className="now-meta">
          {range.startLabel}–{range.endLabel} · {duration}
          {event.mode === 'live' ? ` · ${formatDuration(Math.round(event.endsIn / 60))} left` : ''}
        </p>

        {event.mode === 'live' && (
          <div className="now-bar" aria-hidden="true">
            <span style={{ width: `${Math.max(4, Math.round(event.progress * 100))}%` }} />
          </div>
        )}

        {event.mode === 'next' && (
          <p
            className="now-countdown is-solo"
            role="timer"
            aria-label={`Starts in ${formatCountdown(event.startsIn)}`}
          >
            <span>Starts in</span>
            <b>{formatCountdown(event.startsIn)}</b>
          </p>
        )}

        {event.mode === 'recent' && (
          <p className="now-meta lab-banner-note">
            Ends {event.minutesAgo < 60 ? `${event.minutesAgo} min ago` : `${Math.round(event.minutesAgo / 60)}h ago`} — mark it to
            update your lab progress.
          </p>
        )}

        <button type="button" className="btn btn-focus lab-banner-done" onClick={() => onDone(event.slot.id)}>
          <span aria-hidden="true">✓</span> Mark lab slot {event.mode === 'live' ? 'completed' : 'done'}
        </button>
      </div>
    </div>
  )
}
