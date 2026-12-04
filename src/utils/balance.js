import { DAY_KEYS } from './academic.js'
import { shiftDateKey, weekDates } from './planDay.js'
import { clockMinutes, resolveDay, slotMinutesOf, WORK_TYPES } from './planner.js'
import { entryOf } from './progress.js'
import { upcomingDeadlines } from './labs.js'
import { formatClock, formatDuration } from './time.js'

const isLab = (slot) => slot.type === 'class' && /lab|practical/i.test(slot.label || '')
const isRevision = (slot) => WORK_TYPES.has(slot.type) && /revis|recall|flashcard/i.test(slot.label || '')
const toHours = (minutes) => Math.round((minutes / 60) * 10) / 10

/** Sum of a day's rows, split into study, lab, rest and sleep. */
function measure(day, entry) {
  const doneSlots = (entry.done || []).map((index) => day.slots[index]).filter(Boolean)
  let studyPlanned = 0
  let labPlanned = 0
  let restPlanned = 0
  let longest = 0
  let run = 0
  let blocks = 0

  day.slots.forEach((slot) => {
    const minutes = slotMinutesOf(slot)
    if (WORK_TYPES.has(slot.type)) {
      if (isLab(slot)) labPlanned += minutes
      else studyPlanned += minutes
      blocks += 1
      run += minutes
      if (run > longest) longest = run
    } else {
      run = 0
      if (slot.type === 'rest') restPlanned += minutes
    }
  })

  return {
    studyPlanned,
    labPlanned,
    restPlanned,
    blocks,
    longest,
    studyDone: doneSlots
      .filter((slot) => WORK_TYPES.has(slot.type) && !isLab(slot))
      .reduce((total, slot) => total + slotMinutesOf(slot), 0),
    labDone: doneSlots
      .filter((slot) => WORK_TYPES.has(slot.type) && isLab(slot))
      .reduce((total, slot) => total + slotMinutesOf(slot), 0),
    revisionDone: doneSlots.filter(isRevision).length,
    revisionTotal: day.slots.filter(isRevision).length,
  }
}

/** Sleep window: from this day's sleep row to the next day's wake row. */
function sleepWindow(day, nextDay) {
  const sleep = [...day.slots].reverse().find((slot) => slot.type === 'sleep')
  if (!sleep) return null
  // A night-owl night wakes inside the same plan day (2:15 AM after a 10:30 PM
  // sleep), and the next day's recovery sleep counts toward the night.
  const tailWake = day.slots.find((slot) => slot.start > sleep.start && slot.type !== 'sleep')
  if (tailWake) {
    const recovery = nextDay.slots
      .filter((slot) => slot.type === 'rest' && /recovery/i.test(slot.label || ''))
      .reduce((total, slot) => total + Math.max(0, slot.end - slot.start), 0)
    const minutes = tailWake.start - sleep.start + recovery
    if (minutes <= 0 || minutes > 16 * 60) return null
    return {
      minutes,
      sleepLabel: formatClock(sleep.start),
      wakeLabel: formatClock(tailWake.start),
    }
  }
  const wake =
    nextDay.slots.find((slot) => /^wake\b/i.test(slot.label || '')) ||
    nextDay.slots.find((slot) => slot.start < 12 * 60)
  if (!wake) return null
  const minutes = wake.start + 1440 - sleep.start
  if (minutes <= 0 || minutes > 16 * 60) return null
  return {
    minutes,
    sleepLabel: formatClock(sleep.start),
    wakeLabel: formatClock(wake.start),
  }
}

/**
 * Weekly study/rest balance for the week containing dateKey. Everything is read
 * from the generated schedule and the progress records, never from a saved
 * counter, so an edited week recalculates itself.
 */
