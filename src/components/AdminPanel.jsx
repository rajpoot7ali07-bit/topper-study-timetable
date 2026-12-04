import { useEffect, useMemo, useState } from 'react'
import { DEFAULT_SUBJECTS } from '../data.js'
import { THEMES, addActivity, applyActivityDelete, applyActivityEdit, clockMinutes, normalizeSubjects, normalizeThemeSetting } from '../utils/planner.js'
import { detectSubject } from '../utils/stats.js'
import { formatClock } from '../utils/time.js'
import { daysSinceBackup } from '../utils/backup.js'
import { allPhotos, usePhotoVersion } from '../utils/photoStore.js'
import { formatDateShort, semesterWeeks, weekNumberFor } from '../utils/academic.js'

/**
 * Admin control panel: the parts of the app that change from one semester to
 * the next — subjects, the university timetable, exam-week behaviour, display
 * and data — in one place. Every change goes through the same planner store as
 * the rest of the app, so past days stay frozen and backups include it all.
 */

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const PIN_KEY = 'topper.admin.pin.v1'
const UNLOCK_KEY = 'topper.admin.unlocked'

const EXAM_MODES = [
  { id: 'always', label: 'Every week' },
  { id: 'teaching', label: 'Teaching weeks only' },
  { id: 'exams', label: 'Exam weeks only' },
]

const TYPE_LABEL = { class: 'Class / practical', study: 'Study', night: 'Night owl', rest: 'Rest', sleep: 'Sleep' }

async function sha256(text) {
  const data = new TextEncoder().encode(text)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const readPin = () => {
  try {
    return localStorage.getItem(PIN_KEY) || ''
  } catch (error) {
    return ''
  }
}

const isUnlocked = () => {
  try {
    return sessionStorage.getItem(UNLOCK_KEY) === 'yes'
  } catch (error) {
    return false
  }
}

function storageUsage() {
  let chars = 0
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      chars += key.length + (localStorage.getItem(key) || '').length
    }
  } catch (error) {
    return null
  }
  return chars
}

const kb = (chars) => (chars === null ? '—' : `${Math.round((chars * 2) / 1024)} KB`)

/* ---------------- PIN lock ---------------- */

function PinGate({ onUnlock }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    const hash = await sha256(pin)
    if (hash === readPin()) {
      try {
        sessionStorage.setItem(UNLOCK_KEY, 'yes')
      } catch (storageError) {
        /* unlock for this render only */
      }
      onUnlock()
    } else {
      setError('Wrong PIN. Try again.')
      setPin('')
    }
  }

  return (
    <section className="admin">
      <form className="panel admin-lock" onSubmit={submit}>
        <p className="eyebrow">Admin · locked</p>
        <h2>Enter your admin PIN</h2>
        <label className="field">
          <span>PIN</span>
          <input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
            autoFocus
          />
        </label>
        {error && (
          <p className="diet-warn" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={pin.length < 4}>
          Unlock
        </button>
      </form>
    </section>
  )
}

function PinSettings() {
  const [hasPin, setHasPin] = useState(Boolean(readPin()))
  const [pin, setPin] = useState('')
  const [notice, setNotice] = useState('')

  const save = async () => {
    if (pin.length < 4) return
    try {
      localStorage.setItem(PIN_KEY, await sha256(pin))
      sessionStorage.setItem(UNLOCK_KEY, 'yes')
      setHasPin(true)
      setPin('')
      setNotice('PIN saved. Admin will ask for it in each new browser session.')
    } catch (error) {
      setNotice('The PIN could not be saved on this device.')
    }
  }

  const remove = () => {
    if (!window.confirm('Remove the admin PIN? Anyone using this browser can then open Admin.')) return
    try {
      localStorage.removeItem(PIN_KEY)
    } catch (error) {
      /* nothing to remove */
    }
    setHasPin(false)
    setNotice('PIN removed.')
  }

  return (
    <div className="admin-pin">
      <label className="field">
        <span>{hasPin ? 'New PIN (4–8 digits)' : 'Set a PIN (4–8 digits)'}</span>
        <input
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 8))}
        />
      </label>
      <div className="admin-row-actions">
        <button type="button" className="btn btn-primary" disabled={pin.length < 4} onClick={save}>
          {hasPin ? 'Change PIN' : 'Set PIN'}
        </button>
        {hasPin && (
          <button type="button" className="btn btn-ghost" onClick={remove}>
            Remove PIN
          </button>
        )}
      </div>
      <p className="form-note">
        The PIN only stops casual changes on a shared device. Everything is stored in this browser,
        so it is not real security — keep backups.
      </p>
      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}
    </div>
  )
}

