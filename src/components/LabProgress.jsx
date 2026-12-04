import { useMemo } from 'react'
import { LABS } from '../data.js'
import { nextSlotForLab, overallLabStats, practicalStats, practicalLabel, slotWhenLabel } from '../utils/labs.js'
import { resolveDay } from '../utils/planner.js'
import { shiftDateKey } from '../utils/planDay.js'
import { formatClock } from '../utils/time.js'

// Timetable rows that are this lab's university practical.
const LAB_ROW = {
  cn: /practical\s*:?\s*(computer networks?|cn)\b/i,
  sec: /practical\s*:?\s*(info(rmation)?\s*sec(urity)?|infosec)\b/i,
}

/** Next timetable practical for each lab within the coming week, from the planner. */
function timetablePracticals(planner, dateKey, nowMs) {
  const found = {}
  if (!planner || !dateKey) return found
  const now = new Date(nowMs || Date.now())
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  for (let offset = 0; offset < 8; offset += 1) {
    const key = shiftDateKey(dateKey, offset)
    const day = resolveDay(planner, key)
    ;(day?.slots || []).forEach((slot) => {
      if (offset === 0 && slot.end <= nowMinutes) return
      if (slot.type !== 'class') return
      LABS.forEach((lab) => {
        if (found[lab.id] || !LAB_ROW[lab.id]?.test(slot.label || '')) return
        found[lab.id] = {
          label: slot.label,
          when: `${offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : day.title} · ${formatClock(slot.start)}`,
        }
      })
    })
  }
  return found
}

/** Compact lab progress cards for the dashboard — every number from tracker data. */
export default function LabProgress({ labs, now, onOpenLab, planner, dateKey }) {
  const overall = overallLabStats(labs)
  // Recomputed when the minute changes, not every second.
  const minuteKey = Math.floor((now || 0) / 60000)
  const fromTimetable = useMemo(
    () => timetablePracticals(planner, dateKey, now),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [planner, dateKey, minuteKey]
  )

  return (
    <section className="lab-board" aria-label="Lab practical progress">
      <div className="lab-board-head">
        <p className="picks-kicker">Lab progress · practicals</p>
        <span className="lab-overall">
          Overall <b>{overall.done}</b>/{overall.total} · <b>{overall.pct}%</b>
        </span>
      </div>

      <div className="lab-board-grid">
        {LABS.map((lab) => {
          const stats = practicalStats(labs?.labs?.[lab.id])
          const next = nextSlotForLab(labs, lab.id, now)
          return (
            <article key={lab.id} className={`panel lab-card ${lab.tone}`}>
              <header className="lab-card-head">
                <span className="lab-icon" aria-hidden="true">
                  {lab.icon}
                </span>
                <div>
                  <h3>{lab.name}</h3>
                  <p className="lab-card-sub">
                    {stats.done}/{stats.total} practicals completed
                  </p>
                </div>
                <span className="lab-card-pct">{stats.pct}%</span>
              </header>

              <div className="lab-bar" aria-hidden="true">
                <i style={{ width: `${stats.pct}%` }} />
              </div>

              <p className="lab-card-next">
                {next ? (
                  <>
                    <span>Next slot</span>
                    {next.slot.title || practicalLabel(next.practical) || 'Lab slot'} ·{' '}
                    {slotWhenLabel(next, now)}
                  </>
                ) : fromTimetable[lab.id] ? (
                  <>
                    <span>Next practical (timetable)</span>
                    {fromTimetable[lab.id].label} · {fromTimetable[lab.id].when}
                  </>
                ) : (
                  <span>No lab slot scheduled yet</span>
                )}
              </p>

              <button type="button" className="btn lab-card-open" onClick={() => onOpenLab(lab.id)}>
                Open {lab.short} →
              </button>
            </article>
          )
        })}
      </div>
    </section>
  )
}