export function weeklyBalance(planner, progress, dateKey, { labs } = {}) {
  const dates = weekDates(dateKey)
  const warnings = []
  const days = DAY_KEYS.map((key) => {
    const dayKey = dates[key]
    const day = resolveDay(planner, dayKey)
    const entry = entryOf(progress, dayKey)
    const measured = measure(day, entry)
    const next = resolveDay(planner, shiftDateKey(dayKey, 1))

    return {
      key,
      dateKey: dayKey,
      title: day.title,
      meta: day.meta,
      ...measured,
      sleep: sleepWindow(day, next),
    }
  })

  days.forEach((day) => {
    const total = day.studyPlanned + day.labPlanned
    if (total >= 10 * 60) {
      warnings.push({
        id: `${day.dateKey}-heavy`,
        text: `${day.title} carries ${formatDuration(total)} of study and labs — keep the breaks it already has.`,
      })
    }
    if (day.longest >= 4 * 60) {
      warnings.push({
        id: `${day.dateKey}-long`,
        text: `${day.title} has a ${formatDuration(day.longest)} stretch without a real break. A short walk would help.`,
      })
    }
    if (day.blocks >= 5 && day.restPlanned === 0) {
      warnings.push({
        id: `${day.dateKey}-breaks`,
        text: `${day.title} has ${day.blocks} work blocks and no rest rows — add a break.`,
      })
    }
  })

  const plannedStudy = days.reduce((total, day) => total + day.studyPlanned, 0)
  const plannedLab = days.reduce((total, day) => total + day.labPlanned, 0)
  const doneStudy = days.reduce((total, day) => total + day.studyDone, 0)
  const doneLab = days.reduce((total, day) => total + day.labDone, 0)
  const restMinutes = days.reduce((total, day) => total + day.restPlanned, 0)
  const revisionDone = days.reduce((total, day) => total + day.revisionDone, 0)
  const revisionTotal = days.reduce((total, day) => total + day.revisionTotal, 0)
  const sleeps = days.map((day) => day.sleep).filter(Boolean)
  const averageSleep = sleeps.length
    ? Math.round(sleeps.reduce((total, item) => total + item.minutes, 0) / sleeps.length)
    : null

  if (plannedStudy + plannedLab >= 60 * 60) {
    warnings.unshift({
      id: 'week-heavy',
      text: `This week plans ${formatDuration(plannedStudy + plannedLab)} of study and labs. Consider moving something to a lighter day — university lectures stay as they are.`,
    })
  }

  const deadlines = labs
    ? upcomingDeadlines(labs, dates.Mon, 13).map(({ lab, practical }) => ({
        id: `${lab.id}-${practical.id}`,
        label: `${lab.short} · ${practical.title || `Practical ${practical.number}`}`,
        date: practical.deadline,
      }))
    : []

  return {
    dates,
    days,
    plannedStudy: toHours(plannedStudy),
    plannedLab: toHours(plannedLab),
    doneStudy: toHours(doneStudy),
    doneLab: toHours(doneLab),
    restMinutes,
    averageSleep,
    sleepLabels: sleeps[0] || null,
    revisionDone,
    revisionTotal,
    warnings,
    deadlines,
    meta: days[0]?.meta || null,
  }
}

/** One row per academic week, for the semester overview. */
export function semesterOverview(planner, progress) {
  const semester = planner?.semester
  if (!semester) return []
  const total = Math.max(1, Math.min(60, Number(semester.weeks) || 16))
  const start = semester.startDate
  const rows = []

  for (let number = 1; number <= total; number += 1) {
    const weekStart = shiftDateKey(start, (number - 1) * 7)
    const dates = weekDates(weekStart)
    let study = 0
    let lab = 0
    let done = 0
    let rest = 0
    let holiday = 0

    DAY_KEYS.forEach((key) => {
      const dayKey = dates[key]
      const day = resolveDay(planner, dayKey)
      const entry = entryOf(progress, dayKey)
      const measured = measure(day, entry)
      study += measured.studyPlanned
      lab += measured.labPlanned
      done += measured.studyDone + measured.labDone
      rest += measured.restPlanned
      if (day.meta.holiday || day.meta.vacation) holiday += 1
    })

    rows.push({
      number,
      start: weekStart,
      end: shiftDateKey(weekStart, 6),
      studyHours: toHours(study),
      labHours: toHours(lab),
      doneHours: toHours(done),
      restHours: toHours(rest),
      holidayDays: holiday,
      exam: (semester.examWeeks || []).includes(number),
      midterm: (semester.midtermWeeks || []).includes(number),
      finals: (semester.finalWeeks || []).includes(number),
    })
  }

  return rows
}

export { clockMinutes }