/* ---------------- subjects ---------------- */

const subjectRows = (subjects) =>
  subjects.map((subject, index) => ({
    key: `row-${index}-${subject.name}`,
    original: subject.name,
    name: subject.name,
    level: subject.level,
    keywords: (subject.keywords || []).join(', '),
    revisionDays: subject.revisionDays || [],
  }))

function SubjectsEditor({ subjects, tracker, onSave }) {
  const [rows, setRows] = useState(() => subjectRows(subjects))
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const savedKey = JSON.stringify(subjectRows(subjects).map(({ key, ...rest }) => rest))
  const draftKey = JSON.stringify(rows.map(({ key, ...rest }) => rest))
  const dirty = savedKey !== draftKey

  // A list changed elsewhere (a restored backup, another tab) replaces the
  // draft; the editor's own save already matches, so its notice stays.
  useEffect(() => {
    setRows(subjectRows(subjects))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey])

  const patch = (key, change) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...change } : row)))

  const toggleDay = (key, day) =>
    setRows((current) =>
      current.map((row) =>
        row.key === key
          ? {
              ...row,
              revisionDays: row.revisionDays.includes(day)
                ? row.revisionDays.filter((entry) => entry !== day)
                : WEEKDAYS.filter((entry) => entry === day || row.revisionDays.includes(entry)),
            }
          : row
      )
    )

  const remove = (row) => {
    const topics = row.original ? (tracker?.[row.original] || []).length : 0
    const message = topics
      ? `Remove "${row.original}"? Its ${topics} tracker topic${topics === 1 ? '' : 's'} stay saved (and in backups) — add the subject again with the same name to bring them back.`
      : `Remove "${row.name || 'this subject'}"?`
    if (!window.confirm(message)) return
    setRows((current) => current.filter((entry) => entry.key !== row.key))
  }

  const add = () =>
    setRows((current) => [
      ...current,
      { key: `new-${Date.now()}`, original: '', name: '', level: 'Minor', keywords: '', revisionDays: [] },
    ])

  const save = () => {
    setError('')
    const names = rows.map((row) => row.name.trim()).filter(Boolean)
    if (!names.length) {
      setError('Keep at least one subject.')
      return
    }
    const lower = names.map((name) => name.toLowerCase())
    if (new Set(lower).size !== lower.length) {
      setError('Two subjects have the same name. Give each subject its own name.')
      return
    }
    const list = normalizeSubjects(
      rows
        .filter((row) => row.name.trim())
        .map((row) => ({
          name: row.name.trim(),
          level: row.level,
          keywords: row.keywords.split(','),
          revisionDays: row.revisionDays,
        }))
    )
    const renames = rows
      .filter((row) => row.original && row.name.trim() && row.original !== row.name.trim())
      .map((row) => ({ from: row.original, to: row.name.trim() }))
    onSave(list, renames)
    setRows(subjectRows(list))
    setNotice(
      renames.length
        ? `Saved. Renamed ${renames.map((entry) => `${entry.from} → ${entry.to}`).join(', ')} everywhere (tracker, timetable, tasks).`
        : 'Subjects saved.'
    )
  }

  return (
    <div className="admin-subjects">
      <div className="admin-table" role="table" aria-label="Subjects">
        {rows.map((row) => (
          <div key={row.key} className="admin-subject" role="row">
            <label className="field">
              <span>Subject</span>
              <input value={row.name} maxLength={40} onChange={(event) => patch(row.key, { name: event.target.value })} />
            </label>
            <label className="field admin-narrow">
              <span>Level</span>
              <select value={row.level} onChange={(event) => patch(row.key, { level: event.target.value })}>
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
              </select>
            </label>
            <label className="field admin-wide">
              <span>Keywords in timetable rows (comma separated)</span>
              <input
                value={row.keywords}
                placeholder="e.g. DSA, data structures"
                onChange={(event) => patch(row.key, { keywords: event.target.value })}
              />
            </label>
            <div className="field admin-days">
              <span>Revision days</span>
              <div className="admin-day-chips" role="group" aria-label={`Revision days for ${row.name || 'subject'}`}>
                {WEEKDAYS.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={`chip chip-filter${row.revisionDays.includes(day) ? ' is-on' : ''}`}
                    aria-pressed={row.revisionDays.includes(day)}
                    onClick={() => toggleDay(row.key, day)}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="btn btn-ghost admin-remove" onClick={() => remove(row)} aria-label={`Remove ${row.name || 'subject'}`}>
              ✕
            </button>
          </div>
        ))}
      </div>
      <div className="admin-row-actions">
        <button type="button" className="btn btn-ghost" onClick={add}>
          + Add subject
        </button>
        <button type="button" className={`btn${dirty ? ' btn-primary' : ''}`} onClick={save} disabled={!dirty}>
          Save subjects
        </button>
        {dirty && (
          <button type="button" className="btn btn-ghost" onClick={() => setRows(subjectRows(subjects))}>
            Discard changes
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            if (window.confirm('Load the starting subject list? Your current list is replaced (tracker topics stay saved).')) {
              setRows(subjectRows(DEFAULT_SUBJECTS))
            }
          }}
        >
          Starting list
        </button>
      </div>
      {error && (
        <p className="diet-warn" role="alert">
          {error}
        </p>
      )}
      {notice && !dirty && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}
    </div>
  )
}

