import { dateKeyOf, parseDateKey, shiftDateKey } from './planDay.js'

/**
 * Academic calendar helpers. The academic week always starts on Monday, which is
 * also how the plan is laid out, so week numbers, calendars and the recurring
 * scheduler all agree on where a week begins.
 */

export const DAY_KEYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export const WEEKDAY_LABELS = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
}

const JS_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const clampInt = (value, min, max, fallback) => {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

export function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/** Mon…Sun key for a calendar date. */
export function weekdayOf(dateKey) {
  return JS_DAYS[parseDateKey(dateKey).getDay()]
}

/** Monday of the week that contains the date. */
export function weekStartKey(dateKey) {
  const date = parseDateKey(dateKey)
  const offset = date.getDay() === 0 ? -6 : 1 - date.getDay()
  return shiftDateKey(dateKey, offset)
}

export function weekEndKey(dateKey) {
  return shiftDateKey(weekStartKey(dateKey), 6)
}

/** Whole calendar days from one key to another, DST-safe. */
export function diffDays(fromKey, toKey) {
  const from = parseDateKey(fromKey)
  const to = parseDateKey(toKey)
  const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate())
  const b = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate())
  return Math.round((b - a) / 86400000)
}

export function semesterWeeks(semester) {
  return clampInt(semester?.weeks, 1, 60, 16)
}

/** Week 1 starts on the semester start date (snapped to Monday). */
export function weekNumberFor(dateKey, semester) {
  if (!semester?.startDate || !isDateKey(semester.startDate)) return 1
  return Math.floor(diffDays(semester.startDate, dateKey) / 7) + 1
}

export function weekStartForNumber(semester, weekNumber) {
  const start = isDateKey(semester?.startDate) ? semester.startDate : dateKeyOf(new Date())
  return shiftDateKey(weekStartKey(start), (Math.max(1, weekNumber) - 1) * 7)
}

export function defaultSemester(todayKey = dateKeyOf(new Date())) {
  return {
    name: 'Semester',
    startDate: weekStartKey(todayKey),
    weeks: 16,
    holidays: [],
    vacations: [],
    examWeeks: [],
    midtermWeeks: [],
    finalWeeks: [],
  }
}

/** Everything a date needs to know about the academic calendar. */
export function academicMeta(planner, dateKey) {
  const semester = planner?.semester || defaultSemester(dateKey)
  const totalWeeks = semesterWeeks(semester)
  const weekNumber = weekNumberFor(dateKey, semester)
  const holiday = (semester.holidays || []).find((item) => item.date === dateKey) || null
  const vacation =
    (semester.vacations || []).find(
      (item) => item.from && item.to && item.from <= dateKey && dateKey <= item.to
    ) || null
  const exam = (semester.examWeeks || []).includes(weekNumber)
  const midterm = (semester.midtermWeeks || []).includes(weekNumber)
  const finals = (semester.finalWeeks || []).includes(weekNumber)

  return {
    weekNumber,
    totalWeeks,
    weekLabel: weekNumber >= 1 ? `Week ${weekNumber} of ${totalWeeks}` : 'Before semester',
    inSemester: weekNumber >= 1 && weekNumber <= totalWeeks,
    semesterName: semester.name || 'Semester',
    holiday,
    vacation,
    exam,
    midterm,
    finals,
    isBreak: Boolean(holiday || vacation),
  }
}

export function formatDateShort(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

export function formatDateLong(dateKey) {
  return parseDateKey(dateKey).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function formatWeekRange(startKey) {
  const start = parseDateKey(startKey)
  const end = parseDateKey(shiftDateKey(startKey, 6))
  const sameMonth =
    start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()
  const startLabel = start.toLocaleDateString(undefined, {
    day: 'numeric',
    month: sameMonth ? undefined : 'short',
  })
  const endLabel = end.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  return `${startLabel} – ${endLabel}`
}

export function formatMonthTitle(year, month) {
  return new Date(year, month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
}

/** Monday-first month grid: rows of date keys with null padding. */
export function monthMatrix(year, month) {
  const first = new Date(year, month, 1)
  const offset = first.getDay() === 0 ? 6 : first.getDay() - 1
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = []

  for (let index = 0; index < offset; index += 1) cells.push(null)
  for (let day = 1; day <= daysInMonth; day += 1) cells.push(dateKeyOf(new Date(year, month, day)))
  while (cells.length % 7) cells.push(null)

  const weeks = []
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7))
  return weeks
}

export function academicBadges(meta) {
  const badges = []
  if (!meta) return badges
  if (meta.holiday) badges.push({ id: 'holiday', label: meta.holiday.label || 'Holiday' })
  if (meta.vacation) badges.push({ id: 'vacation', label: meta.vacation.label || 'Vacation' })
  if (meta.midterm) badges.push({ id: 'midterm', label: 'Midterm week' })
  if (meta.exam) badges.push({ id: 'exam', label: 'Exam week' })
  if (meta.finals) badges.push({ id: 'finals', label: 'Final exams' })
  if (meta.weekNumber < 1) badges.push({ id: 'outside', label: 'Before semester' })
  if (meta.weekNumber > meta.totalWeeks) badges.push({ id: 'outside', label: 'After semester' })
  return badges
}
