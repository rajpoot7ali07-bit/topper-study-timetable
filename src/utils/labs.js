import { LABS, LAB_SLOT_TYPES, PREP_STATUSES, REPORT_STATUSES } from '../data.js'
import { dateKeyOf, parseDateKey, shiftDateKey, weekDates } from './planDay.js'
import { formatClock } from './time.js'
import { uid } from './id.js'

export const LABS_KEY = 'timetable-labs-v1'

const SLOT_TYPE_IDS = new Set(LAB_SLOT_TYPES.map((type) => type.id))
const PREP_IDS = new Set(PREP_STATUSES.map((status) => status.id))
const REPORT_IDS = new Set(REPORT_STATUSES.map((status) => status.id))

const MAX_TEXT = 400
const MAX_LONG_TEXT = 4000

function text(value, max = MAX_TEXT) {
  return typeof value === 'string' ? value.slice(0, max) : ''
}

function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function isClock(value) {
  return typeof value === 'string' && /^\d{2}:\d{2}$/.test(value)
}

function clockMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || ''))
  if (!match) return null
  return Math.min(23, Number(match[1])) * 60 + Math.min(59, Number(match[2]))
}

/* ---------- defaults ---------- */

export function emptyPractical(number = '01') {
  return {
    id: uid('prac'),
    number: String(number).padStart(2, '0'),
    title: '',
    objective: '',
    topics: '',
    prep: 'not-started',
    done: false,
    notes: '',
    commands: '',
    expected: '',
    report: 'not-started',
    deadline: '',
    checklist: [],
    createdAt: Date.now(),
  }
}

export function emptySlot(overrides = {}) {
  return {
    id: uid('slot'),
    practicalId: '',
    title: '',
    date: dateKeyOf(new Date()),
    start: '09:00',
    end: '10:30',
    type: 'prep',
    prep: 'not-started',
    done: false,
    createdAt: Date.now(),
    ...overrides,
  }
}

export function emptyLab() {
  return { practicals: [], slots: [] }
}

export function createEmptyLabs() {
  return {
    version: 1,
    labs: LABS.reduce((acc, lab) => {
      acc[lab.id] = emptyLab()
      return acc
    }, {}),
  }
}

/* ---------- loading / saving ---------- */

function normalizeChecklist(raw) {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item) => item && typeof item.text === 'string' && item.text.trim())
    .map((item) => ({
      id: typeof item.id === 'string' && item.id ? item.id : uid('check'),
      text: item.text.trim().slice(0, 200),
      done: Boolean(item.done),
    }))
}

function normalizePractical(raw, index) {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('prac'),
    number: isClock(raw.number) || /^\d+$/.test(raw.number || '')
      ? String(raw.number).padStart(2, '0')
      : String(index + 1).padStart(2, '0'),
    title: text(raw.title),
    objective: text(raw.objective, MAX_LONG_TEXT),
    topics: text(raw.topics, MAX_LONG_TEXT),
    prep: PREP_IDS.has(raw.prep) ? raw.prep : 'not-started',
    done: Boolean(raw.done),
    notes: text(raw.notes, MAX_LONG_TEXT),
    commands: text(raw.commands, MAX_LONG_TEXT),
    expected: text(raw.expected, MAX_LONG_TEXT),
    report: REPORT_IDS.has(raw.report) ? raw.report : 'not-started',
    deadline: isDateKey(raw.deadline) ? raw.deadline : '',
    checklist: normalizeChecklist(raw.checklist),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  }
}

function normalizeSlot(raw) {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('slot'),
    practicalId: typeof raw.practicalId === 'string' ? raw.practicalId : '',
    title: text(raw.title, 200),
    date: isDateKey(raw.date) ? raw.date : dateKeyOf(new Date()),
    start: isClock(raw.start) ? raw.start : '09:00',
    end: isClock(raw.end) ? raw.end : '10:30',
    type: SLOT_TYPE_IDS.has(raw.type) ? raw.type : 'prep',
    prep: PREP_IDS.has(raw.prep) ? raw.prep : 'not-started',
    done: Boolean(raw.done),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  }
}

function uniqueIds(list) {
  const seen = new Set()
  return list.map((item) => {
    if (!seen.has(item.id)) {
      seen.add(item.id)
      return item
    }
    return { ...item, id: uid('dup') }
  })
}

/**
 * Reads stored lab data without ever discarding fields it does not know about
 * for the records it keeps, so a later upgrade can migrate them forward.
 */
export function normalizeLabs(raw) {
  const out = createEmptyLabs()
  const source = raw && typeof raw === 'object' && raw.labs ? raw.labs : raw
  if (!source || typeof source !== 'object') return out

  LABS.forEach((lab) => {
    const entry = source[lab.id]
    if (!entry || typeof entry !== 'object') return
    const practicals = uniqueIds(
      (Array.isArray(entry.practicals) ? entry.practicals : [])
        .map((item, index) => normalizePractical(item, index))
        .filter(Boolean)
    )
    out.labs[lab.id] = {
      practicals,
      slots: uniqueIds(
        (Array.isArray(entry.slots) ? entry.slots : []).map(normalizeSlot).filter(Boolean)
      ),
    }
  })

  return out
}

export function loadLabs() {
  try {
    const raw = localStorage.getItem(LABS_KEY)
    return raw ? normalizeLabs(JSON.parse(raw)) : createEmptyLabs()
  } catch (error) {
    return createEmptyLabs()
  }
}

export function saveLabs(labs) {
  localStorage.setItem(LABS_KEY, JSON.stringify(labs))
}

/* ---------- progress ---------- */