/* ---------------- university timetable ---------------- */

const blankClass = { title: '', days: ['Mon'], start: '08:00', end: '09:30', type: 'class', examMode: 'teaching' }

function ClassForm({ initial, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const set = (change) => setForm((current) => ({ ...current, ...change }))

  const submit = (event) => {
    event.preventDefault()
    const start = clockMinutes(form.start)
    const end = clockMinutes(form.end)
    if (!form.title.trim()) return setError('Give the row a name, e.g. "Class: AI".')
    if (!form.days.length) return setError('Pick at least one day.')
    if (start === null || end === null) return setError('Enter a start and end time.')
    if (end === start) return setError('The end time must differ from the start time.')
    setError('')
    onSubmit({ ...form, title: form.title.trim() })
  }

  return (
    <form className="admin-class-form" onSubmit={submit}>
      <label className="field admin-wide">
        <span>Name</span>
        <input value={form.title} maxLength={120} placeholder="Class: Artificial Intelligence" onChange={(event) => set({ title: event.target.value })} autoFocus />
      </label>
      <label className="field admin-narrow">
        <span>Type</span>
        <select value={form.type} onChange={(event) => set({ type: event.target.value })}>
          {Object.entries(TYPE_LABEL).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="field admin-narrow">
        <span>Start</span>
        <input type="time" value={form.start} onChange={(event) => set({ start: event.target.value })} />
      </label>
      <label className="field admin-narrow">
        <span>End</span>
        <input type="time" value={form.end} onChange={(event) => set({ end: event.target.value })} />
      </label>
      <label className="field admin-narrow">
        <span>Runs in</span>
        <select value={form.examMode} onChange={(event) => set({ examMode: event.target.value })}>
          {EXAM_MODES.map((mode) => (
            <option key={mode.id} value={mode.id}>
              {mode.label}
            </option>
          ))}
        </select>
      </label>
      <div className="field admin-days">
        <span>Days</span>
        <div className="admin-day-chips" role="group" aria-label="Days">
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              className={`chip chip-filter${form.days.includes(day) ? ' is-on' : ''}`}
              aria-pressed={form.days.includes(day)}
              onClick={() =>
                set({
                  days: form.days.includes(day)
                    ? form.days.filter((entry) => entry !== day)
                    : WEEKDAYS.filter((entry) => entry === day || form.days.includes(entry)),
                })
              }
            >
              {day}
            </button>
          ))}
        </div>
      </div>
      {error && (
        <p className="diet-warn admin-full" role="alert">
          {error}
        </p>
      )}
      <div className="admin-row-actions admin-full">
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function ClassTimetable({ planner, onUpdate }) {
  const [scope, setScope] = useState('class')
  const [editing, setEditing] = useState('')
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')

  const rows = useMemo(() => {
    const list = (planner.activities || []).filter((activity) =>
      scope === 'class' ? activity.type === 'class' : scope === 'work' ? ['class', 'study', 'night'].includes(activity.type) : true
    )
    const firstDay = (activity) => Math.min(...activity.days.map((day) => WEEKDAYS.indexOf(day)))
    return [...list].sort(
      (a, b) => firstDay(a) - firstDay(b) || (clockMinutes(a.start) ?? 0) - (clockMinutes(b.start) ?? 0)
    )
  }, [planner.activities, scope])

  const fields = (form) => ({
    title: form.title,
    type: form.type,
    days: form.days,
    start: form.start,
    end: form.end,
    point: false,
    examMode: form.examMode,
    subject: detectSubject(form.title) || '',
  })

  const create = (form) => {
    onUpdate((current) => addActivity(current, { ...fields(form), recurrence: 'weekly', weeks: [], rest: {} }))
    setAdding(false)
    setNotice(`Added “${form.title}”. It repeats every week from now on.`)
  }

  const save = (activity, form) => {
    onUpdate((current) => applyActivityEdit(current, { activityId: activity.id, fields: fields(form), scope: 'all' }))
    setEditing('')
    setNotice(`Saved “${form.title}” for every week. Past days keep what they had.`)
  }

  const remove = (activity) => {
    if (!window.confirm(`Delete “${activity.title}” from every week? Past days keep it in their history.`)) return
    onUpdate((current) => applyActivityDelete(current, { activityId: activity.id, scope: 'all' }))
    setNotice(`Deleted “${activity.title}”.`)
  }

  const setMode = (activity, examMode) =>
    onUpdate((current) => applyActivityEdit(current, { activityId: activity.id, fields: { examMode }, scope: 'all' }))

  return (
    <div className="admin-classes">
      <div className="admin-row-actions">
        <div className="food-view-toggle" role="group" aria-label="Rows to show">
          {[
            ['class', 'University classes'],
            ['work', 'Classes + study'],
            ['all', 'Everything'],
          ].map(([id, label]) => (
            <button key={id} type="button" className={`btn btn-ghost${scope === id ? ' is-on' : ''}`} aria-pressed={scope === id} onClick={() => setScope(id)}>
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditing('')
            setAdding(true)
          }}
        >
          + Add class
        </button>
      </div>

      {adding && (
        <div className="panel admin-edit">
          <ClassForm initial={blankClass} onSubmit={create} onCancel={() => setAdding(false)} submitLabel="Add to every week" />
        </div>
      )}

      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}

      <ul className="admin-class-list">
        {rows.map((activity) =>
          editing === activity.id ? (
            <li key={activity.id} className="panel admin-edit">
              <ClassForm
                initial={{
                  title: activity.title,
                  days: activity.days,
                  start: activity.start,
                  end: activity.end,
                  type: activity.type,
                  examMode: activity.examMode || 'always',
                }}
                onSubmit={(form) => save(activity, form)}
                onCancel={() => setEditing('')}
                submitLabel="Save for every week"
              />
            </li>
          ) : (
            <li key={activity.id} className="admin-class" data-tone={activity.type}>
              <span className="admin-class__days">{activity.days.join(' · ')}</span>
              <span className="admin-class__time">
                {formatClock(clockMinutes(activity.start) ?? 0)}
                {activity.point ? '' : `–${formatClock(clockMinutes(activity.end) ?? 0)}`}
              </span>
              <span className="admin-class__title">
                {activity.title}
                <small>{TYPE_LABEL[activity.type] || activity.type}</small>
              </span>
              <select
                className="admin-class__mode"
                value={activity.examMode || 'always'}
                aria-label={`When “${activity.title}” runs`}
                onChange={(event) => setMode(activity, event.target.value)}
              >
                {EXAM_MODES.map((mode) => (
                  <option key={mode.id} value={mode.id}>
                    {mode.label}
                  </option>
                ))}
              </select>
              <span className="admin-class__actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setAdding(false)
                    setEditing(activity.id)
                  }}
                >
                  Edit
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(activity)} aria-label={`Delete ${activity.title}`}>
                  Delete
                </button>
              </span>
            </li>
          )
        )}
      </ul>
      {!rows.length && <p className="diet-empty">No rows of this kind yet. Use “+ Add class”.</p>}
      <p className="form-note">
        <b>Teaching weeks only</b> hides a row in midterm, exam and final weeks and on holidays or
        vacations (set those in Planner → Settings). <b>Exam weeks only</b> shows a row just in those
        weeks — use it for exam-prep blocks. Edits here change the rule for every week; one-off changes
        stay in the Planner.
      </p>
    </div>
  )
}

