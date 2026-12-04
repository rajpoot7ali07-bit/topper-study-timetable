import { CATEGORIES, DAYS, DEFAULT_SUBJECTS, applySubjects } from '../data.js'
import { TAIL_CUTOFF, formatClock, formatDuration, parseSlotTime } from './time.js'
import { dateKeyOf } from './planDay.js'
import {
  DAY_KEYS,
  academicMeta,
  defaultSemester,
  isDateKey,
  semesterWeeks,
  weekdayOf,
  weekNumberFor,
  weekStartKey,
} from './academic.js'
import { detectSubject } from './stats.js'
import { uid } from './id.js'
import { THEME_IDS } from './themes.js'
import { createDefaultDiet, normalizeDiet } from './diet.js'
import { loadProgress } from './progress.js'

/**
 * The recurring planner. A single activity is a weekly rule (which weekdays,
 * which weeks, what time); a date's timetable is generated from those rules and
 * then adjusted by overrides. Nothing is hardcoded per week, so the schedule
 * keeps producing the next Monday forever.
 */

export const PLANNER_KEY = 'timetable-planner-v1'

const TYPE_IDS = new Set(CATEGORIES.map((category) => category.id))
const RECURRENCES = new Set(['weekly', 'biweekly', 'weeks'])
export const WORK_TYPES = new Set(['class', 'study', 'night'])

// Hero atmosphere defaults. These live with the rest of the plan settings, so
// they persist, travel in a backup and can be edited in Settings → Sky & weather.
export const DEFAULT_SKY = {
  liveWeather: true,
  location: null,
  sunMoon: true,
  cloudMotion: true,
  rainIntensity: 1,
  lightning: 1,
  galaxy: true,
  galaxyTheme: false,
  reducedMotion: false,
  simulation: 'off',
  // Manual theme library. Auto mode is always the default on a fresh plan.
  themeMode: 'auto',
  themeId: 'auto',
  defaultThemeId: 'auto',
  favourites: [],
  transition: 0.6,
}

const SKY_SIMULATIONS = new Set([
  'off',
  'clear',
  'partly',
  'overcast',
  'rain',
  'storm',
  'fog',
  'snow',
  'snow-heavy',
  'sleet',
])

const DEFAULT_SETTINGS = {
  studyMinutes: 90,
  breakMinutes: 15,
  wakeTime: '06:00',
  sleepTime: '23:00',
  nightOwlDays: ['Wed', 'Fri'],
  recommendRest: true,
  recommendDrinks: true,
  recommendFood: true,
  customDrinks: [],
  customFoods: [],
  customActivities: [],
  sky: { ...DEFAULT_SKY },
  diet: createDefaultDiet(),
  subjects: DEFAULT_SUBJECTS,
  calmMode: false,
  theme: { mode: 'fixed', fixed: 'midnight', day: 'journal', night: 'midnight' },
}

export const THEMES = [
  { id: 'midnight', name: 'Midnight Glass', dark: true },
  { id: 'cyber', name: 'Cyber Terminal', dark: true },
  { id: 'coding', name: 'Coding', dark: true },
  { id: 'maths', name: 'Maths Chalkboard', dark: true },
  { id: 'network', name: 'Computer Networks', dark: true },
  { id: 'ai', name: 'Artificial Intelligence', dark: true },
  { id: 'journal', name: 'Warm Journal', dark: false },
]
const THEME_IDS_UI = THEMES.map((theme) => theme.id)

