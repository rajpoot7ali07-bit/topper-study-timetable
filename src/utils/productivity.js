import { uid } from './id.js'
import { dateKeyOf, shiftDateKey } from './planDay.js'
import { isDateKey, weekStartKey } from './academic.js'
import { TAIL_CUTOFF } from './time.js'
import { clockMinutes } from './planner.js'

/**
 * Tasks, deadlines and productivity preferences. Stored beside the planner,
 * never inside it, so timetable edits and personal planning cannot overwrite
 * each other. Everything is optional and every saved field keeps its value.
 */

export const PRODUCTIVITY_KEY = 'timetable-productivity-v1'

export const TASK_PRIORITIES = [
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' },
]

export const DEADLINE_KINDS = [
  { id: 'exam', label: 'Exam' },
  { id: 'quiz', label: 'Quiz' },
  { id: 'assignment', label: 'Assignment' },
  { id: 'presentation', label: 'Presentation' },
  { id: 'project', label: 'Project' },
]

export const PREP_STATUSES = [
  { id: 'not-started', label: 'Not started' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'ready', label: 'Ready' },
]

export const DEFAULT_PRODUCTIVITY_SETTINGS = {
  weekStart: 'monday',
  timeFormat: '24',
  defaultView: 'today',
  defaultTaskMinutes: 30,
  notifications: {
    enabled: true,
    study: true,
    deadlines: true,
    labs: true,
    focus: true,
    leadMinutes: 15,
  },
  quietHours: { enabled: false, start: '22:00', end: '07:00' },
  dashboard: { tasks: true, deadlines: true, focus: true, diet: true },
}

const PRIORITY_IDS = new Set(TASK_PRIORITIES.map((entry) => entry.id))
const KIND_IDS = new Set(DEADLINE_KINDS.map((entry) => entry.id))
const PREP_IDS = new Set(PREP_STATUSES.map((entry) => entry.id))

const text = (value, max = 240) => (typeof value === 'string' ? value.slice(0, max) : '')
const num = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}
const isClock = (value) => clockMinutes(value) !== null

export function createDefaultProductivity() {
  return {
    version: 1,
    tasks: [],
    deadlines: [],
    settings: {
      ...DEFAULT_PRODUCTIVITY_SETTINGS,
      notifications: { ...DEFAULT_PRODUCTIVITY_SETTINGS.notifications },
      quietHours: { ...DEFAULT_PRODUCTIVITY_SETTINGS.quietHours },
      dashboard: { ...DEFAULT_PRODUCTIVITY_SETTINGS.dashboard },
    },
  }
}

function normalizeTask(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const title = text(raw.title, 120).trim()
  if (!title) return null
  const status = raw.status === 'done' ? 'done' : 'open'
  return {
    id: text(raw.id, 60) || uid('task'),
    title,
    subject: text(raw.subject, 60),
    date: isDateKey(raw.date) ? raw.date : '',
    start: isClock(raw.start) ? raw.start : '',
    duration: Math.min(600, Math.max(5, Math.round(num(raw.duration) || 30))),
    priority: PRIORITY_IDS.has(raw.priority) ? raw.priority : 'medium',
    status,
    notes: text(raw.notes, 600),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : index,
    completedAt: Number.isFinite(raw.completedAt) ? raw.completedAt : null,
    postponed: Math.min(50, Math.round(num(raw.postponed))),
    movedFrom: isDateKey(raw.movedFrom) ? raw.movedFrom : '',
  }
}

function normalizeDeadline(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const title = text(raw.title, 120).trim()
  if (!title || !isDateKey(raw.date)) return null
  return {
    id: text(raw.id, 60) || uid('deadline'),
    title,
    kind: KIND_IDS.has(raw.kind) ? raw.kind : 'assignment',
    subject: text(raw.subject, 60),
    date: raw.date,
    time: isClock(raw.time) ? raw.time : '',
    priority: PRIORITY_IDS.has(raw.priority) ? raw.priority : 'medium',
    prep: PREP_IDS.has(raw.prep) ? raw.prep : 'not-started',
    notes: text(raw.notes, 600),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : index,
  }
}

