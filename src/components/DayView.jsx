import { useMemo } from 'react'
import { CATEGORIES, REVISION_PLAN } from '../data.js'
import { formatDateShort } from '../utils/academic.js'
import { restForSlot } from '../utils/rest.js'
import { useNow } from '../hooks/useNow.js'
import { TAIL_CUTOFF, getDaySnapshot } from '../utils/time.js'
import { adherence, dayStudyStats, entryOf } from '../utils/progress.js'
import { labCountdown, slotState, slotsOn } from '../utils/labs.js'
import DayBoard from './DayBoard.jsx'
import SessionCard from './SessionCard.jsx'
import SlotList from './SlotList.jsx'
import LabProgress from './LabProgress.jsx'
import LabBanner from './LabBanner.jsx'
import DietSummary from './DietSummary.jsx'
import DayGlance from './DayGlance.jsx'
import RevisionToday from './RevisionToday.jsx'

const NIGHT_TYPES = new Set(['night', 'sleep'])

export default function DayView({
  day,
  nextDay,
  isToday,
  isYesterday,
  dateKey,
  tracker,
  progress,
  labs,
  planner,
  isPast,
  onRevise,
  onAddTopic,
  onMark,
  onOpenTracker,
  onOpenLab,
  onLabDone,
  onPlanDay,
  streakStats,
  onFocus,
  onOpenDiet,
  productivity,
  onToggleTask,
  onOpenProductivity,
  timeFormat = '24',
  focusVersion = 0,
  examCard = null,
}) {
  // One clock for the view: status flips and the countdown stay second-accurate.
  const now = useNow(1000)
  const nowMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60
  // Yesterday's tab still runs when we are inside its after-midnight tail.
  const offset = isToday ? 0 : isYesterday && nowMinutes < TAIL_CUTOFF ? -1 : null
  const live = offset !== null

  const snapshot = useMemo(
    () =>
      offset === null
        ? null
        : getDaySnapshot(day, [day, nextDay || day], nowMinutes + (offset === -1 ? 1440 : 0)),
    [day, nextDay, nowMinutes, offset]
  )

  // A break in progress shows what the planner recommends for that hour.
  const restHint = useMemo(() => {
    if (!planner || !snapshot?.current) return null
    const slot = snapshot.current.slot
    if (slot.type !== 'rest') return null
    return restForSlot(slot, dateKey, planner.settings)
  }, [planner, snapshot, dateKey])

  const entry = useMemo(() => entryOf(progress, dateKey), [progress, dateKey])
  const stats = adherence(entry, day.slots, snapshot?.past)
  const board = useMemo(() => dayStudyStats(entry, day), [entry, day])
  const nowMinute = Math.floor(now.getTime() / 60000)
  const nowAbs = nowMinutes + (offset === -1 ? 1440 : 0)
  const nowMs = now.getTime()

  // Lab slots live beside the study plan: they never alter block maths, but the
  // nearest one takes over the countdown card when it is the next thing to do.
  const labEvent = useMemo(() => labCountdown(labs, nowMs), [labs, nowMinute])
  const labToday = useMemo(() => slotsOn(labs, dateKey), [labs, dateKey])
  const labDoneToday = labToday.filter((item) => slotState(item.slot, nowMs) === 'done').length
  const nextBlockMs = snapshot?.next
    ? Math.max(0, (snapshot.next.start - nowAbs) * 60000)
    : Infinity
  const showLabBanner = Boolean(
    live &&
      labEvent &&
      (labEvent.mode !== 'next' ||
        (!snapshot?.current && labEvent.startsIn * 1000 < nextBlockMs && labEvent.startsIn <= 6 * 3600))
  )

  const night = day.slots.some((slot) => NIGHT_TYPES.has(slot.type))

  return (
    <section className={night ? 'day day-night' : 'day'}>
      <div className="day-head">
        <div>
          <p className="eyebrow">
            {day.owl ? 'Night owl day' : 'Daily plan'}
            {!day.owl && day.subtitle && (
              <>
                <span className="sep">·</span> {day.subtitle}
              </>
            )}
          </p>
          <h2 className="day-title">
            {day.title}
            {day.owl && <span className="day-owl">🦉</span>}
          </h2>
        </div>
        <div className="day-meta">
          <p className="day-when">
            {formatDateShort(dateKey)} · {day.meta?.weekLabel}
            {day.meta?.exam ? ' · exam week' : ''}
            {day.meta?.midterm ? ' · midterm week' : ''}
            {day.meta?.finals ? ' · final exams' : ''}
          </p>
          {live && (
            <span className="day-live">
              <i className="live-dot" aria-hidden="true" />
              Live · {offset === 0 ? 'today' : 'after midnight'}
            </span>
          )}
          {snapshot && (
            <span className="day-progress">
              <b>{snapshot.past.size}</b>/{day.slots.length} blocks elapsed
            </span>
          )}
          <p className="day-total">{day.total}</p>
          {onPlanDay && (
            <button type="button" className="btn btn-ghost day-plan-link" onClick={onPlanDay}>
              Edit in planner →
            </button>
          )}
        </div>
      </div>

      {!live && isPast && (
        <p className="day-history">
          Archive · {board.done}/{board.total} study blocks were completed on this day. Saved progress is
          kept exactly as it was.
        </p>
      )}

      {day.meta && (day.meta.holiday || day.meta.vacation) && (
        <p className="day-academic">
          <span aria-hidden="true">📌</span>{' '}
          {day.meta.holiday
            ? `University holiday: ${day.meta.holiday.label || 'day off'}`
            : `Vacation: ${day.meta.vacation.label || 'break'}`}{' '}
          — the plan still shows as written. Edit this day if classes are cancelled.
        </p>
      )}





      {live && showLabBanner && (
        <LabBanner event={labEvent} onDone={(slotId) => onLabDone(labEvent.lab.id, slotId)} />
      )}

      {live && snapshot && !showLabBanner && (
        <SessionCard
          day={day}
          dateKey={dateKey}
          snapshot={snapshot}
          now={now}
          onFocus={onFocus}
          restHint={restHint}
        />
      )}

      {examCard}

      {live && (
      <RevisionToday
        day={day}
        tracker={tracker}
        focusSubjects={REVISION_PLAN[day.key] || []}
        now={nowMinute * 60000}
        onRevise={onRevise}
        onAddTopic={onAddTopic}
        onOpenTracker={onOpenTracker}
      />
      )}

      {live && <DayBoard stats={board} streak={streakStats} />}



      <div className="legend">
        {CATEGORIES.map((cat) => (
          <span key={cat.id} className="legend-item">
            <i data-tone={cat.id} />
            {cat.label}
          </span>
        ))}
      </div>

      <SlotList
        slots={day.slots}
        live={live}
        entry={entry}
        nowIndex={snapshot?.current?.index ?? null}
        pastCount={snapshot?.past.size ?? 0}
        dayKey={day.key}
        dateKey={dateKey}
        onMark={onMark}
        onFocus={onFocus}
      />

      {live && productivity && (
        <DayGlance
          productivity={productivity}
          dateKey={dateKey}
          isToday={isToday}
          timeFormat={timeFormat}
          onToggleTask={onToggleTask}
          onOpen={onOpenProductivity}
          now={now}
          focusVersion={focusVersion}
        />
      )}
      {live && planner?.settings?.diet && productivity?.settings?.dashboard?.diet !== false && (
        <DietSummary planner={planner} dateKey={dateKey} slots={day.slots} onOpenDiet={onOpenDiet} />
      )}
      {live && (
        <div className="day-stats">
          <span className="stat-pill">
            <b>{stats.done}</b>/{stats.totalStudy} study blocks
          </span>
          {stats.skipped > 0 && <span className="stat-pill stat-skip">{stats.skipped} skipped</span>}
          <span
            className="stat-pill"
            title={
              stats.counted
                ? `${stats.done} done of ${stats.counted} study blocks marked or finished`
                : 'No study block marked or finished yet'
            }
          >
            Adherence {stats.counted ? <b>{stats.pct}%</b> : '—'}
          </span>
          {streakStats.current > 1 && (
            <span className="stat-pill stat-streak">🔥 {streakStats.current}-day streak</span>
          )}
          {labToday.length > 0 && (
            <span className="stat-pill" title="Lab slots are counted separately from study blocks">
              <b>{labDoneToday}</b>/{labToday.length} lab slots
            </span>
          )}
        </div>
      )}
      {live && (
        <LabProgress labs={labs} now={nowMs} onOpenLab={onOpenLab} planner={planner} dateKey={dateKey} />
      )}
    </section>
  )
}
