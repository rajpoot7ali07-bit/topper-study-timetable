import { DAYS } from '../data.js'
import { shiftDateKey, weekDates } from './planDay.js'

export const PROGRESS_KEY = 'timetable-progress-v1'

export function loadProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch (error) {
    return {}
  }
}

export function saveProgress(progress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress))
  } catch (error) {
    /* storage may be unavailable */
  }
}

export function entryOf(progress, dateKey) {
  const entry = progress?.[dateKey]
  return {
    day: entry?.day || null,
    done: Array.isArray(entry?.done) ? entry.done : [],
    skipped: Array.isArray(entry?.skipped) ? entry.skipped : [],
  }
}

/** Cycles none → done → skipped → none, so a wrong tap is always reversible. */
export function toggleSlot(progress, dateKey, dayKey, index, status) {
  const entry = entryOf(progress, dateKey)
  const had = entry.done.includes(index) ? 'done' : entry.skipped.includes(index) ? 'skipped' : null
  const next = had === status ? null : status

  const done = entry.done.filter((item) => item !== index)
  const skipped = entry.skipped.filter((item) => item !== index)
  if (next === 'done') done.push(index)
  if (next === 'skipped') skipped.push(index)

  return {
    ...progress,
    [dateKey]: { day: dayKey, done: done.sort((a, b) => a - b), skipped: skipped.sort((a, b) => a - b) },
  }
}

const STUDY_TYPES = new Set(['class', 'study', 'night'])

/** A day counts toward the streak at this share of its study blocks completed. */
export const DAILY_TARGET = 0.7

/** Study blocks only: rest and sleep never enter the ring or the daily target. */
export function dayStudyStats(entry, day) {
  const indexes = []
  ;(day?.slots || []).forEach((slot, index) => {
    if (slot && STUDY_TYPES.has(slot.type)) indexes.push(index)
  })

  const total = indexes.length
  const done = indexes.filter((index) => entry.done.includes(index)).length
  const pct = total ? Math.round((done / total) * 100) : 0

  return {
    done,
    total,
    pct,
    met: total > 0 && done / total >= DAILY_TARGET,
  }
}

/**
 * Current and best consecutive-day streaks, both derived from the same progress
 * records the day view writes — no parallel or invented counters.
 */
export function streakStats(progress, todayDateKey, dayForDate = null) {
  const byKey = new Map(DAYS.map((day) => [day.key, day]))

  const dayOn = (dateKey) => {
    if (typeof dayForDate === 'function') {
      const resolved = dayForDate(dateKey)
      if (resolved) return resolved
    }
    const entry = progress?.[dateKey]
    return entry?.day ? byKey.get(entry.day) : null
  }

  const metOn = (dateKey) => {
    const day = dayOn(dateKey)
    if (!day) return false
    return dayStudyStats(entryOf(progress, dateKey), day).met
  }

  // Today only breaks the streak while it is unfinished: start at yesterday in
  // that case, so the streak stays alive until the day ends.
  let current = 0
  let cursor = metOn(todayDateKey) ? todayDateKey : shiftDateKey(todayDateKey, -1)
  while (current < 366 && metOn(cursor)) {
    current += 1
    cursor = shiftDateKey(cursor, -1)
  }

  // Future-dated records (for example after a clock change) never count.
  const metKeys = Object.keys(progress || {})
    .filter((key) => /^\d{4}-\d{2}-\d{2}$/.test(key) && key <= todayDateKey && metOn(key))
    .sort()

  let best = current
  let run = 0
  let previous = null
  for (const key of metKeys) {
    run = previous && shiftDateKey(previous, 1) === key ? run + 1 : 1
    if (run > best) best = run
    previous = key
  }

  return { current, best, todayMet: metOn(todayDateKey) }
}

/** Day keys in the current Monday–Sunday plan week that hit their daily target. */
export function completedWeekDays(progress, todayDateKey, dayForDate = null) {
  const dates = weekDates(todayDateKey)
  const byKey = new Map(DAYS.map((day) => [day.key, day]))
  const complete = new Set()

  Object.entries(dates).forEach(([dayKey, dateKey]) => {
    // A day that has not happened yet can never show a completion tick.
    if (dateKey > todayDateKey) return
    const day =
      typeof dayForDate === 'function' ? dayForDate(dateKey) : byKey.get(dayKey)
    const entry = progress?.[dateKey]
    if (!day || !entry?.day) return
    if (dayStudyStats(entryOf(progress, dateKey), day).met) complete.add(dayKey)
  })

  return complete
}

/**
 * Study-only adherence. Rest and sleep rows never count, and a study block only
 * joins the denominator once it is marked (done/skipped) or has already finished,
 * so untouched rows can no longer drag the number down.
 */
export function adherence(entry, slots = [], elapsedIndexes = new Set()) {
  const study = []
  slots.forEach((slot, index) => {
    if (slot && STUDY_TYPES.has(slot.type)) study.push(index)
  })

  const isStudy = (index) => study.includes(index)
  const done = entry.done.filter(isStudy).length
  const skipped = entry.skipped.filter(isStudy).length
  const decided = done + skipped
  const missed = study.filter(
    (index) =>
      elapsedIndexes.has(index) &&
      !entry.done.includes(index) &&
      !entry.skipped.includes(index)
  ).length
  const counted = decided + missed

  return {
    done,
    skipped,
    decided,
    missed,
    counted,
    totalStudy: study.length,
    pct: counted ? Math.round((done / counted) * 100) : 0,
    decidedPct: decided ? Math.round((done / decided) * 100) : 0,
  }
}