function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const notifications = source.notifications && typeof source.notifications === 'object' ? source.notifications : {}
  const quiet = source.quietHours && typeof source.quietHours === 'object' ? source.quietHours : {}
  const dashboard = source.dashboard && typeof source.dashboard === 'object' ? source.dashboard : {}
  return {
    weekStart: source.weekStart === 'sunday' ? 'sunday' : 'monday',
    timeFormat: source.timeFormat === '12' ? '12' : '24',
    defaultView: ['today', 'planner', 'productivity'].includes(source.defaultView)
      ? source.defaultView
      : 'today',
    defaultTaskMinutes: Math.min(240, Math.max(5, Math.round(num(source.defaultTaskMinutes) || 30))),
    notifications: {
      enabled: notifications.enabled !== false,
      study: notifications.study !== false,
      deadlines: notifications.deadlines !== false,
      labs: notifications.labs !== false,
      focus: notifications.focus !== false,
      leadMinutes: Math.min(240, Math.max(0, Math.round(num(notifications.leadMinutes ?? 15)))),
    },
    quietHours: {
      enabled: Boolean(quiet.enabled),
      start: isClock(quiet.start) ? quiet.start : '22:00',
      end: isClock(quiet.end) ? quiet.end : '07:00',
    },
    dashboard: {
      tasks: dashboard.tasks !== false,
      deadlines: dashboard.deadlines !== false,
      focus: dashboard.focus !== false,
      diet: dashboard.diet !== false,
    },
  }
}

/** Never invents tasks or deadlines: an empty save stays empty. */
export function normalizeProductivity(raw) {
  if (!raw || typeof raw !== 'object') return createDefaultProductivity()
  const tasks = Array.isArray(raw.tasks) ? raw.tasks.map(normalizeTask).filter(Boolean).slice(0, 2000) : []
  const deadlines = Array.isArray(raw.deadlines)
    ? raw.deadlines.map(normalizeDeadline).filter(Boolean).slice(0, 500)
    : []
  return { version: 1, tasks, deadlines, settings: normalizeSettings(raw.settings) }
}

export function loadProductivity() {
  try {
    const raw = localStorage.getItem(PRODUCTIVITY_KEY)
    return normalizeProductivity(raw ? JSON.parse(raw) : null)
  } catch (error) {
    return createDefaultProductivity()
  }
}

export function saveProductivity(value) {
  try {
    localStorage.setItem(PRODUCTIVITY_KEY, JSON.stringify(normalizeProductivity(value)))
  } catch (error) {
    /* storage may be unavailable */
  }
}

/* ---------------- tasks ---------------- */

const priorityRank = (priority) =>
  priority === 'high' ? 0 : priority === 'low' ? 2 : 1

// Before 4 AM belongs to the plan day's tail, matching the timetable.
export const planMinutes = (clock) => {
  const value = clockMinutes(clock)
  return value === null ? null : value < TAIL_CUTOFF ? value + 1440 : value
}

export function taskWindow(task) {
  const start = planMinutes(task?.start)
  if (start === null) return null
  return { start, end: start + Math.max(5, Number(task?.duration) || 30) }
}

export function taskDateTime(task) {
  const clock = task?.start || '23:59'
  const time = clockMinutes(clock)
  if (!isDateKey(task?.date) || time === null) return null
  const [year, month, day] = task.date.split('-').map(Number)
  return new Date(year, month - 1, day, Math.floor(time / 60), time % 60)
}

export function isTaskMissed(task, now = new Date()) {
  if (!task || task.status === 'done') return false
  const at = taskDateTime(task)
  return Boolean(at && at.getTime() < now.getTime())
}

