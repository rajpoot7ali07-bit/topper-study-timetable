import { parseDateKey } from './planDay.js'
import { parseSlotTime } from './time.js'

const CRLF = '\r\n'
const WORK_TYPES = new Set(['class', 'study', 'night'])

const CATEGORY_LABELS = {
  class: 'Class / Practical',
  study: 'Study',
  night: 'Night owl',
  rest: 'Rest',
  sleep: 'Sleep',
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function localStamp(date) {
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}` +
    `T${pad(date.getHours())}${pad(date.getMinutes())}00`
  )
}

function utcStamp(date) {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  )
}

function escapeText(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/** RFC 5545 wants long lines split at 75 octets with a leading space. */
function fold(line) {
  if (line.length <= 74) return line
  const parts = [line.slice(0, 74)]
  let rest = line.slice(74)
  while (rest.length) {
    parts.push(` ${rest.slice(0, 73)}`)
    rest = rest.slice(73)
  }
  return parts.join(CRLF)
}

/**
 * Calendar range for one row of one resolved day. `slot.start` / `slot.end`
 * are minutes from the plan day's midnight and may run past 1440, so an
 * after-midnight block lands on the next calendar date automatically.
 */
function eventRange(day, slot) {
  const base = parseDateKey(day.dateKey)
  const midnight = new Date(base.getFullYear(), base.getMonth(), base.getDate()).getTime()

  let start = slot.start
  let end = slot.end

  if (typeof start !== 'number' || typeof end !== 'number') {
    const range = parseSlotTime(slot.time)
    if (!range) return null
    start = range.start < 240 ? range.start + 1440 : range.start
    end = range.end < 240 ? range.end + 1440 : range.end
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null
  return {
    start: new Date(midnight + start * 60000),
    end: new Date(midnight + end * 60000),
  }
}

/**
 * One selected week as dated calendar events. It deliberately has no weekly
 * RRULE: the planner can change a single occurrence, so an exported week must
 * carry the dates and rows it actually shows instead of repeating an old shape
 * forever in the phone's calendar.
 */
export function buildWeekICS(days = [], { now = new Date(), calendarName = 'Topper Study Timetable' } = {}) {
  const stamp = utcStamp(now)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Topper Study Timetable//Selected Week//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(calendarName)}`,
  ]

  ;(days || []).forEach((day) => {
    ;(day.slots || []).forEach((slot, index) => {
      if (slot.point) return
      const range = eventRange(day, slot)
      if (!range) return

      const summary = slot.label || 'Activity'
      const category = CATEGORY_LABELS[slot.type] || 'Activity'
      const isWork = WORK_TYPES.has(slot.type)

      lines.push('BEGIN:VEVENT')
      lines.push(
        `UID:${day.dateKey}-${index}-${slot.type}-${range.start.getTime()}@topper-timetable`
      )
      lines.push(`DTSTAMP:${stamp}`)
      lines.push(`DTSTART:${localStamp(range.start)}`)
      lines.push(`DTEND:${localStamp(range.end)}`)
      lines.push(`SUMMARY:${escapeText(summary)}`)
      lines.push(`CATEGORIES:${escapeText(category)}`)
      lines.push(
        `DESCRIPTION:${escapeText(`${day.title} · ${category} · ${slot.time}`)}`
      )
      lines.push(isWork ? 'TRANSP:OPAQUE' : 'TRANSP:TRANSPARENT')

      if (isWork) {
        lines.push('BEGIN:VALARM')
        lines.push('ACTION:DISPLAY')
        lines.push(`DESCRIPTION:${escapeText(summary)}`)
        lines.push('TRIGGER:-PT5M')
        lines.push('END:VALARM')
      }

      lines.push('END:VEVENT')
    })
  })

  lines.push('END:VCALENDAR')
  return lines.map(fold).join(CRLF) + CRLF
}

export function icsFileName(weekStart, now = new Date()) {
  const stamp =
    typeof weekStart === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(weekStart)
      ? weekStart
      : `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return `topper-timetable-week-${stamp}.ics`
}