/** Fixed theme, or Auto: a light theme while the sun is up and a dark one after. */
export function normalizeThemeSetting(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  // Clean Light was replaced by the Computer Networks theme.
  const pick = (value, fallback) => {
    const id = value === 'light' ? 'network' : value
    return THEME_IDS_UI.includes(id) ? id : fallback
  }
  return {
    mode: source.mode === 'auto' ? 'auto' : 'fixed',
    fixed: pick(source.fixed, 'midnight'),
    day: source.day === 'light' ? 'journal' : pick(source.day, 'journal'),
    night: pick(source.night, 'midnight'),
  }
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Subjects from Admin: unique names, a level, keywords and revision days. */
export function normalizeSubjects(raw) {
  if (!Array.isArray(raw)) return DEFAULT_SUBJECTS
  const seen = new Set()
  const list = raw
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => ({
      name: text(entry.name, 40).trim(),
      level: entry.level === 'Minor' ? 'Minor' : 'Major',
      keywords: (Array.isArray(entry.keywords) ? entry.keywords : String(entry.keywords || '').split(','))
        .map((word) => text(String(word), 40).trim())
        .filter(Boolean)
        .slice(0, 12),
      revisionDays: (Array.isArray(entry.revisionDays) ? entry.revisionDays : []).filter((day) => WEEKDAYS.includes(day)),
    }))
    .filter((entry) => {
      const key = entry.name.toLowerCase()
      if (!entry.name || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 20)
  return list.length ? list : DEFAULT_SUBJECTS
}

function normalizeSky(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const lat = Number(source.location?.lat)
  const lon = Number(source.location?.lon)
  const location =
    Number.isFinite(lat) && Number.isFinite(lon)
      ? {
          name: text(source.location.name, 80) || 'Selected location',
          lat: Math.max(-90, Math.min(90, lat)),
          lon: Math.max(-180, Math.min(180, lon)),
          source: source.location.source === 'device' ? 'device' : 'manual',
        }
      : null
  const level = (value) => Math.min(1, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 1))
  const defaultThemeId = THEME_IDS.includes(source.defaultThemeId) ? source.defaultThemeId : 'auto'
  const savedThemeId = THEME_IDS.includes(source.themeId) ? source.themeId : null
  // A manual plan whose saved theme is gone loads the visitor's default.
  const themeId = savedThemeId ?? (source.themeMode === 'manual' ? defaultThemeId : 'auto')
  const favourites = Array.isArray(source.favourites)
    ? [...new Set(source.favourites.filter((id) => THEME_IDS.includes(id)))]
    : []
  const transition = Number.isFinite(Number(source.transition))
    ? Math.min(1, Math.max(0, Number(source.transition)))
    : 0.6

  return {
    liveWeather: source.liveWeather !== false,
    location,
    sunMoon: source.sunMoon !== false,
    cloudMotion: source.cloudMotion !== false,
    rainIntensity: level(source.rainIntensity),
    lightning: level(source.lightning),
    galaxy: source.galaxy !== false,
    galaxyTheme: Boolean(source.galaxyTheme),
    reducedMotion: Boolean(source.reducedMotion),
    simulation: SKY_SIMULATIONS.has(source.simulation) ? source.simulation : 'off',
    themeMode: source.themeMode === 'manual' && themeId !== 'auto' ? 'manual' : 'auto',
    themeId,
    defaultThemeId,
    favourites,
    transition,
  }
}

const text = (value, max = 240) => (typeof value === 'string' ? value.slice(0, max) : '')

export function clockMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim())
  if (!match) return null
  const hour = Number(match[1])
  const minute = Number(match[2])
  if (hour > 23 || hour < 0 || minute > 59 || minute < 0) return null
  return hour * 60 + minute
}