/* ---------------- themes ---------------- */

const THEME_SWATCH = {
  midnight: { bg: '#0a0d16', card: '#151b2c', accent: '#f7b267', text: '#eef2ff', note: 'Dark, warm orange — the original look' },
  cyber: { bg: '#05080b', card: '#08110e', accent: '#3dfcb0', text: '#d8fbec', note: 'Dark, neon green, terminal font' },
  coding: { bg: '#0b1020', card: '#121a30', accent: '#7aa2ff', text: '#e6ecff', note: 'Dark editor blue, live C++ editor header' },
  maths: { bg: '#16302a', card: '#1d3b33', accent: '#f4d35e', text: '#f3f1e7', note: 'Green chalkboard, live graph + formulas header' },
  ai: { bg: '#0a1324', card: '#111d33', accent: '#7dd3fc', text: '#e8f1fb', note: 'Ice blue + silver, Nick the talking study-coach robot' },
  network: { bg: '#071a24', card: '#0d2633', accent: '#2dd4bf', text: '#e2f4f7', note: 'Network ops teal, live topology + OSI header' },
  journal: { bg: '#f5efe4', card: '#fffaf2', accent: '#b4532a', text: '#2b2520', note: 'Light, cream paper, serif headings' },
}

function ThemePicker({ setting, activeThemeId, onChange }) {
  const theme = normalizeThemeSetting(setting)
  const set = (patch) => onChange({ ...theme, ...patch })
  const nameOf = (id) => THEMES.find((entry) => entry.id === id)?.name || id

  return (
    <div className="admin-themes">
      <div className="food-view-toggle" role="group" aria-label="Theme mode">
        <button type="button" className={`btn btn-ghost${theme.mode === 'fixed' ? ' is-on' : ''}`} aria-pressed={theme.mode === 'fixed'} onClick={() => set({ mode: 'fixed' })}>
          One theme
        </button>
        <button type="button" className={`btn btn-ghost${theme.mode === 'auto' ? ' is-on' : ''}`} aria-pressed={theme.mode === 'auto'} onClick={() => set({ mode: 'auto' })}>
          Auto · light by day, dark at night
        </button>
      </div>

      {theme.mode === 'fixed' ? (
        <div className="admin-theme-grid" role="radiogroup" aria-label="Theme">
          {THEMES.map((entry) => {
            const swatch = THEME_SWATCH[entry.id]
            const on = theme.fixed === entry.id
            return (
              <button
                key={entry.id}
                type="button"
                role="radio"
                aria-checked={on}
                className={`admin-theme${on ? ' is-on' : ''}`}
                onClick={() => set({ fixed: entry.id })}
              >
                <span className="admin-theme__preview" style={{ background: swatch.bg }} aria-hidden="true">
                  <span style={{ background: swatch.card, borderColor: swatch.accent }}>
                    <i style={{ background: swatch.accent }} />
                    <b style={{ background: swatch.text }} />
                    <b style={{ background: swatch.text, opacity: 0.45 }} />
                  </span>
                </span>
                <strong>{entry.name}</strong>
                <small>{swatch.note}</small>
              </button>
            )
          })}
        </div>
      ) : (
        <div className="admin-theme-auto">
          <label className="field">
            <span>While the sun is up</span>
            <select value={theme.day} onChange={(event) => set({ day: event.target.value })}>
              {THEMES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                  {entry.dark ? ' (dark)' : ' (light)'}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>After sunset</span>
            <select value={theme.night} onChange={(event) => set({ night: event.target.value })}>
              {THEMES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                  {entry.dark ? ' (dark)' : ' (light)'}
                </option>
              ))}
            </select>
          </label>
          <p className="form-note admin-full">
            Switches at your local sunrise and sunset (the same sun as the live sky; set a weather
            location for exact times). Showing <b>{nameOf(activeThemeId)}</b> right now.
          </p>
        </div>
      )}
      <p className="form-note">
        The live weather sky in the header stays on in every theme.
      </p>
    </div>
  )
}

