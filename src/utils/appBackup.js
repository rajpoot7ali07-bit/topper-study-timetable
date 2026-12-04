import { LABS } from '../data.js'
import { normalizeLabs, saveLabs } from './labs.js'
import { normalizeTracker, saveTracker } from './topics.js'
import { normalizePlanner, savePlanner } from './planner.js'
import { normalizeProductivity, saveProductivity } from './productivity.js'
import { sanitizeFocusSettings, saveFocusLog, saveFocusSettings, saveFocusStats } from './focus.js'
import { saveProgress } from './progress.js'
import { csvCell, downloadFile } from './backup.js'
import { dateKeyOf } from './planDay.js'
import { loadExams, normalizeExams, saveExams } from './exams.js'
import { allPhotos, isPhotoData, replaceAllPhotos } from './photoStore.js'

/**
 * Whole-app backup: every store the app actually writes. Restoring validates
 * first, writes only the sections the file contains, and then reloads so every
 * view reads the same restored data.
 */

const APP_ID = 'topper-study-timetable'
const BACKUP_VERSION = 2

export function buildBackup({ planner, tracker, labs, productivity, progress, focus }) {
  return {
    app: APP_ID,
    kind: 'full-backup',
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      planner,
      tracker,
      labs,
      productivity,
      progress,
      focus: {
        settings: focus?.settings || null,
        stats: focus?.stats || null,
        log: Array.isArray(focus?.log) ? focus.log.slice(-100) : [],
      },
      exams: loadExams(),
      // The user's own food photos, keyed by food id.
      foodPhotos: allPhotos(),
    },
  }
}

export function downloadBackup(payload) {
  downloadFile(`topper-backup-${dateKeyOf(new Date())}.json`, JSON.stringify(payload, null, 2), 'application/json')
}

/** Validates and normalizes a backup file; throws with a readable reason. */
export function parseBackup(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch (error) {
    throw new Error('That file is not valid JSON. Choose a backup exported from this app.')
  }
  if (!parsed || typeof parsed !== 'object' || parsed.app !== APP_ID) {
    throw new Error('This file was not exported by Topper Study Timetable.')
  }
  if (!parsed.data || typeof parsed.data !== 'object') {
    throw new Error('The backup has no data section.')
  }
  const source = parsed.data
  const known = ['planner', 'tracker', 'labs', 'productivity', 'progress']
  if (!known.some((key) => source[key] && typeof source[key] === 'object')) {
    throw new Error('The backup contains no timetable, tracker, lab or task data.')
  }

  const next = {}
  if (source.planner) next.planner = normalizePlanner(source.planner)
  if (source.tracker) next.tracker = normalizeTracker(source.tracker)
  if (source.labs) next.labs = normalizeLabs(source.labs)
  if (source.productivity) next.productivity = normalizeProductivity(source.productivity)
  if (source.progress) next.progress = source.progress
  if (source.exams && typeof source.exams === 'object') next.exams = normalizeExams(source.exams)

  const focus = source.focus && typeof source.focus === 'object' ? source.focus : null
  if (focus) {
    next.focus = {
      settings: focus.settings ? sanitizeFocusSettings(focus.settings) : null,
      stats: focus.stats && Number.isFinite(Number(focus.stats.completed))
        ? { completed: Math.max(0, Math.round(Number(focus.stats.completed))) }
        : null,
      log: Array.isArray(focus.log) ? focus.log.slice(-100) : null,
    }
  }

  if (source.foodPhotos && typeof source.foodPhotos === 'object') {
    next.foodPhotos = Object.fromEntries(
      Object.entries(source.foodPhotos).filter(([key, value]) => typeof key === 'string' && isPhotoData(value))
    )
  }

  const counts = {
    photos: next.foodPhotos ? Object.keys(next.foodPhotos).length : 0,
    tasks: next.productivity?.tasks.length || 0,
    deadlines: next.productivity?.deadlines.length || 0,
    topics: Object.values(next.tracker || {}).reduce((total, list) => total + (list?.length || 0), 0),
    labs: LABS.reduce(
      (total, lab) => total + (next.labs?.labs?.[lab.id]?.practicals?.length || 0),
      0
    ),
  }

  return { data: next, counts, exportedAt: parsed.exportedAt || '' }
}

/**
 * Photos are restored first (they are async); a backup without a photo
 * section leaves the current photos untouched.
 */
export async function applyBackupWithPhotos(data) {
  if (data.foodPhotos) await replaceAllPhotos(data.foodPhotos)
  applyBackup(data)
}

/** Writes only what the file contained; untouched stores keep their data. */
export function applyBackup(data) {
  if (data.planner) savePlanner(data.planner)
  if (data.tracker) saveTracker(data.tracker)
  if (data.labs) saveLabs(data.labs)
  if (data.productivity) saveProductivity(data.productivity)
  if (data.progress) saveProgress(data.progress)
  if (data.exams) saveExams(data.exams)
  if (data.focus?.settings) saveFocusSettings(data.focus.settings)
  if (data.focus?.stats) saveFocusStats(data.focus.stats)
  if (Array.isArray(data.focus?.log)) saveFocusLog(data.focus.log)
}

const csvText = (rows) => rows.map((row) => row.map(csvCell).join(',')).join('\n')

export function timetableCsv(days = [], progress = {}) {
  const rows = [['Date', 'Day', 'Time', 'Type', 'Activity', 'Status']]
  days.forEach(({ dateKey, day }) => {
    if (!day) return
    const done = new Set(progress?.[dateKey]?.done || [])
    const skipped = new Set(progress?.[dateKey]?.skipped || [])
    day.slots.forEach((slot, index) => {
      rows.push([
        dateKey,
        day.title,
        slot.time,
        slot.type,
        slot.label,
        done.has(index) ? 'done' : skipped.has(index) ? 'skipped' : '',
      ])
    })
  })
  return csvText(rows)
}

export function tasksCsv(tasks = []) {
  const rows = [['Title', 'Subject', 'Date', 'Start', 'Minutes', 'Priority', 'Status', 'Postponed', 'Notes']]
  tasks.forEach((task) => {
    rows.push([
      task.title,
      task.subject,
      task.date,
      task.start,
      task.duration,
      task.priority,
      task.status,
      task.postponed || 0,
      task.notes,
    ])
  })
  return csvText(rows)
}
