const DAY_MINUTES = 1440

// Slots before 4 AM belong to the tail of the plan day, not to the next morning.
export const TAIL_CUTOFF = 240

function parseClock(text) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(String(text).trim())
  if (!match) return null
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
    period: match[3] ? match[3].toUpperCase() : null,
  }
}

function toMinutes(clock) {
  let hour = clock.hour % 12
  if (clock.period === 'PM') hour += 12
  return hour * 60 + clock.minute
}

/**
 * Parses "5:50–6:10 AM", "11:00 AM–1:00 PM" or a single point like "2:45 AM".
 * Missing AM/PM on the start is inherited from the end of the range.
 */
export function parseSlotTime(text) {
  const parts = String(text)
    .split('–')
    .map((part) => part.trim())
  const start = parseClock(parts[0])
  if (!start) return null

  if (!parts[1]) {
    const at = toMinutes({ ...start, period: start.period || 'AM' })
    return { start: at, end: at + 1, point: true }
  }

  const end = parseClock(parts[1])
  if (!end) return null

  let from = toMinutes({ ...start, period: start.period || end.period || 'AM' })
  let to = toMinutes({ ...end, period: end.period || start.period || 'AM' })
  if (to <= from) to += DAY_MINUTES
  return { start: from, end: to, point: false }
}

/** Minute windows relative to the plan day's midnight (tails shifted past 24h). */
export function slotWindows(day) {
  return day.slots.map((slot) => {
    const range = parseSlotTime(slot.time)
    if (!range) return null
    const shift = range.start < TAIL_CUTOFF ? DAY_MINUTES : 0
    return { start: range.start + shift, end: range.end + shift, point: range.point }
  })
}

export function formatDuration(totalMinutes) {
  const mins = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(mins / 60)
  const rest = mins % 60
  if (!hours) return `${rest} min`
  if (!rest) return `${hours}h`
  return `${hours}h ${String(rest).padStart(2, '0')}m`
}

export function formatClock(minutes) {
  const mins = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  const hours24 = Math.floor(mins / 60)
  const period = hours24 >= 12 ? 'PM' : 'AM'
  const hours = hours24 % 12 || 12
  return `${hours}:${String(mins % 60).padStart(2, '0')} ${period}`
}

/** Countdown label: m:ss under an hour, h:mm:ss above it. */
export function formatCountdown(seconds) {
  const total = Math.max(0, Math.round(seconds))
  const hours = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours) return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  return `${mins}:${String(secs).padStart(2, '0')}`
}

/**
 * What is running now, what comes next and which rows are already done.
 * nowAbs is "minutes since the plan day's midnight" (may exceed 1440).
 */
export function getDaySnapshot(day, allDays, nowAbs) {
  const windows = slotWindows(day)
  const past = new Set()
  let current = null
  let next = null

  windows.forEach((window, index) => {
    if (!window) return
    if (nowAbs >= window.end) {
      past.add(index)
      return
    }
    if (nowAbs >= window.start) {
      current = {
        index,
        slot: day.slots[index],
        start: window.start,
        end: window.end,
        duration: window.end - window.start,
        progress: Math.min(1, (nowAbs - window.start) / Math.max(1, window.end - window.start)),
        remaining: window.end - nowAbs,
      }
      return
    }
    if (!next) {
      next = {
        index,
        slot: day.slots[index],
        start: window.start,
        end: window.end,
        duration: window.end - window.start,
        minutesUntil: window.start - nowAbs,
      }
    }
  })

  if (!next) {
    const dayIndex = allDays.findIndex((item) => item.key === day.key)
    const tomorrow = allDays[(dayIndex + 1) % allDays.length]
    const tomorrowWindows = slotWindows(tomorrow)
    const firstIndex = tomorrowWindows.findIndex(Boolean)
    const first = tomorrowWindows[firstIndex]
    if (first) {
      next = {
        index: -1,
        slot: tomorrow.slots[firstIndex],
        start: first.start + DAY_MINUTES,
        end: first.end + DAY_MINUTES,
        duration: first.end - first.start,
        minutesUntil: first.start + DAY_MINUTES - nowAbs,
        dayTitle: tomorrow.title,
      }
    }
  }

  return { current, next, past }
}
