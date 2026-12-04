import BlockTimer from './BlockTimer.jsx'
import { CATEGORIES } from '../data.js'
import { formatClock, formatCountdown, formatDuration } from '../utils/time.js'
import { timerKeyOf } from '../utils/timer.js'

const WORK_TYPES = new Set(['class', 'study', 'night'])

/** Whole seconds between now and a plan-day minute, using the real local clock. */
function secondsUntil(now, dateKey, minutes) {
  const [year, month, day] = String(dateKey).split('-').map(Number)
  const midnight = new Date(year, month - 1, day).getTime()
  return Math.max(0, Math.ceil((midnight + minutes * 60000 - now.getTime()) / 1000))
}

/**
 * The improved "Next" card. While a block runs it is the current-status card
 * with a live "next session" beside it; between blocks the next session takes
 * the full width. Every value updates from the parent's per-second clock.
 */
export default function SessionCard({ day, dateKey, snapshot, now, onFocus, restHint = null }) {
  const categoryOf = (type) => CATEGORIES.find((entry) => entry.id === type)?.label || type
  const current = snapshot?.current
  const next = snapshot?.next
  if (!current && !next) return null

  const nextIsWork = Boolean(next && WORK_TYPES.has(next.slot.type))

  // Nothing is running and the only remaining entry is tomorrow's first block:
  // every activity on the current plan day has finished.
  if (!current && next?.dayTitle) {
    const untilTomorrow = secondsUntil(now, dateKey, next.start)
    return (
      <div className="now-banner is-solo is-complete">
        <div className="now-main">
          <p className="now-kicker">Day complete</p>
          <p className="now-title">Today's study plan completed</p>
          <p className="now-meta">
            Tomorrow is {next.dayTitle} — first block {next.slot.label} at{' '}
            {formatClock(next.start)}.
          </p>
          <p
            className="now-countdown"
            role="timer"
            aria-label={`Tomorrow starts in ${formatCountdown(untilTomorrow)}`}
          >
            <span>Tomorrow starts in</span>
            <b>{formatCountdown(untilTomorrow)}</b>
          </p>
        </div>
      </div>
    )
  }

  // Only offer focus for work blocks, and never for tomorrow's block (its
  // completion belongs to another day's progress entry).
  const focusSource =
    current && WORK_TYPES.has(current.slot.type)
      ? { block: current, live: true }
      : next && !next.dayTitle && WORK_TYPES.has(next.slot.type)
        ? { block: next, live: false }
        : null
  const focusBlock = focusSource
    ? {
        dayKey: day.key,
        dateKey,
        index: focusSource.block.index,
        slot: focusSource.block.slot,
        live: focusSource.live,
      }
    : null

  const secondsLeft = current ? secondsUntil(now, dateKey, current.end) : 0
  const secondsToNext = next ? secondsUntil(now, dateKey, next.start) : 0
  const minutesLeft = Math.max(0, Math.ceil(secondsLeft / 60))

  return (
    <div className={`now-banner${current ? '' : ' is-solo'}`}>
      <div className="now-main">
        <p className="now-kicker">
          {current ? (
            <>
              <i className="live-dot" aria-hidden="true" />
              Now in progress
            </>
          ) : nextIsWork ? (
            'Next study session'
          ) : (
            'Next activity'
          )}
        </p>
        <p className="now-title">
          {current ? current.slot.label : next.slot.label}
          <span className="now-category">
            {categoryOf(current ? current.slot.type : next.slot.type)}
          </span>
        </p>

        {current ? (
          <>
            <p className="now-meta">
              {current.slot.time} · {formatDuration(current.duration)} ·{' '}
              {minutesLeft > 0 ? `${formatDuration(minutesLeft)} left` : 'finishing now'}
            </p>
            <div className="now-bar" aria-hidden="true">
              <span style={{ width: `${Math.max(4, Math.round(current.progress * 100))}%` }} />
            </div>
            {WORK_TYPES.has(current.slot.type) && (
              <BlockTimer
                key={timerKeyOf(dateKey, day.key, current.index)}
                remainingMinutes={current.remaining}
                timerKey={timerKeyOf(dateKey, day.key, current.index)}
              />
            )}
            {restHint && restHint.enabled && (
              <div className="now-rest">
                <p className="now-rest-kicker">{restHint.categoryLabel} · suggestion</p>
                <ul>
                  {restHint.drink && <li>🥤 {restHint.drink}</li>}
                  {restHint.food && <li>🍎 {restHint.food}</li>}
                  {restHint.activity && <li>🚶 {restHint.activity}</li>}
                  {restHint.note && <li>📝 {restHint.note}</li>}
                </ul>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="now-meta">
              {next.dayTitle ? `${next.dayTitle} · ` : ''}Starts at {formatClock(next.start)} ·{' '}
              {formatDuration(next.duration)}
            </p>
            <p
              className="now-countdown is-solo"
              role="timer"
              aria-label={`Starts in ${formatCountdown(secondsToNext)}`}
            >
              <span>Starts in</span>
              <b>{formatCountdown(secondsToNext)}</b>
            </p>
          </>
        )}

        {focusBlock && (
          <button type="button" className="btn btn-focus" onClick={() => onFocus(focusBlock)}>
            <span aria-hidden="true">◐</span> Focus mode
          </button>
        )}
      </div>

      {current && next && (
        <div className="now-next">
          <p className="now-kicker">
            {next.dayTitle ? 'Tomorrow' : nextIsWork ? 'Next session' : 'Next activity'}
          </p>
          <p className="now-next-title">{next.slot.label}</p>
          <p className="now-meta">
            {next.dayTitle ? `${next.dayTitle} · ` : ''}
            {formatClock(next.start)} · {formatDuration(next.duration)} ·{' '}
            {categoryOf(next.slot.type)}
          </p>
          <p
            className="now-countdown"
            role="timer"
            aria-label={`Starts in ${formatCountdown(secondsToNext)}`}
          >
            <span>Starts in</span>
            <b>{formatCountdown(secondsToNext)}</b>
          </p>
        </div>
      )}
    </div>
  )
}
