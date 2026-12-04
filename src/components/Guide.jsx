import { SUBJECTS } from '../data.js'
import { downloadFile } from '../utils/backup.js'
import { buildWeekICS, icsFileName } from '../utils/ics.js'
import { subjectHours } from '../utils/stats.js'
import { formatWeekRange } from '../utils/academic.js'
import { clockMinutes } from '../utils/planner.js'
import { formatClock, formatDuration, parseSlotTime } from '../utils/time.js'

const WORK_TYPES = new Set(['class', 'study', 'night'])
const isLab = (slot) => slot.type === 'class' && /lab|practical/i.test(slot.label || '')

const rangeOf = (slot) => parseSlotTime(slot?.time)
const slotStart = (slot) => {
  const range = rangeOf(slot)
  return range ? formatClock(range.start) : ''
}
const slotEnd = (slot) => {
  const range = rangeOf(slot)
  return range ? formatClock(range.end) : ''
}
const minutesOf = (slot) => {
  const range = rangeOf(slot)
  return range && !range.point ? Math.max(0, range.end - range.start) : 0
}
const toHours = (minutes) => Math.round((minutes / 60) * 10) / 10

/**
 * The guide explains the week the user is actually looking at. Every number and
 * every listed block comes from the resolved planner week, so one-off edits,
 * holidays and future recurring changes are reflected here too.
 */