export function sortTasks(tasks) {
  return [...(tasks || [])].sort((a, b) => {
    if ((a.status === 'done') !== (b.status === 'done')) return a.status === 'done' ? 1 : -1
    const dateOrder = String(a.date).localeCompare(String(b.date))
    if (dateOrder) return dateOrder
    const timeOrder = String(a.start || '99:99').localeCompare(String(b.start || '99:99'))
    if (timeOrder) return timeOrder
    return priorityRank(a.priority) - priorityRank(b.priority)
  })
}

export function taskStats(tasks, todayKey) {
  const list = tasks || []
  return {
    open: list.filter((task) => task.status !== 'done').length,
    done: list.filter((task) => task.status === 'done').length,
    today: list.filter((task) => task.date === todayKey && task.status !== 'done').length,
    missed: list.filter((task) => task.status !== 'done' && task.date && task.date < todayKey).length,
  }
}

/* ---------------- schedule conflicts & free slots ---------------- */

const BUSY_TYPES = new Set(['class', 'study', 'night', 'sleep'])
const TASKABLE_TYPES = new Set(['rest'])

// Resolved timetable slots always carry absolute plan-day minutes.
function slotWindow(slot) {
  if (!slot || !Number.isFinite(slot.start) || !Number.isFinite(slot.end)) return null
  return slot.end > slot.start ? { start: slot.start, end: slot.end } : null
}

const overlaps = (a, b) => a.start < b.end && a.end > b.start

/** What a proposed task time actually collides with, for the warning line. */
export function conflictsFor({ day, tasks = [], dateKey, start, end, excludeId = null }) {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return []
  const from = start < TAIL_CUTOFF ? start + 1440 : start
  const window = { start: from, end: from + (end - start) }
  const clashes = []
  ;(day?.slots || []).forEach((slot) => {
    const range = slotWindow(slot)
    if (!range || !BUSY_TYPES.has(slot.type)) return
    if (overlaps(window, range)) {
      clashes.push({
        kind: 'slot',
        label: slot.label,
        time: slot.time,
        type: slot.type,
        severe: slot.type !== 'sleep',
      })
    }
  })
  tasks
    .filter((task) => task.id !== excludeId && task.date === dateKey && task.status !== 'done')
    .forEach((task) => {
      const range = taskWindow(task)
      if (range && overlaps(window, range)) {
        clashes.push({ kind: 'task', label: task.title, time: task.start, severe: true })
      }
    })
  return clashes
}

/**
 * Available rest blocks (and real gaps) that fit a task. Sleep, classes and
 * study blocks are never offered, so a suggestion cannot eat a study session.
 */
export function freeSlots(day, duration, { afterMinutes = 0 } = {}) {
  const span = Math.max(5, Number(duration) || 30)
  const busy = (day?.slots || [])
    .map((slot) => ({ slot, range: slotWindow(slot) }))
    .filter((entry) => entry.range && BUSY_TYPES.has(entry.slot.type))
    .map((entry) => entry.range)
    .sort((a, b) => a.start - b.start)

  const candidates = []
  ;(day?.slots || []).forEach((slot) => {
    if (!TASKABLE_TYPES.has(slot.type)) return
    const range = slotWindow(slot)
    if (!range) return
    const start = Math.max(range.start, afterMinutes)
    if (range.end - start >= span) {
      candidates.push({ start, end: start + span, time: slot.time, label: slot.label })
    }
  })

  // Gaps between busy blocks are usable too: nothing else is planned there.
  for (let index = 0; index < busy.length - 1; index += 1) {
    const from = Math.max(busy[index].end, afterMinutes)
    const to = busy[index + 1].start
    if (to - from >= span) candidates.push({ start: from, end: from + span, time: '', label: 'Free gap' })
  }

  return candidates
    .sort((a, b) => a.start - b.start)
    .filter((candidate) => !busy.some((range) => overlaps(candidate, range)))
}