/* ---------------- panel ---------------- */

export default function AdminPanel({
  planner,
  tracker,
  todayKey,
  onUpdatePlanner,
  onSaveSubjects,
  ambient,
  onAmbient,
  activeThemeId = 'midnight',
  onOpenBackup,
  onOpenPlanner,
}) {
  const [unlocked, setUnlocked] = useState(() => !readPin() || isUnlocked())
  usePhotoVersion()

  if (!unlocked) return <PinGate onUnlock={() => setUnlocked(true)} />

  const semester = planner.semester
  const totalWeeks = semesterWeeks(semester)
  const week = weekNumberFor(todayKey, semester)
  const classes = planner.activities.filter((activity) => activity.type === 'class').length
  const subjects = planner.settings.subjects || DEFAULT_SUBJECTS
  const photos = Object.keys(allPhotos()).length
  const lastBackup = daysSinceBackup()
  const usage = storageUsage()
  const calm = planner.settings.calmMode === true
  const weekList = (list) => (list?.length ? list.join(', ') : 'none')

  const setCalm = (value) => {
    onUpdatePlanner((current) => ({ ...current, settings: { ...current.settings, calmMode: value } }))
    if (value) onAmbient(false)
  }

  return (
    <section className="admin">
      <header className="admin-head">
        <div>
          <p className="eyebrow">Control panel</p>
          <h2>Admin</h2>
          <p className="form-note">
            Everything that changes between semesters, in one place. Changes save automatically like
            the rest of the app.
          </p>
        </div>
      </header>

      <div className="admin-stats">
        <article className="panel admin-stat">
          <span>Semester</span>
          <strong>{semester.name}</strong>
          <small>{week >= 1 && week <= totalWeeks ? `Week ${week} of ${totalWeeks}` : week < 1 ? 'Not started' : 'Finished'} · from {formatDateShort(semester.startDate)}</small>
        </article>
        <article className="panel admin-stat">
          <span>Subjects</span>
          <strong>{subjects.length}</strong>
          <small>{subjects.filter((subject) => subject.level === 'Major').length} major · {subjects.filter((subject) => subject.level === 'Minor').length} minor</small>
        </article>
        <article className="panel admin-stat">
          <span>University classes</span>
          <strong>{classes}</strong>
          <small>weekly rows</small>
        </article>
        <article className={`panel admin-stat${lastBackup === null || lastBackup > 7 ? ' is-warn' : ''}`}>
          <span>Last backup</span>
          <strong>{lastBackup === null ? 'Never' : lastBackup === 0 ? 'Today' : `${lastBackup}d ago`}</strong>
          <small>{kb(usage)} data · {photos} food photo{photos === 1 ? '' : 's'}</small>
        </article>
      </div>

      <article className="panel admin-card">
        <header>
          <p className="eyebrow">1 · Subjects</p>
          <h3>Subjects</h3>
          <p className="form-note">
            Used by the revision tracker, tasks, deadlines, reports and search. Keywords are how a
            timetable row like “Class: AI” is linked to its subject. Renaming a subject moves its
            tracker topics, tasks and timetable links with it.
          </p>
        </header>
        <SubjectsEditor subjects={subjects} tracker={tracker} onSave={onSaveSubjects} />
      </article>

      <article className="panel admin-card">
        <header>
          <p className="eyebrow">2 · University timetable</p>
          <h3>Classes &amp; weekly rows</h3>
          <p className="form-note">
            Your lectures and practicals for this semester. Next semester, change them here — the
            study blocks, revision tracker and history stay as they are.
          </p>
        </header>
        <ClassTimetable planner={planner} onUpdate={onUpdatePlanner} />
      </article>

      <article className="panel admin-card">
        <header>
          <p className="eyebrow">3 · Semester &amp; exams</p>
          <h3>Semester calendar</h3>
        </header>
        <ul className="admin-facts">
          <li>
            <span>Name</span>
            <b>{semester.name}</b>
          </li>
          <li>
            <span>Starts</span>
            <b>{formatDateShort(semester.startDate)}</b>
          </li>
          <li>
            <span>Length</span>
            <b>{totalWeeks} weeks</b>
          </li>
          <li>
            <span>Midterm weeks</span>
            <b>{weekList(semester.midtermWeeks)}</b>
          </li>
          <li>
            <span>Exam weeks</span>
            <b>{weekList(semester.examWeeks)}</b>
          </li>
          <li>
            <span>Final weeks</span>
            <b>{weekList(semester.finalWeeks)}</b>
          </li>
          <li>
            <span>Holidays / vacations</span>
            <b>
              {(semester.holidays || []).length} / {(semester.vacations || []).length}
            </b>
          </li>
        </ul>
        {week === 1 && (
          <p className="diet-warn">
            The semester starts this week. If your semester actually began earlier, set the real
            start date so week numbers and exam weeks line up.
          </p>
        )}
        <div className="admin-row-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenPlanner}>
            Edit dates, exam weeks &amp; holidays →
          </button>
        </div>
        <p className="form-note">
          Opens Planner → Settings, where the start date, exam weeks, holidays and “Start a new
          semester” live.
        </p>
      </article>

      <article className="panel admin-card">
        <header>
          <p className="eyebrow">4 · Display</p>
          <h3>Theme &amp; look</h3>
        </header>
        <ThemePicker
          setting={planner.settings.theme}
          activeThemeId={activeThemeId}
          onChange={(theme) =>
            onUpdatePlanner((current) => ({ ...current, settings: { ...current.settings, theme } }))
          }
        />
        <label className="admin-toggle">
          <input type="checkbox" checked={calm} onChange={(event) => setCalm(event.target.checked)} />
          <span>
            <b>Calm mode</b>
            <small>Hides the weather and theme chips in the header and stops the moving sky — fewer distractions while studying.</small>
          </span>
        </label>
        <label className="admin-toggle">
          <input type="checkbox" checked={ambient} onChange={(event) => onAmbient(event.target.checked)} />
          <span>
            <b>Ambient motion</b>
            <small>Clouds, rain and stars move in the header.</small>
          </span>
        </label>
      </article>

      <article className="panel admin-card">
        <header>
          <p className="eyebrow">5 · Data</p>
          <h3>Backup, restore &amp; storage</h3>
        </header>
        <p className="form-note">
          All data lives in this browser: {kb(usage)} of timetable, tracker, tasks and diet, plus{' '}
          {photos} food photo{photos === 1 ? '' : 's'} in photo storage. Clearing browser data or
          changing phone removes it — a full backup file keeps everything, photos included.
        </p>
        {(lastBackup === null || lastBackup > 7) && (
          <p className="diet-warn">
            {lastBackup === null ? 'No backup has been taken on this device yet.' : `Last backup was ${lastBackup} days ago.`}{' '}
            Take one now.
          </p>
        )}
        <div className="admin-row-actions">
          <button type="button" className="btn btn-primary" onClick={onOpenBackup}>
            Open backup &amp; restore →
          </button>
        </div>
      </article>

      <article className="panel admin-card">
        <header>
          <p className="eyebrow">6 · Security</p>
          <h3>Admin PIN</h3>
        </header>
        <PinSettings />
      </article>
    </section>
  )
}
