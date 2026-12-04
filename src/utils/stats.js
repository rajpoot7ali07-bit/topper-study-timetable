import { DAYS, SUBJECTS, onSubjectsChange } from '../data.js'
import { dateKeyOf, getPlanDay, parseDateKey } from './planDay.js'
import { parseSlotTime } from './time.js'

const COUNTED_TYPES = new Set(['class', 'study', 'night'])

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Keyword matchers built from the current subject list. Short all-capital
 * keywords (AI, CN, DS) match case-sensitively, so "ai" inside a word or
 * sentence never counts; longer keywords ignore case.
 */
function buildMatchers(subjects) {
  const matchers = []
  subjects.forEach((subject) => {
    const words = [subject.name, ...(subject.keywords || [])]
      .map((word) => String(word || '').trim())
      .filter(Boolean)
    words.forEach((word) => {
      const strict = word.length <= 3 && word === word.toUpperCase()
      const body = escapeRegex(word).replace(/\s+/g, '\\s*')
      matchers.push([new RegExp(`(^|[^A-Za-z0-9])${body}(?![A-Za-z0-9])`, strict ? '' : 'i'), subject.name])
    })
  })
  return matchers
}

let MATCHERS = buildMatchers(SUBJECTS)
onSubjectsChange((subjects) => {
  MATCHERS = buildMatchers(subjects)
})

/** Best-effort subject label from a slot's text, so the plan needs no extra data. */
export function detectSubject(label) {
  const text = String(label)
  // A row naming two subjects ("CN + DSA flashcards") belongs to the one it
  // names first.
  let best = null
  let bestAt = Infinity
  for (const [pattern, subject] of MATCHERS) {
    const match = pattern.exec(text)
    if (!match) continue
    const at = match.index + match[1].length
    if (at < bestAt) {
      best = subject
      bestAt = at
    }
  }
  return best
}

function slotMinutes(slot) {
  const range = parseSlotTime(slot.time)
  if (!range || range.point) return 0
  return Math.max(0, range.end - range.start)
}

function weekKeysFor(dateKey) {
  const base = parseDateKey(dateKey)
  const weekday = base.getDay()
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday
  const monday = new Date(base)
  monday.setDate(monday.getDate() + mondayOffset)

  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday)
    day.setDate(day.getDate() + index)
    return dateKeyOf(day)
  })
}

/**
 * Planned study hours per subject for the current plan week, plus the hours the
 * user actually ticked off so far. Both come from the same slot list.
 */
export function subjectHours(progress, now = new Date(), dayForDate = null, weekAnchor = null) {
  const { dateKey: todayKey } = getPlanDay(now)
  const weekKeys = weekKeysFor(weekAnchor || todayKey)
  const planned = {}
  const done = {}

  SUBJECTS.forEach(({ name }) => {
    planned[name] = 0
    done[name] = 0
  })

  const plannedDays =
    typeof dayForDate === 'function'
      ? weekKeys.map((dateKey) => dayForDate(dateKey)).filter(Boolean)
      : DAYS

  plannedDays.forEach((day) => {
    day.slots.forEach((slot) => {
      if (!COUNTED_TYPES.has(slot.type)) return
      const subject = detectSubject(slot.label)
      if (!subject || planned[subject] === undefined) return
      planned[subject] += slotMinutes(slot)
    })
  })

  weekKeys.forEach((dateKey) => {
    const entry = progress?.[dateKey]
    if (!entry || !entry.day) return
    if (dateKey > todayKey) return
    const day =
      typeof dayForDate === 'function'
        ? dayForDate(dateKey)
        : DAYS.find((item) => item.key === entry.day)
    if (!day) return

    ;(entry.done || []).forEach((index) => {
      const slot = day.slots[index]
      if (!slot || !COUNTED_TYPES.has(slot.type)) return
      const subject = detectSubject(slot.label)
      if (!subject || done[subject] === undefined) return
      done[subject] += slotMinutes(slot)
    })
  })

  return SUBJECTS.map(({ name, level }) => ({
    name,
    level,
    planned: Math.round((planned[name] / 60) * 10) / 10,
    done: Math.round((done[name] / 60) * 10) / 10,
  }))
}
