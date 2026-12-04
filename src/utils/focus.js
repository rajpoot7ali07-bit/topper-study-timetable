// Focus Mode persistence: timer settings, the in-flight session, the Pomodoro
// cycle count and a small completed-session log. Stored locally, like progress.
const SETTINGS_KEY = 'topper.focus.settings.v1'
const SESSION_KEY = 'topper.focus.session.v1'
const STATS_KEY = 'topper.focus.stats.v1'
const LOG_KEY = 'topper.focus.log.v1'

export const DEFAULT_FOCUS_SETTINGS = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
}

function read(key) {
  try {
    return localStorage.getItem(key)
  } catch (error) {
    return null
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch (error) {
    /* storage may be unavailable */
  }
}

function clampMinutes(value, fallback, max = 180) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(1, number))
}

export function sanitizeFocusSettings(input) {
  return {
    focusMinutes: clampMinutes(input?.focusMinutes, DEFAULT_FOCUS_SETTINGS.focusMinutes),
    shortBreakMinutes: clampMinutes(input?.shortBreakMinutes, DEFAULT_FOCUS_SETTINGS.shortBreakMinutes, 60),
    longBreakMinutes: clampMinutes(input?.longBreakMinutes, DEFAULT_FOCUS_SETTINGS.longBreakMinutes, 90),
    longBreakEvery: clampMinutes(input?.longBreakEvery, DEFAULT_FOCUS_SETTINGS.longBreakEvery, 12),
  }
}

export function loadFocusSettings() {
  try {
    const parsed = JSON.parse(read(SETTINGS_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_FOCUS_SETTINGS }
    return sanitizeFocusSettings(parsed)
  } catch (error) {
    return { ...DEFAULT_FOCUS_SETTINGS }
  }
}

export function saveFocusSettings(settings) {
  write(SETTINGS_KEY, JSON.stringify(sanitizeFocusSettings(settings)))
}

export function loadFocusStats() {
  try {
    const parsed = JSON.parse(read(STATS_KEY) || 'null')
    const completed = Number(parsed?.completed)
    return { completed: Number.isFinite(completed) ? Math.max(0, Math.round(completed)) : 0 }
  } catch (error) {
    return { completed: 0 }
  }
}

export function saveFocusStats(stats) {
  write(STATS_KEY, JSON.stringify({ completed: Math.max(0, Math.round(Number(stats?.completed) || 0)) }))
}

export function blockKeyOf(block) {
  return `${block?.dateKey}:${block?.dayKey}:${block?.index}`
}

export function loadFocusSession() {
  try {
    const parsed = JSON.parse(read(SESSION_KEY) || 'null')
    if (!parsed || typeof parsed !== 'object') return null
    if (!parsed.block || typeof parsed.blockKey !== 'string') return null
    if (!['work', 'short', 'long'].includes(parsed.phase)) return null
    if (typeof parsed.remaining !== 'number') return null
    return parsed
  } catch (error) {
    return null
  }
}

export function saveFocusSession(session) {
  write(SESSION_KEY, JSON.stringify({ ...session, savedAt: Date.now() }))
}

export function clearFocusSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch (error) {
    /* storage may be unavailable */
  }
}

export function saveFocusLog(entries) {
  const list = Array.isArray(entries) ? entries.filter((entry) => entry && typeof entry === 'object') : []
  write(LOG_KEY, JSON.stringify(list.slice(-100)))
}

/** The saved history, newest last. Entries are plain records, never recomputed. */
export function loadFocusLog() {
  try {
    const parsed = JSON.parse(read(LOG_KEY) || 'null')
    return Array.isArray(parsed) ? parsed.filter((entry) => entry && typeof entry === 'object') : []
  } catch (error) {
    return []
  }
}

/** Keeps the last 100 confirmed focus sessions; never shown as fake progress. */
export function logFocusSession(entry) {
  try {
    const parsed = JSON.parse(read(LOG_KEY) || 'null')
    const list = Array.isArray(parsed) ? parsed : []
    list.push(entry)
    write(LOG_KEY, JSON.stringify(list.slice(-100)))
  } catch (error) {
    /* logging is a nicety, never a requirement */
  }
}

/* ---------------- desktop notifications ---------------- */

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function notificationPermission() {
  return notificationsSupported() ? Notification.permission : 'unsupported'
}

export async function requestFocusNotifications() {
  if (!notificationsSupported()) return 'unsupported'
  if (Notification.permission === 'granted') return 'granted'
  if (Notification.permission === 'denied') return 'denied'
  try {
    return await Notification.requestPermission()
  } catch (error) {
    return 'denied'
  }
}

export function notifyFocus(title, body, tag = 'topper-focus') {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false
  try {
    new Notification(title, { body, tag })
    return true
  } catch (error) {
    /* some browsers only allow notifications from a service worker */
    return false
  }
}

/** Completed sessions and focused minutes for one date. */
export function focusTotals(entries, dateKey) {
  const list = (entries || []).filter((entry) => entry.dateKey === dateKey)
  return {
    sessions: list.length,
    minutes: list.reduce((total, entry) => total + (Number(entry.minutes) || 0), 0),
  }
}
