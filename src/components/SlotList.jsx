import { Fragment, memo } from 'react'
import { formatClock } from '../utils/time.js'

const WORK_TYPES = new Set(['class', 'study', 'night'])

/** Unplanned minutes between two rows, shown as a quiet break (never stored). */
function gapBefore(slots, index) {
  if (index === 0) return null
  const prev = slots[index - 1]
  const slot = slots[index]
  if (!prev || !slot || prev.type === 'sleep' || prev.point) return null
  if (!Number.isFinite(prev.end) || !Number.isFinite(slot.start)) return null
  const minutes = slot.start - prev.end
  if (minutes < 5 || minutes > 180) return null
  return { from: prev.end, to: slot.start, minutes }
}

/**
 * The timetable rows never change between second ticks. Past slots form a
 * prefix of the day, so a count plus the current index is enough state, and
 * memo keeps the whole list out of the live-clock re-render path.
 */
function SlotList({ slots, live, entry, nowIndex, pastCount, dayKey, dateKey, onMark, onFocus }) {
  return (
    <ol className={live ? 'slots slots-live' : 'slots'}>
      {slots.map((slot, index) => {
        const state = !live
          ? undefined
          : index === nowIndex
            ? 'now'
            : index < pastCount
              ? 'past'
              : undefined
        const mark = !live
          ? undefined
          : entry.done.includes(index)
            ? 'done'
            : entry.skipped.includes(index)
              ? 'skipped'
              : undefined
        const canFocus = live && WORK_TYPES.has(slot.type) && Boolean(onFocus)

        const gap = gapBefore(slots, index)

        return (
          <Fragment key={`${slot.time}-${index}`}>
          {gap && (
            <li className="slot slot-gap" data-tone="rest" aria-label={`Break, ${gap.minutes} minutes`}>
              <span className="slot-time">
                {formatClock(gap.from)}–{formatClock(gap.to)}
              </span>
              <span className="slot-label">
                {gap.minutes >= 25 ? 'Break / wind-down' : 'Short break'} · {gap.minutes} min
              </span>
            </li>
          )}
          <li
            className="slot"
            data-tone={slot.type}
            data-state={state}
            data-mark={mark}
            data-live={live ? 'true' : undefined}
            data-focus={canFocus ? 'true' : undefined}
            style={{ '--delay': `${Math.min(index, 14) * 22}ms` }}
          >
            <span className="slot-time">{slot.time}</span>
            <span className="slot-label">
              {slot.label}
              {state === 'now' && <span className="slot-now">Now</span>}
            </span>
            {live && (
              <span className="slot-marks">
                {canFocus && (
                  <button
                    type="button"
                    className="btn btn-mark btn-mark-focus"
                    aria-label={`Focus on “${slot.label}”`}
                    title="Focus on this block"
                    onClick={() =>
                      onFocus({ dayKey, dateKey, index, slot, live: index === nowIndex })
                    }
                  >
                    ◐
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-mark btn-mark-done"
                  aria-pressed={mark === 'done'}
                  aria-label={`Mark “${slot.label}” done`}
                  onClick={() => onMark(dateKey, dayKey, index, 'done')}
                >
                  ✓
                </button>
                <button
                  type="button"
                  className="btn btn-mark btn-mark-skip"
                  aria-pressed={mark === 'skipped'}
                  aria-label={`Skip “${slot.label}”`}
                  onClick={() => onMark(dateKey, dayKey, index, 'skipped')}
                >
                  ✕
                </button>
              </span>
            )}
          </li>
          </Fragment>
        )
      })}
    </ol>
  )
}

export default memo(SlotList)