export function minutesClock(total) {
  const minutes = ((Math.round(Number(total) || 0) % 1440) + 1440) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(
    2,
    '0'
  )}`
}

export function isPointSlot(slot) {
  return Boolean(slot?.point) || slot?.end === slot?.start
}

export function slotMinutesOf(slot) {
  if (!slot) return 0
  if (typeof slot.start === 'number' && typeof slot.end === 'number') {
    return Math.max(0, slot.end - slot.start)
  }
  const range = parseSlotTime(slot.time)
  if (!range || range.point) return 0
  return Math.max(0, range.end - range.start)
}

/** Absolute plan-day minutes for an activity's clock strings. */
function absRange(startStr, endStr, point) {
  const start = clockMinutes(startStr) ?? 0
  const rawEnd = point ? start + 1 : clockMinutes(endStr) ?? start + 30
  let from = start
  let to = point ? start + 1 : rawEnd
  if (to <= from) to += 1440
  if (from < TAIL_CUTOFF) {
    from += 1440
    to += 1440
  }
  return { start: from, end: to }
}

function displayRange(startStr, endStr, point) {
  const start = clockMinutes(startStr) ?? 0
  if (point) return formatClock(start)
  return `${formatClock(start)}–${formatClock(clockMinutes(endStr) ?? start)}`
}

/* ---------------- defaults ---------------- */

/**
 * The current week template becomes the seed recurring schedule: one weekly rule
 * per existing row, with stable ids so later edits target the same rows.
 */
export function seedActivities() {
  const activities = []

  DAYS.forEach((day) => {
    day.slots.forEach((slot, index) => {
      const range = parseSlotTime(slot.time)
      if (!range) return
      const start = ((range.start % 1440) + 1440) % 1440
      const end = range.point ? start : ((range.end % 1440) + 1440) % 1440
      activities.push({
        id: `seed-${day.key}-${index}`,
        title: slot.label,
        type: slot.type,
        days: [day.key],
        start: minutesClock(start),
        end: minutesClock(end),
        point: Boolean(range.point),
        recurrence: 'weekly',
        weeks: [],
        subject: detectSubject(slot.label) || '',
        rest: {},
        createdAt: index,
      })
    })
  })

  return activities
}

/**
 * Version of the built-in weekly plan. 2 = early-morning night owl (Wed + Fri:
 * sleep 10:30 PM, wake 2:15 AM, study from 2:30 AM, recovery nap next day).
 * 3 = every day carries named revision blocks: "Revision (spaced)" in the
 * morning, "Revision (same day)" at night, "Revision (weekly)" at weekends.
 */
export const SCHEDULE_VERSION = 3

export function createDefaultPlanner(todayKey = dateKeyOf(new Date())) {
  return {
    version: 2,
    scheduleVersion: SCHEDULE_VERSION,
    semester: defaultSemester(todayKey),
    settings: { ...DEFAULT_SETTINGS, sky: { ...DEFAULT_SKY }, diet: createDefaultDiet() },
    activities: seedActivities(),
    overrides: [],
    extras: [],
    snapshots: {},
    archived: [],
  }
}

/* ---------------- loading / saving ---------------- */

function normalizeRest(raw) {
  if (!raw || typeof raw !== 'object') return {}
  return {
    drink: text(raw.drink, 120),
    food: text(raw.food, 120),
    activity: text(raw.activity, 160),
    note: text(raw.note, 300),
  }
}

function normalizeActivity(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const start = clockMinutes(raw.start)
  if (start === null) return null
  const point = Boolean(raw.point)
  const end = point ? start : clockMinutes(raw.end) ?? start + 30
  const days = (Array.isArray(raw.days) ? raw.days : [raw.day]).filter((day) =>
    DAY_KEYS.includes(day)
  )

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('act'),
    title: text(raw.title) || 'Untitled activity',
    type: TYPE_IDS.has(raw.type) ? raw.type : 'study',
    days: days.length ? [...new Set(days)] : ['Mon'],
    start: minutesClock(start),
    end: minutesClock(end),
    point,
    recurrence: RECURRENCES.has(raw.recurrence) ? raw.recurrence : 'weekly',
    weeks: Array.isArray(raw.weeks)
      ? [...new Set(raw.weeks.map(Number).filter((n) => Number.isFinite(n) && n > 0 && n < 100))]
      : [],
    subject: text(raw.subject, 60),
    rest: normalizeRest(raw.rest),
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : index,
    // 'always' · 'teaching' (not in exam weeks, holidays or vacations) · 'exams' (exam weeks only)
    examMode: ['teaching', 'exams'].includes(raw.examMode) ? raw.examMode : 'always',
  }
}

function normalizeExtra(raw) {
  if (!raw || typeof raw !== 'object' || !isDateKey(raw.date)) return null
  const start = clockMinutes(raw.start)
  if (start === null) return null
  const point = Boolean(raw.point)
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('once'),
    date: raw.date,
    title: text(raw.title) || 'One-off activity',
    type: TYPE_IDS.has(raw.type) ? raw.type : 'study',
    start: minutesClock(start),
    end: minutesClock(point ? start : clockMinutes(raw.end) ?? start + 30),
    point,
    rest: normalizeRest(raw.rest),
  }
}

function normalizeFrozenSlot(raw) {
  if (!raw || typeof raw !== 'object') return null
  const time = text(raw.time, 40)
  if (!time) return null
  const range = parseSlotTime(time)
  if (!range) return null
  return {
    id: text(raw.id, 120) || uid('slot'),
    activityId: text(raw.activityId, 120),
    isExtra: Boolean(raw.isExtra),
    time,
    label: text(raw.label) || 'Activity',
    type: TYPE_IDS.has(raw.type) ? raw.type : 'study',
    start: Number.isFinite(raw.start) ? raw.start : range.start,
    end: Number.isFinite(raw.end) ? raw.end : range.end,
    point: Boolean(raw.point ?? range.point),
    subject: text(raw.subject, 60),
    rest: normalizeRest(raw.rest),
  }
}

function normalizeOverride(raw) {
  if (!raw || typeof raw !== 'object') return null
  if (typeof raw.activityId !== 'string' || !raw.activityId) return null
  const scope = raw.scope === 'future' ? 'future' : 'occurrence'
  const date = scope === 'future' ? raw.from : raw.date
  if (!isDateKey(date)) return null
  const entry = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('ov'),
    activityId: raw.activityId,
    scope,
    patch: raw.patch && typeof raw.patch === 'object' ? raw.patch : {},
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  }
  if (scope === 'future') entry.from = date
  else entry.date = date
  if (raw.cancelled) entry.cancelled = true
  return entry
}

function normalizeWeekList(value, total = 60) {
  if (!Array.isArray(value)) return []
  return [
    ...new Set(
      value
        .map(Number)
        .filter((number) => Number.isFinite(number) && number >= 1 && number <= total)
    ),
  ].sort((a, b) => a - b)
}

export function normalizePlanner(raw) {
  const fallback = createDefaultPlanner()
  if (!raw || typeof raw !== 'object') return fallback

  const semesterRaw = raw.semester && typeof raw.semester === 'object' ? raw.semester : {}
  const totalWeeks = semesterWeeks(semesterRaw)
  const semester = {
    name: text(semesterRaw.name, 60) || fallback.semester.name,
    startDate: isDateKey(semesterRaw.startDate)
      ? semesterRaw.startDate
      : fallback.semester.startDate,
    weeks: totalWeeks,
    holidays: (Array.isArray(semesterRaw.holidays) ? semesterRaw.holidays : [])
      .filter((item) => item && isDateKey(item.date))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : uid('hol'),
        date: item.date,
        label: text(item.label, 80),
      })),
    vacations: (Array.isArray(semesterRaw.vacations) ? semesterRaw.vacations : [])
      .filter((item) => item && isDateKey(item.from) && isDateKey(item.to))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : uid('vac'),
        from: item.from,
        to: item.to,
        label: text(item.label, 80),
      })),
    examWeeks: normalizeWeekList(semesterRaw.examWeeks, totalWeeks),
    midtermWeeks: normalizeWeekList(semesterRaw.midtermWeeks, totalWeeks),
    finalWeeks: normalizeWeekList(semesterRaw.finalWeeks, totalWeeks),
  }

  const settingsRaw = raw.settings && typeof raw.settings === 'object' ? raw.settings : {}
  const settings = {
    ...DEFAULT_SETTINGS,
    ...settingsRaw,
    studyMinutes: Math.min(240, Math.max(10, Number(settingsRaw.studyMinutes) || 90)),
    breakMinutes: Math.min(90, Math.max(3, Number(settingsRaw.breakMinutes) || 15)),
    wakeTime: clockMinutes(settingsRaw.wakeTime) === null ? '06:00' : settingsRaw.wakeTime,
    sleepTime: clockMinutes(settingsRaw.sleepTime) === null ? '23:00' : settingsRaw.sleepTime,
    nightOwlDays: Array.isArray(settingsRaw.nightOwlDays)
      ? settingsRaw.nightOwlDays.filter((day) => DAY_KEYS.includes(day))
      : DEFAULT_SETTINGS.nightOwlDays,
    customDrinks: Array.isArray(settingsRaw.customDrinks)
      ? settingsRaw.customDrinks.map((item) => text(item, 80)).filter(Boolean)
      : [],
    customFoods: Array.isArray(settingsRaw.customFoods)
      ? settingsRaw.customFoods.map((item) => text(item, 80)).filter(Boolean)
      : [],
    customActivities: Array.isArray(settingsRaw.customActivities)
      ? settingsRaw.customActivities.map((item) => text(item, 100)).filter(Boolean)
      : [],
    recommendRest: settingsRaw.recommendRest !== false,
    recommendDrinks: settingsRaw.recommendDrinks !== false,
    recommendFood: settingsRaw.recommendFood !== false,
    sky: normalizeSky(settingsRaw.sky),
    diet: normalizeDiet(settingsRaw.diet),
    subjects: normalizeSubjects(settingsRaw.subjects),
    calmMode: settingsRaw.calmMode === true,
    theme: normalizeThemeSetting(settingsRaw.theme),
  }
  // Every module reads the subject list through data.js; keep it current.
  applySubjects(settings.subjects)

  const activities = Array.isArray(raw.activities)
    ? raw.activities.map((item, index) => normalizeActivity(item, index)).filter(Boolean)
    : fallback.activities

  const snapshots = {}
  if (raw.snapshots && typeof raw.snapshots === 'object') {
    Object.entries(raw.snapshots).forEach(([dateKey, slots]) => {
      if (!isDateKey(dateKey) || !Array.isArray(slots)) return
      snapshots[dateKey] = slots.map(normalizeFrozenSlot).filter(Boolean)
    })
  }

  return {
    version: 2,
    scheduleVersion: Number(raw.scheduleVersion) || 1,
    semester,
    settings,
    activities,
    overrides: (Array.isArray(raw.overrides) ? raw.overrides : [])
      .map(normalizeOverride)
      .filter(Boolean),
    extras: (Array.isArray(raw.extras) ? raw.extras : []).map(normalizeExtra).filter(Boolean),
    snapshots,
    archived: Array.isArray(raw.archived) ? raw.archived : [],
  }
}

export function loadPlanner() {
  try {
    const raw = localStorage.getItem(PLANNER_KEY)
    if (!raw) {
      // Pin the first visit's week as week 1, so week numbers never drift just
      // because the app was opened again on a later date.
      const planner = createDefaultPlanner()
      localStorage.setItem(PLANNER_KEY, JSON.stringify(planner))
      return planner
    }
    const planner = normalizePlanner(JSON.parse(raw))
    if (planner.scheduleVersion < SCHEDULE_VERSION) {
      const migrated = migrateWeeklyPlan(planner, loadProgress())
      try {
        localStorage.setItem(PLANNER_KEY, JSON.stringify(migrated))
      } catch (error) {
        /* the in-memory plan still uses the new week */
      }
      return migrated
    }
    return planner
  } catch (error) {
    return createDefaultPlanner()
  }
}

/**
 * Moves a saved plan onto the current built-in week. Days that already have
 * ticks are frozen first with the rows they had, so history never changes.
 * Rows the user added themselves are kept; the built-in rows (seed-*) and
 * edits pinned to them are replaced. A class row keeps the "runs in" choice
 * (teaching weeks / exam weeks) the user set in Admin.
 */
export function migrateWeeklyPlan(planner, progress = {}, todayKey = dateKeyOf(new Date())) {
  const past = Object.keys(progress || {}).filter((key) => isDateKey(key) && key < todayKey)
  const frozen = past.length ? freezeDates(planner, past, todayKey) : planner
  const isSeed = (id) => typeof id === 'string' && id.startsWith('seed-')
  const oldSeeds = frozen.activities.filter((activity) => isSeed(activity.id))
  const keepMode = (activity) => {
    const match = oldSeeds.find(
      (old) => old.title === activity.title && old.type === activity.type && old.days.join() === activity.days.join()
    )
    return match?.examMode && match.examMode !== 'always' ? { ...activity, examMode: match.examMode } : activity
  }
  const seeds = seedActivities().map((activity, index) => keepMode(normalizeActivity(activity, index)))
  return {
    ...frozen,
    scheduleVersion: SCHEDULE_VERSION,
    activities: [...frozen.activities.filter((activity) => !isSeed(activity.id)), ...seeds],
    overrides: frozen.overrides.filter((override) => !isSeed(override.activityId)),
    settings: {
      ...frozen.settings,
      nightOwlDays: ['Wed', 'Fri'],
      wakeTime: '06:00',
      sleepTime: '23:00',
    },
  }
}

export function savePlanner(planner) {
  localStorage.setItem(PLANNER_KEY, JSON.stringify(planner))
}

/* ---------------- recurring generation ---------------- */

/** Exam weeks, holidays and vacations decide whether a row runs this date. */
function activeForPeriod(activity, meta) {
  const mode = activity.examMode || 'always'
  if (mode === 'always' || !meta) return true
  const examPeriod = Boolean(meta.exam || meta.midterm || meta.finals)
  if (mode === 'exams') return examPeriod
  // 'teaching': university rows pause in exam weeks and on days off.
  return !examPeriod && !meta.holiday && !meta.vacation
}

function activeForWeek(activity, weekNumber) {
  const recurrence = activity.recurrence || 'weekly'
  if (recurrence === 'biweekly') return (Math.max(1, weekNumber) - 1) % 2 === 0
  if (recurrence === 'weeks') {
    if (!activity.weeks?.length) return true
    return activity.weeks.includes(weekNumber)
  }
  return true
}

function patchFor(planner, activityId, dateKey) {
  let patch = null
  ;(planner.overrides || []).forEach((override) => {
    if (override.activityId !== activityId) return
    const matches =
      override.scope === 'occurrence'
        ? override.date === dateKey
        : override.scope === 'future'
          ? override.from <= dateKey
          : false
    if (!matches) return
    patch = { ...(patch || {}), ...(override.patch || {}) }
    if (override.cancelled) patch.__cancelled = true
  })
  return patch
}

/**
 * Display title: drops raw minute counts such as "(90)" or "(120)" that older
 * plan rows carry in their names — the time range already shows the length.
 * Stored titles are untouched, so editing in the planner shows the original.
 */
export function cleanTitle(title) {
  return String(title || '')
    .replace(/\s*\(\d{2,3}\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Wake and sleep clock for one resolved day, read from its own rows. */
export function dayWakeSleep(day) {
  const slots = day?.slots || []
  const first = slots[0]
  const sleep = [...slots].reverse().find((slot) => slot.type === 'sleep')
  // A day that opens inside a night-owl session (blocks running since the
  // 2:15 AM wake of the night before) has no wake row of its own.
  const owlMorning = Boolean(first && first.type === 'night' && first.start < 12 * 60)
  return {
    wake: first && first.start < 12 * 60 && !owlMorning ? first.start : null,
    sleep: sleep ? sleep.start : null,
    owlMorning,
  }
}

function slotFrom(activityId, dateKey, fields, isExtra = false) {
  const start = clockMinutes(fields.start)
  if (start === null) return null
  const point = Boolean(fields.point)
  const range = absRange(fields.start, fields.end, point)
  return {
    id: `${activityId}@${dateKey}`,
    activityId,
    isExtra,
    time: displayRange(fields.start, fields.end, point),
    label: cleanTitle(fields.title) || 'Activity',
    type: TYPE_IDS.has(fields.type) ? fields.type : 'study',
    start: range.start,
    end: range.end,
    point,
    subject: fields.subject || '',
    rest: normalizeRest(fields.rest),
  }
}

function buildSlots(planner, dateKey, weekNumber, meta = null) {
  const weekday = weekdayOf(dateKey)
  const slots = []

  ;(planner.activities || []).forEach((activity) => {
    const patch = patchFor(planner, activity.id, dateKey)
    const merged = { ...activity, ...(patch || {}) }
    const days = merged.days?.length ? merged.days : [weekday]
    if (!days.includes(weekday)) return
    if (patch?.__cancelled) return
    if (!activeForWeek(merged, weekNumber)) return
    if (!activeForPeriod(merged, meta)) return

    const slot = slotFrom(activity.id, dateKey, merged)
    if (slot) slots.push(slot)
  })

  ;(planner.extras || []).forEach((extra) => {
    if (extra.date !== dateKey) return
    const slot = slotFrom(extra.id, dateKey, extra, true)
    if (slot) slots.push(slot)
  })

  return slots.sort((a, b) => a.start - b.start || a.end - b.end)
}

function summaryLine(slots) {
  const study = slots.filter((slot) => WORK_TYPES.has(slot.type))
  const minutes = study.reduce((total, slot) => total + slotMinutesOf(slot), 0)
  const first = slots[0]
  const sleep = [...slots].reverse().find((slot) => slot.type === 'sleep')
  const owlEnd = first && first.type === 'night' && first.start < 12 * 60
    ? Math.max(...slots.filter((slot) => slot.type === 'night' && slot.start < 12 * 60).map((slot) => slot.end))
    : null
  const wake = owlEnd !== null
    ? ` · night owl until ${formatClock(owlEnd)}`
    : first && first.start < 12 * 60
      ? ` · wake ${formatClock(first.start)}`
      : ''
  const lightsOut = sleep ? ` · sleep ${formatClock(sleep.start)}` : ''
  return `${formatDuration(minutes)} classes + study · ${slots.length} slots${wake}${lightsOut}`
}

/** The full timetable for one calendar date, including academic metadata. */
export function resolveDay(planner, dateKey) {
  const meta = academicMeta(planner, dateKey)
  const frozen = planner?.snapshots?.[dateKey]
  const slots = Array.isArray(frozen)
    ? frozen
    : buildSlots(planner, dateKey, meta.weekNumber, meta)
  const key = weekdayOf(dateKey)
  const base = DAYS.find((day) => day.key === key)

  return {
    key,
    dateKey,
    title: base?.title || key,
    subtitle: base?.subtitle || '',
    owl: (planner?.settings?.nightOwlDays || []).includes(key),
    total: summaryLine(slots),
    slots,
    meta,
  }
}

export function resolveWeek(planner, weekStart, weekDatesMap) {
  return DAY_KEYS.map((key) => resolveDay(planner, weekDatesMap[key]))
}

/**
 * Freezes dates that are already in the past, so a later change to the
 * recurring schedule can never rewrite what a completed day looked like.
 */
export function freezeDates(planner, dateKeys, todayKey) {
  const snapshots = { ...(planner.snapshots || {}) }
  let changed = false

  dateKeys.forEach((dateKey) => {
    if (!isDateKey(dateKey) || dateKey >= todayKey || snapshots[dateKey]) return
    const week = weekNumberFor(dateKey, planner.semester)
    snapshots[dateKey] = buildSlots(planner, dateKey, week, academicMeta(planner, dateKey))
    changed = true
  })

  return changed ? { ...planner, snapshots } : planner
}

/* ---------------- editing ---------------- */

export function applyActivityEdit(planner, { activityId, dateKey, fields, scope }) {
  if (!activityId) return planner

  if (scope === 'all') {
    return {
      ...planner,
      activities: planner.activities.map((activity) =>
        activity.id === activityId ? { ...activity, ...fields } : activity
      ),
    }
  }

  // Weekdays describe a recurring pattern, not a single date.
  const patch = { ...fields }
  delete patch.days

  const override =
    scope === 'future'
      ? {
          id: uid('ov'),
          activityId,
          scope: 'future',
          from: dateKey,
          patch,
          createdAt: Date.now(),
        }
      : {
          id: uid('ov'),
          activityId,
          scope: 'occurrence',
          date: dateKey,
          patch,
          createdAt: Date.now(),
        }

  return { ...planner, overrides: [...planner.overrides, override] }
}

export function applyActivityDelete(planner, { activityId, dateKey, scope }) {
  if (!activityId) return planner

  if (scope === 'all') {
    return {
      ...planner,
      activities: planner.activities.filter((activity) => activity.id !== activityId),
      overrides: planner.overrides.filter((override) => override.activityId !== activityId),
    }
  }

  const override =
    scope === 'future'
      ? {
          id: uid('ov'),
          activityId,
          scope: 'future',
          from: dateKey,
          cancelled: true,
          patch: {},
          createdAt: Date.now(),
        }
      : {
          id: uid('ov'),
          activityId,
          scope: 'occurrence',
          date: dateKey,
          cancelled: true,
          patch: {},
          createdAt: Date.now(),
        }

  return { ...planner, overrides: [...planner.overrides, override] }
}

export function addActivity(planner, fields) {
  const activity = normalizeActivity(
    {
      ...fields,
      id: uid('act'),
      days: fields.days?.length ? fields.days : [DAY_KEYS[0]],
      createdAt: Date.now(),
    },
    (planner.activities?.length || 0) + 1
  )
  if (!activity) return planner
  return { ...planner, activities: [...planner.activities, activity] }
}

export function addExtra(planner, dateKey, fields) {
  const extra = normalizeExtra({ ...fields, id: uid('once'), date: dateKey })
  if (!extra) return planner
  return { ...planner, extras: [...planner.extras, extra] }
}

export function updateExtra(planner, extraId, fields) {
  return {
    ...planner,
    extras: planner.extras.map((extra) =>
      extra.id === extraId
        ? normalizeExtra({
            ...extra,
            ...fields,
            id: extra.id,
            date: extra.date,
            days: undefined,
          }) || extra
        : extra
    ),
  }
}

export function removeExtra(planner, extraId) {
  return { ...planner, extras: planner.extras.filter((extra) => extra.id !== extraId) }
}

export function updateActivityRest(planner, { activityId, extraId, rest }) {
  if (extraId) {
    return {
      ...planner,
      extras: planner.extras.map((extra) =>
        extra.id === extraId ? { ...extra, rest: normalizeRest(rest) } : extra
      ),
    }
  }
  return {
    ...planner,
    activities: planner.activities.map((activity) =>
      activity.id === activityId ? { ...activity, rest: normalizeRest(rest) } : activity
    ),
  }
}

export function updateSettings(planner, patch) {
  return { ...planner, settings: { ...planner.settings, ...patch } }
}

export function updateSemester(planner, patch) {
  const next = { ...planner.semester, ...patch }
  // Week numbers and recurring rules are Monday-based, so week 1 starts Monday.
  if (patch.startDate) next.startDate = weekStartKey(patch.startDate)
  return { ...planner, semester: next }
}

export function archiveSemester(planner, semester) {
  return {
    ...planner,
    archived: [
      ...(planner.archived || []),
      {
        ...planner.semester,
        activities: planner.activities,
        archivedAt: Date.now(),
      },
    ],
    semester,
    // Past-date edits and one-off events belong to the semester that just ended.
    overrides: [],
    extras: [],
  }
}

/**
 * Deep-night window for the hero galaxy, derived from the planner's own night
 * blocks on the configured night-owl days — never from a second fixed schedule.
 */
export function nightOwlWindow(planner) {
  const owlDays = new Set(planner?.settings?.nightOwlDays?.length ? planner.settings.nightOwlDays : DAY_KEYS)
  const blocks = []

  ;(planner?.activities || []).forEach((activity) => {
    if (activity.type !== 'night') return
    const days = activity.days?.length ? activity.days : []
    if (!days.some((day) => owlDays.has(day))) return
    const start = clockMinutes(activity.start)
    const end = clockMinutes(activity.end)
    if (start === null || end === null) return
    const range = absRange(activity.start, activity.end, activity.point)
    blocks.push({ start: range.start, end: range.end })
  })

  if (!blocks.length) return null
  blocks.sort((a, b) => a.start - b.start)
  const starts = [...new Set(blocks.map((block) => block.start))]

  return {
    start: starts[0],
    deep: starts[2] ?? starts[starts.length - 1],
    end: Math.max(...blocks.map((block) => block.end)),
  }
}
