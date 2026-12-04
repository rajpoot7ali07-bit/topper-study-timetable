import { LABS, SUBJECTS } from '../data.js'
import { dateKeyOf, shiftDateKey } from './planDay.js'
import { WORK_TYPES, resolveDay } from './planner.js'
import { detectSubject } from './stats.js'
import { practicalStats } from './labs.js'
import { nextDeadlines, weekKeysFor } from './productivity.js'

/** Minutes covered by a union of ranges, so overlapping blocks count once. */
function unionMinutes(ranges) {
  const sorted = ranges.filter(Boolean).sort((a, b) => a.start - b.start)
  let total = 0
  let current = null
  sorted.forEach((range) => {
    if (!current || range.start > current.end) {
      if (current) total += current.end - current.start
      current = { ...range }
    } else if (range.end > current.end) {
      current.end = range.end
    }
  })
  if (current) total += current.end - current.start
  return total
}

// Resolved timetable slots always carry absolute plan-day minutes.
function rangeOf(slot) {
  if (!slot || !Number.isFinite(slot.start) || !Number.isFinite(slot.end)) return null
  return slot.end > slot.start ? { start: slot.start, end: slot.end } : null
}

function focusEntriesIn(focusLog, keys) {
  return (focusLog || []).filter((entry) => {
    if (!entry) return false
    const key = entry.dateKey || (Number.isFinite(entry.at) ? dateKeyOf(new Date(entry.at)) : '')
    return key ? keys.includes(key) : false
  })
}

/**
 * One week of real saved activity. Planned time is the union of study/class/night
 * blocks, so two overlapping blocks can never be counted twice.
 */
export function weekReport({
  planner,
  progress,
  productivity,
  labs,
  focusLog = [],
  startKey,
  todayKey,
}) {
  const keys = weekKeysFor(startKey, productivity?.settings?.weekStart || 'monday')
  const days = keys.map((dateKey) => ({ dateKey, day: resolveDay(planner, dateKey) })).filter((entry) => entry.day)

  // Ranges are merged per day: 8 AM on Monday and 8 AM on Tuesday are two
  // separate study hours, not one overlapping block.
  const plannedByDay = new Map()
  const completedByDay = new Map()
  const pushRange = (map, dateKey, range) => {
    if (!map.has(dateKey)) map.set(dateKey, [])
    map.get(dateKey).push(range)
  }
  const subjectPlanned = {}
  const subjectDone = {}
  SUBJECTS.forEach(({ name }) => {
    subjectPlanned[name] = 0
    subjectDone[name] = 0
  })

  days.forEach(({ dateKey, day }) => {
    const done = new Set((progress?.[dateKey]?.done || []).filter(Number.isInteger))
    day.slots.forEach((slot, index) => {
      if (!WORK_TYPES.has(slot.type)) return
      const range = rangeOf(slot)
      if (!range) return
      pushRange(plannedByDay, dateKey, range)
      const subject = detectSubject(slot.label)
      if (subject && subjectPlanned[subject] !== undefined) {
        subjectPlanned[subject] += range.end - range.start
      }
      if (done.has(index)) {
        pushRange(completedByDay, dateKey, range)
        if (subject && subjectDone[subject] !== undefined) {
          subjectDone[subject] += range.end - range.start
        }
      }
    })
  })

  const focusEntries = focusEntriesIn(focusLog, keys)
  const focusMinutes = focusEntries.reduce((total, entry) => total + Math.max(0, Number(entry.minutes) || 0), 0)

  const weekTasks = (productivity?.tasks || []).filter((task) => keys.includes(task.date))
  const tasks = {
    total: weekTasks.length,
    done: weekTasks.filter((task) => task.status === 'done').length,
    missed: weekTasks.filter((task) => task.status !== 'done' && task.date < todayKey).length,
  }

  const totalOf = (map) => [...map.values()].reduce((total, ranges) => total + unionMinutes(ranges), 0)
  const plannedMinutes = totalOf(plannedByDay)
  const completedMinutes = totalOf(completedByDay)

  return {
    startKey: keys[0],
    endKey: keys[6],
    keys,
    plannedMinutes,
    completedMinutes,
    completionPct: plannedMinutes ? Math.round((completedMinutes / plannedMinutes) * 100) : 0,
    focusSessions: focusEntries.length,
    focusMinutes,
    tasks,
    subjects: SUBJECTS.map(({ name, level }) => ({
      name,
      level,
      plannedMinutes: subjectPlanned[name],
      completedMinutes: subjectDone[name],
    })),
    labs: LABS.map((lab) => ({
      id: lab.id,
      name: lab.name,
      short: lab.short,
      ...practicalStats(labs?.labs?.[lab.id]),
    })),
    deadlines: nextDeadlines(productivity?.deadlines, new Date(), 6),
  }
}

/** This week beside the week before it, for honest week-over-week deltas. */
export function reportComparison(args) {
  const current = weekReport(args)
  const previous = weekReport({ ...args, startKey: shiftDateKey(current.startKey, -7) })
  return { current, previous }
}