export function practicalStats(lab = emptyLab()) {
  const total = lab.practicals.length
  const done = lab.practicals.filter((practical) => practical.done).length
  return {
    total,
    done,
    remaining: total - done,
    pct: total ? Math.round((done / total) * 100) : 0,
  }
}

export function overallLabStats(labs) {
  let total = 0
  let done = 0
  LABS.forEach((lab) => {
    const stats = practicalStats(labs?.labs?.[lab.id])
    total += stats.total
    done += stats.done
  })
  return { total, done, remaining: total - done, pct: total ? Math.round((done / total) * 100) : 0 }
}

export function practicalLabel(practical) {
  if (!practical) return ''
  const number = practical.number ? `Practical ${practical.number}` : 'Practical'
  return practical.title ? `${number} — ${practical.title}` : number
}

export function practicalById(lab, id) {
  return (lab?.practicals || []).find((practical) => practical.id === id) || null
}

/* ---------- slot timing ---------- */

export function slotMinutes(slot) {
  const start = clockMinutes(slot?.start)
  const end = clockMinutes(slot?.end)
  if (start === null || end === null) return 0
  return end > start ? end - start : end + 1440 - start
}

/** Absolute start/end timestamps for a slot, using its own date and clocks. */
export function slotRange(slot) {
  const base = parseDateKey(slot?.date || dateKeyOf(new Date())).getTime()
  const startMinutes = clockMinutes(slot?.start) ?? 0
  const duration = slotMinutes(slot) || 60
  const start = base + startMinutes * 60000
  return { start, end: start + duration * 60000 }
}

/** 'done' | 'live' | 'missed' | 'upcoming' — derived, never stored twice. */
export function slotState(slot, now = Date.now()) {
  if (slot?.done) return 'done'
  const { start, end } = slotRange(slot)
  if (now >= start && now < end) return 'live'
  if (now >= end) return 'missed'
  return 'upcoming'
}

/** Every slot from both labs, flattened and time-ordered. */
export function labItems(labs) {
  const items = []
  LABS.forEach((lab) => {
    const data = labs?.labs?.[lab.id]
    if (!data) return
    data.slots.forEach((slot) => {
      const range = slotRange(slot)
      items.push({
        lab,
        slot,
        start: range.start,
        end: range.end,
        minutes: slotMinutes(slot),
        practical: practicalById(data, slot.practicalId),
      })
    })
  })
  return items.sort((a, b) => a.start - b.start)
}

export function slotsOn(labs, dateKey) {
  return labItems(labs).filter((item) => item.slot.date === dateKey)
}

export function nextSlotForLab(labs, labId, now = Date.now()) {
  return (
    labItems(labs)
      .filter((item) => item.lab.id === labId && !item.slot.done && item.end > now)
      .sort((a, b) => a.start - b.start)[0] || null
  )
}

/** The live lab slot, else the next one, else one that just ended unmarked. */
export function labCountdown(labs, now = Date.now()) {
  const items = labItems(labs)

  // A slot marked done stops being "in progress", even while its window runs.
  const live = items.find((item) => !item.slot.done && now >= item.start && now < item.end)
  if (live) {
    return {
      ...live,
      mode: 'live',
      endsIn: Math.round((live.end - now) / 1000),
      progress: Math.min(1, Math.max(0, (now - live.start) / Math.max(1, live.end - live.start))),
    }
  }

  const next = items.find((item) => item.start > now && !item.slot.done)
  if (next) {
    return {
      ...next,
      mode: 'next',
      startsIn: Math.round((next.start - now) / 1000),
      minutesUntil: Math.ceil((next.start - now) / 60000),
    }
  }

  const recent = items
    .filter((item) => now >= item.end && !item.slot.done && now - item.end < 8 * 3600000)
    .sort((a, b) => b.end - a.end)[0]
  if (recent) {
    return {
      ...recent,
      mode: 'recent',
      minutesAgo: Math.floor((now - recent.end) / 60000),
    }
  }

  return null
}

export function slotClockRange(slot) {
  const start = clockMinutes(slot?.start) ?? 0
  const duration = slotMinutes(slot) || 60
  return { startLabel: formatClock(start), endLabel: formatClock(start + duration) }
}

/** "Today", "Tomorrow" or "Thu 27 Nov". */
export function slotDayLabel(item, now = Date.now()) {
  const when = new Date(item.start)
  const today = dateKeyOf(new Date(now))
  const tomorrow = dateKeyOf(new Date(now + 86400000))
  const key = dateKeyOf(when)
  if (key === today) return 'Today'
  if (key === tomorrow) return 'Tomorrow'
  return when.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

/** "Today · 3:00 PM" for the dashboard cards. */
export function slotWhenLabel(item, now = Date.now()) {
  const when = new Date(item.start)
  return `${slotDayLabel(item, now)} · ${formatClock(when.getHours() * 60 + when.getMinutes())}`
}

export function weekSlotMatrix(labs, dateKey) {
  const dates = weekDates(dateKey)
  const items = labItems(labs)
  return Object.entries(dates).map(([dayKey, key]) => ({
    dayKey,
    dateKey: key,
    items: items.filter((item) => item.slot.date === key),
  }))
}

/** Practical deadlines in the next `days` days, submitted reports excluded. */
export function upcomingDeadlines(labs, fromDateKey, days = 7) {
  const until = shiftDateKey(fromDateKey, days)
  const list = []
  LABS.forEach((lab) => {
    ;(labs?.labs?.[lab.id]?.practicals || []).forEach((practical) => {
      if (!practical.deadline) return
      if (practical.deadline < fromDateKey || practical.deadline > until) return
      if (practical.report === 'submitted') return
      list.push({ lab, practical })
    })
  })
  return list.sort((a, b) => a.practical.deadline.localeCompare(b.practical.deadline))
}
