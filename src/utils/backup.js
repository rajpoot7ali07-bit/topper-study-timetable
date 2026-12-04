import { normalizeLabs } from './labs.js'
import { normalizeTracker } from './topics.js'
import { dateKeyOf } from './planDay.js'

const BACKUP_KEY = 'timetable-last-backup'

/** Remembers the last export so the tracker can nudge when a backup is overdue. */
export function markBackupTaken(date = new Date()) {
  try {
    localStorage.setItem(BACKUP_KEY, String(date.getTime()))
  } catch (error) {
    /* storage may be unavailable */
  }
}

export function daysSinceBackup(now = Date.now()) {
  try {
    const raw = localStorage.getItem(BACKUP_KEY)
    if (!raw) return null
    const diff = now - Number(raw)
    return Number.isFinite(diff) ? Math.floor(diff / 86400000) : null
  } catch (error) {
    return null
  }
}

/** One CSV cell, quoted only when it needs to be. Shared by every export. */
export const csvCell = (value) => {
  const text = String(value ?? '')
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function downloadFile(filename, content, type) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/** One backup file for the whole app: revision topics plus both lab modules. */
export function trackerToJSON(tracker, labs = null) {
  const payload = {
    app: 'topper-study-timetable',
    version: 3,
    exportedAt: new Date().toISOString(),
    tracker,
  }
  if (labs) payload.labs = labs
  return JSON.stringify(payload, null, 2)
}

export function trackerToCSV(tracker, subjects) {
  const day = (timestamp) => new Date(timestamp).toISOString().slice(0, 10)

  const rows = [
    ['Subject', 'Level', 'Topic', 'Section', 'Status', 'Revision date', 'Revisions', 'Last revised', 'Notes'],
  ]
  subjects.forEach(({ name, level }) => {
    ;(tracker[name] || []).forEach((topic) => {
      const revisions = topic.revisions || []
      rows.push([
        name,
        level,
        topic.name,
        topic.section || '',
        topic.status === 'done' || revisions.length ? 'Completed' : 'Pending',
        topic.dueDate || '',
        revisions.length,
        revisions.length ? day(revisions[revisions.length - 1]) : '',
        topic.notes || '',
      ])
    })
  })
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

/**
 * Accepts this app's backups (with or without the wrapper) and older v2 files.
 * Returns clean tracker data plus optional lab data; never throws on junk.
 */
export function parseTrackerFile(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch (error) {
    return null
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const rawTracker = data.tracker && typeof data.tracker === 'object' ? data.tracker : data
  const tracker = normalizeTracker(rawTracker)
  const count = Object.values(tracker).reduce((total, list) => total + list.length, 0)
  if (!count) return null

  return { tracker, labs: data.labs ? normalizeLabs(data.labs) : null }
}

export function backupFileName(extension) {
  return `timetable-tracker-${dateKeyOf(new Date())}.${extension}`
}
