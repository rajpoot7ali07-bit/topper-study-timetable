import { SUBJECTS, createDefaultTracker } from '../data.js'
import { uid } from './id.js'

const MAX_NAME = 200

function isDateKey(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export function emptyTopic(overrides = {}) {
  return {
    id: uid('topic'),
    name: '',
    section: '',
    notes: '',
    dueDate: '',
    status: 'pending',
    revisions: [],
    createdAt: Date.now(),
    ...overrides,
  }
}

/** A topic counts as done once it was revised or explicitly completed. */
export function isTopicDone(topic) {
  return topic?.status === 'done' || (topic?.revisions?.length || 0) > 0
}

/**
 * Old records only had `name` and `revisions`; anything a later version added is
 * kept, and missing fields are filled in so every topic renders the same way.
 */
export function normalizeTopic(raw) {
  if (!raw || typeof raw !== 'object') return null
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_NAME) : ''
  if (!name) return null
  return {
    ...raw,
    id: typeof raw.id === 'string' && raw.id ? raw.id : uid('topic'),
    name,
    section: typeof raw.section === 'string' ? raw.section.slice(0, MAX_NAME) : '',
    notes: typeof raw.notes === 'string' ? raw.notes.slice(0, 4000) : '',
    dueDate: isDateKey(raw.dueDate) ? raw.dueDate : '',
    status: raw.status === 'done' ? 'done' : 'pending',
    revisions: Array.isArray(raw.revisions)
      ? raw.revisions.filter((value) => Number.isFinite(value))
      : [],
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
  }
}

function emptyTracker() {
  return SUBJECTS.reduce((acc, subject) => {
    acc[subject.name] = []
    return acc
  }, {})
}

/** Keeps every subject and every saved topic; never replaces data with samples. */
export function normalizeTracker(raw) {
  const out = emptyTracker()
  const source = raw && typeof raw === 'object' && raw.tracker ? raw.tracker : raw
  if (!source || typeof source !== 'object' || Array.isArray(source)) return out

  Object.entries(source).forEach(([subject, topics]) => {
    if (!Array.isArray(topics)) return
    out[subject] = topics.map(normalizeTopic).filter(Boolean)
  })

  SUBJECTS.forEach(({ name }) => {
    if (!out[name]) out[name] = []
  })

  return out
}

export function loadTracker() {
  try {
    const raw = localStorage.getItem('timetable-tracker-v2')
    // A first run starts from the sample DSA topics; saved data is never reseeded.
    return raw ? normalizeTracker(JSON.parse(raw)) : normalizeTracker(createDefaultTracker())
  } catch (error) {
    return normalizeTracker(createDefaultTracker())
  }
}

export function saveTracker(tracker) {
  localStorage.setItem('timetable-tracker-v2', JSON.stringify(tracker))
}

/** Adds only topics whose name is not already present in that subject. */
export function mergeTrackers(current, incoming) {
  const next = { ...current }
  Object.entries(incoming || {}).forEach(([subject, topics]) => {
    const existing = next[subject] || []
    const names = new Set(existing.map((topic) => topic.name.trim().toLowerCase()))
    const additions = (topics || []).filter(
      (topic) => !names.has(topic.name.trim().toLowerCase())
    )
    next[subject] = [...existing, ...additions]
  })
  return normalizeTracker(next)
}

export function trackerStats(tracker) {
  let total = 0
  let done = 0
  Object.values(tracker || {}).forEach((topics) => {
    ;(topics || []).forEach((topic) => {
      total += 1
      if (isTopicDone(topic)) done += 1
    })
  })
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 }
}

export function topicNameTaken(tracker, subject, name, ignoreId = null) {
  const needle = name.trim().toLowerCase()
  return (tracker?.[subject] || []).some(
    (topic) => topic.id !== ignoreId && topic.name.trim().toLowerCase() === needle
  )
}

/** Validation shared by the add and edit forms. */
export function validateTopic({ tracker, subject, name, dueDate, editingId = null }) {
  const clean = String(name || '').trim()
  if (!clean) return { ok: false, error: 'Topic name is required.' }
  if (clean.length > MAX_NAME) return { ok: false, error: 'Topic name is too long.' }
  if (dueDate && !isDateKey(dueDate)) return { ok: false, error: 'Revision date is not valid.' }
  if (topicNameTaken(tracker, subject, clean, editingId)) {
    return { ok: false, error: `“${clean}” is already in ${subject}.` }
  }
  return { ok: true, value: clean }
}