export default function Guide({
  tracker,
  progress,
  dayForDate,
  planner,
  weekStart,
  weekDays = [],
  weekNumber = 1,
  totalWeeks = 16,
}) {
  const settings = planner?.settings || {}
  const days = weekDays || []
  const entries = days.flatMap((day) => (day.slots || []).map((slot) => ({ day, slot })))
  const work = entries.filter(({ slot }) => WORK_TYPES.has(slot.type))
  const study = work.filter(({ slot }) => !isLab(slot))
  const labs = work.filter(({ slot }) => isLab(slot))
  const rest = entries.filter(({ slot }) => slot.type === 'rest')
  const owlSetting = settings.nightOwlDays || []

  const studyHours = toHours(study.reduce((total, { slot }) => total + minutesOf(slot), 0))
  const labHours = toHours(labs.reduce((total, { slot }) => total + minutesOf(slot), 0))
  const restMinutes = rest.reduce((total, { slot }) => total + minutesOf(slot), 0)
  const labLabels = [...new Set(labs.map(({ slot }) => slot.label))]
  const rangeLabel = weekStart ? formatWeekRange(weekStart) : 'this week'
  const weekLabel = `Week ${weekNumber} of ${totalWeeks}`
  const hours = subjectHours(progress, undefined, dayForDate, weekStart)

  // One entry per night-owl night: the evening's sleep row, the wake-up and
  // night blocks after midnight, the next morning's night blocks and its
  // recovery nap, all read from the week's own rows.
  const owlNights = days
    .map((day, index) => {
      if (!owlSetting.includes(day.key)) return null
      const next = days[index + 1] || null
      const slots = day.slots || []
      const sleep = slots.find((slot) => slot.type === 'sleep') || null
      const tail = slots.filter((slot) => Number.isFinite(slot.start) && slot.start >= 1440)
      const wake = tail.find((slot) => slot.type === 'rest' && /\bwake\b/i.test(slot.label || '')) || null
      const morning = (next?.slots || []).filter((slot) => Number.isFinite(slot.start) && slot.start < 12 * 60)
      const blocks = [...tail, ...morning].filter((slot) => slot.type === 'night')
      if (!blocks.length) return null
      const recovery =
        (next?.slots || []).find((slot) => slot.type === 'rest' && /recovery/i.test(slot.label || '')) || null
      const studyMinutes = blocks.reduce((total, slot) => total + Math.max(0, (slot.end || 0) - (slot.start || 0)), 0)
      const night = sleep && wake ? Math.max(0, wake.start - sleep.start) : 0
      const nap = recovery ? Math.max(0, recovery.end - recovery.start) : 0
      return { day, next, sleep, wake, blocks, recovery, studyMinutes, sleepMinutes: night + nap }
    })
    .filter(Boolean)

  function exportCalendar() {
    downloadFile(
      icsFileName(weekStart),
      buildWeekICS(days, {
        calendarName: `Topper Study Timetable · ${planner?.semester?.name || 'Semester'} · ${weekLabel}`,
      }),
      'text/calendar;charset=utf-8'
    )
  }

  return (
    <section className="guide">
      <article className="panel guide-card guide-owl">
        <header className="guide-head">
          <span className="guide-icon">🦉</span>
          <div>
            <p className="eyebrow">
              {owlSetting.length ? `${owlSetting.join(' + ')} nights` : 'No night-owl days'}
            </p>
            <h3>Night owl guide · early-morning owl</h3>
          </div>
        </header>
        <p className="guide-lead">
          {owlNights.length
            ? `Sleep early, wake in the quiet hours, study while the house is silent, then take a recovery nap the next day. ${owlNights.length} owl night${owlNights.length === 1 ? '' : 's'} in ${rangeLabel}.`
            : `No night-owl nights in ${rangeLabel}. Choose night-owl days in Planner → Settings.`}
        </p>

        {owlNights.map((owl) => (
          <section key={owl.day.dateKey} className="guide-owl-night">
            <h4>
              {owl.day.title} night → {owl.next ? owl.next.title : 'next'} morning
            </h4>
            <ol className="guide-owl-steps">
              {owl.sleep && (
                <li>
                  <b>{slotStart(owl.sleep)}</b> Sleep — lights out on time
                </li>
              )}
              {owl.wake && (
                <li>
                  <b>{slotStart(owl.wake)}</b> Wake — water, face wash, bright light
                </li>
              )}
              {owl.blocks.map((slot) => (
                <li key={slot.id || slot.time}>
                  <b>
                    {slotStart(slot)}–{slotEnd(slot)}
                  </b>{' '}
                  {slot.label}
                </li>
              ))}
              {owl.recovery && (
                <li>
                  <b>
                    {owl.next?.key} {slotStart(owl.recovery)}–{slotEnd(owl.recovery)}
                  </b>{' '}
                  {owl.recovery.label}
                </li>
              )}
            </ol>
            <p className="guide-owl-sum">
              {formatDuration(owl.studyMinutes)} of night study ·{' '}
              {owl.sleepMinutes ? `≈ ${formatDuration(owl.sleepMinutes)} sleep in total` : 'sleep not planned'}
              {owl.sleepMinutes && owl.sleepMinutes < 300 ? ' — low: keep the recovery nap' : ''}
            </p>
          </section>
        ))}

        <ul className="guide-list">
          <li>
            <strong>Evening before:</strong> light dinner by 8 PM, no tea or coffee after 4 PM, screens
            off by 10 PM, alarm for the wake-up away from the bed.
          </li>
          <li>
            <strong>On waking:</strong> water first, wash your face, turn on bright light. Start with
            the hardest problems — the first block is your sharpest hour.
          </li>
          <li>
            <strong>During the blocks:</strong> phone in another room, 75 minutes on and a real 15-minute
            break; a few dates or a banana at the 4 AM break.
          </li>
          <li>
            <strong>Next day:</strong> the recovery nap is part of the plan, not a luxury. Keep it to
            90 minutes, and caffeine only before 1 PM.
          </li>
          <li>
            <strong>Limits:</strong> never two owl nights in a row. Ill, or exhausted on waking? Turn off
            the alarm and sleep — the plan survives one skipped night. In exam weeks, protect 7+ hours
            of sleep instead.
          </li>
        </ul>
      </article>

      <article className="panel guide-card">
        <header className="guide-head">
          <span className="guide-icon">🗓️</span>
          <div>
            <p className="eyebrow">
              {weekLabel} · {rangeLabel}
            </p>
            <h3>How this week works</h3>
          </div>
        </header>
        <ul className="guide-list">
          <li>
            <strong>{work.length} work blocks:</strong> {studyHours}h of study (lectures included) and{' '}
            {labHours}h of lab / practical sessions.
          </li>
          <li>
            <strong>Rest:</strong> {rest.length} breaks · {formatDuration(restMinutes)} planned, plus
            the sleep rows at the end of each day.
          </li>
          <li>
            <strong>Rhythm:</strong> ordinary nights 10–11 PM to 6–6:30 AM ·
            night owls{' '}
            {owlNights.length
              ? owlNights
                  .map((owl) => `${owl.day.key} (sleep ${owl.sleep ? slotStart(owl.sleep) : '—'}, wake ${owl.wake ? slotStart(owl.wake) : '—'})`)
                  .join(' + ')
              : owlSetting.length
                ? owlSetting.join(' + ')
                : 'none set'}
            .
          </li>
          <li>
            <strong>Labs this week:</strong>{' '}
            {labLabels.length ? labLabels.slice(0, 4).join(' · ') : 'no lab or practical block.'}
          </li>
          <li>
            <strong>Editing:</strong> a change can apply to one date, this date and future occurrences,
            or the whole recurring rule — the guide follows whichever week you are viewing.
          </li>
        </ul>
        <div className="guide-stats">
          <div>
            <strong>{Math.round((studyHours + labHours) * 10) / 10}h</strong>
            <span>study + lab</span>
          </div>
          <div>
            <strong>{owlNights.length}</strong>
            <span>night owl nights</span>
          </div>
          <div>
            <strong>{SUBJECTS.length}</strong>
            <span>tracker subjects</span>
          </div>
        </div>
      </article>

      <article className="panel guide-card">
        <header className="guide-head">
          <span className="guide-icon">📅</span>
          <div>
            <p className="eyebrow">
              {weekLabel} · dated export
            </p>
            <h3>Calendar &amp; paper</h3>
          </div>
        </header>
        <ul className="guide-list">
          <li>
            <strong>Phone alarms:</strong> export {rangeLabel} as dated events — your phone reminds
            you even when this app is closed.
          </li>
          <li>
            <strong>Wall copy:</strong> print this same {weekLabel.toLowerCase()} (or save it as PDF)
            and keep it on your desk.
          </li>
        </ul>
        <div className="guide-actions">
          <button type="button" className="btn btn-primary" onClick={exportCalendar}>
            ↓ Export {weekLabel} (.ics)
          </button>
          <button type="button" className="btn" onClick={() => window.print()}>
            🖨 Print {weekLabel}
          </button>
        </div>
        <p className="guide-foot">
          The file contains this week’s actual dates, so one-off changes stay correct. It adds a
          5-minute reminder before classes and study blocks; rest and sleep stay free time. Export
          the next week when you move on — nothing repeats automatically in your phone calendar.
        </p>
      </article>

      <article className="panel guide-card">
        <header className="guide-head">
          <span className="guide-icon">📊</span>
          <div>
            <p className="eyebrow">Planned vs done</p>
            <h3>{weekLabel}</h3>
          </div>
        </header>
        <p className="guide-lead">
          Hours planned in {rangeLabel} for each subject, against the study blocks ticked in the day
          view.
        </p>
        <ul className="week-stats">
          {hours.map((item) => {
            const pct = item.planned ? Math.min(100, Math.round((item.done / item.planned) * 100)) : 0
            return (
              <li key={item.name} className="week-stat">
                <span className="week-name">{item.name}</span>
                <span className="week-bar" aria-hidden="true">
                  <i style={{ width: `${Math.max(2, pct)}%` }} />
                </span>
                <span className="week-num">
                  {item.done}h <small>/ {item.planned}h</small>
                </span>
              </li>
            )
          })}
        </ul>
        {tracker && (
          <p className="guide-foot">
            {Object.values(tracker).reduce((total, list) => total + list.length, 0)} topics tracked ·
            tick blocks in the day view to move these bars.
          </p>
        )}
      </article>
    </section>
  )
}