/** Earliest free slot that does not clash with another open task. */
export function suggestSlot({ day, tasks = [], dateKey, duration, excludeId = null, afterMinutes = 0 }) {
  const candidates = freeSlots(day, duration, { afterMinutes })
  for (const candidate of candidates) {
    const start = candidate.start % 1440
    const end = start + Math.max(5, duration)
    const clashes = conflictsFor({ day, tasks, dateKey, start, end, excludeId })
    if (!clashes.length) return { ...candidate, start, end }
  }
  return null
}

/* ---------------- deadlines ---------------- */

export function deadlineDateTime(deadline) {
  if (!isDateKey(deadline?.date)) return null
  const time = deadline.time ? clockMinutes(deadline.time) : null
  const [year, month, day] = deadline.date.split('-').map(Number)
  return new Date(year, month - 1, day, time === null ? 23 : Math.floor(time / 60), time === null ? 59 : time % 60)
}

export function deadlineCountdown(deadline, now = new Date()) {
  const at = deadlineDateTime(deadline)
  if (!at) return null
  const diff = at.getTime() - now.getTime()
  // Calendar days, not 24-hour slices: a deadline three dates away reads "3 days".
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dueStart = new Date(at.getFullYear(), at.getMonth(), at.getDate())
  const days = Math.round((dueStart.getTime() - dayStart.getTime()) / 86400000)
  if (diff < 0) {
    const late = Math.max(1, -days)
    return { diff, days, state: 'past', label: late === 1 ? 'Overdue' : `${late} days overdue` }
  }
  if (days <= 0) return { diff, days: 0, state: 'today', label: 'Due today' }
  if (days === 1) return { diff, days, state: 'soon', label: 'Tomorrow' }
  return { diff, days, state: days <= 7 ? 'soon' : 'later', label: `${days} days remaining` }
}

export function sortDeadlines(deadlines) {
  return [...(deadlines || [])].sort((a, b) => {
    const left = deadlineDateTime(a)?.getTime() ?? Infinity
    const right = deadlineDateTime(b)?.getTime() ?? Infinity
    if (left !== right) return left - right
    return priorityRank(a.priority) - priorityRank(b.priority)
  })
}

export function nextDeadlines(deadlines, now = new Date(), limit = 5) {
  const todayKey = dateKeyOf(now)
  return sortDeadlines(deadlines).filter((deadline) => deadline.date >= todayKey).slice(0, limit)
}

export function activeDeadlineCount(deadlines, now = new Date()) {
  const todayKey = dateKeyOf(now)
  return (deadlines || []).filter((deadline) => deadline.date >= todayKey).length
}

/* ---------------- display & quiet hours ---------------- */

/** 24-hour storage, 12- or 24-hour display chosen in Settings. */
export function formatClock(clock, format = '24') {
  const minutes = clockMinutes(clock)
  if (minutes === null) return clock || ''
  if (format !== '12') {
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  }
  const hour = Math.floor(minutes / 60) % 12 || 12
  return `${hour}:${String(minutes % 60).padStart(2, '0')} ${minutes >= 720 ? 'PM' : 'AM'}`
}

export function durationLabel(minutes) {
  const value = Math.max(0, Math.round(Number(minutes) || 0))
  if (value < 60) return `${value} min`
  const hours = Math.floor(value / 60)
  const rest = value % 60
  return rest ? `${hours}h ${rest}m` : `${hours}h`
}

export function inQuietHours(quiet, date = new Date()) {
  if (!quiet?.enabled) return false
  const start = clockMinutes(quiet.start)
  const end = clockMinutes(quiet.end)
  if (start === null || end === null || start === end) return false
  const now = date.getHours() * 60 + date.getMinutes()
  return start < end ? now >= start && now < end : now >= start || now < end
}

/** The seven date keys of a week that starts on Monday or Sunday. */
export function weekKeysFor(dateKey, weekStart = 'monday') {
  const monday = weekStartKey(dateKey)
  const start = weekStart === 'sunday' ? shiftDateKey(monday, -1) : monday
  return Array.from({ length: 7 }, (_, index) => shiftDateKey(start, index))
}
