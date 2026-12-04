import { useState } from 'react'
import { SUBJECTS } from '../data.js'
import { appNow } from '../utils/clock.js'
import { uid } from '../utils/id.js'
import {
  DEADLINE_KINDS,
  PREP_STATUSES,
  TASK_PRIORITIES,
  deadlineCountdown,
  formatClock,
  sortDeadlines,
} from '../utils/productivity.js'

const emptyDraft = (todayKey) => ({
  kind: 'assignment',
  subject: '',
  title: '',
  date: todayKey,
  time: '',
  priority: 'medium',
  prep: 'not-started',
  notes: '',
})

const KIND_LABEL = Object.fromEntries(DEADLINE_KINDS.map((entry) => [entry.id, entry.label]))
const PREP_LABEL = Object.fromEntries(PREP_STATUSES.map((entry) => [entry.id, entry.label]))

/** Exams, quizzes, assignments and project deadlines. Never seeded with samples. */
export default function DeadlinesPanel({ productivity, update, todayKey, timeFormat }) {
  const [draft, setDraft] = useState(() => emptyDraft(todayKey))
  const [editingId, setEditingId] = useState(null)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const now = appNow()
  const deadlines = sortDeadlines(productivity.deadlines, now)
  const upcoming = deadlines.filter((deadline) => {
    const countdown = deadlineCountdown(deadline, now)
    return countdown && countdown.diff >= 0
  })
  const past = deadlines.filter((deadline) => {
    const countdown = deadlineCountdown(deadline, now)
    return countdown && countdown.diff < 0
  })

  const save = (event) => {
    event.preventDefault()
    const title = draft.title.trim()
    if (!title) {
      setError('Give the deadline a title.')
      return
    }
    if (!draft.date) {
      setError('Choose a date.')
      return
    }
    const base = {
      title,
      subject: draft.subject.trim(),
      date: draft.date,
      time: draft.time,
      kind: draft.kind,
      priority: draft.priority,
      prep: draft.prep,
      notes: draft.notes.trim(),
    }
    if (editingId) {
      update((prev) => ({
        ...prev,
        deadlines: prev.deadlines.map((entry) => (entry.id === editingId ? { ...entry, ...base } : entry)),
      }))
      setNotice(`“${title}” updated`)
    } else {
      update((prev) => ({
        ...prev,
        deadlines: [...prev.deadlines, { ...base, id: uid('deadline'), createdAt: Date.now() }],
      }))
      setNotice(`“${title}” added`)
    }
    setDraft(emptyDraft(todayKey))
    setEditingId(null)
    setError('')
  }

  const edit = (deadline) => {
    setEditingId(deadline.id)
    setDraft({
      kind: deadline.kind,
      subject: deadline.subject,
      title: deadline.title,
      date: deadline.date,
      time: deadline.time,
      priority: deadline.priority,
      prep: deadline.prep,
      notes: deadline.notes,
    })
    setError('')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const remove = (deadline) => {
    if (!window.confirm(`Delete “${deadline.title}”?`)) return
    update((prev) => ({ ...prev, deadlines: prev.deadlines.filter((entry) => entry.id !== deadline.id) }))
    if (editingId === deadline.id) {
      setEditingId(null)
      setDraft(emptyDraft(todayKey))
    }
    setNotice('Deadline deleted')
  }

  const setPrep = (deadline, prep) => {
    update((prev) => ({
      ...prev,
      deadlines: prev.deadlines.map((entry) => (entry.id === deadline.id ? { ...entry, prep } : entry)),
    }))
  }

  const row = (deadline) => {
    const countdown = deadlineCountdown(deadline, now)
    return (
      <li key={deadline.id} className={`deadline-row is-${countdown?.state || 'later'}`}>
        <div className="deadline-main">
          <p className="deadline-title">
            <span className={`deadline-kind is-${deadline.kind}`}>{KIND_LABEL[deadline.kind]}</span>
            <strong>{deadline.title}</strong>
            <span className={`task-priority is-${deadline.priority}`}>{deadline.priority}</span>
          </p>
          <small>
            {deadline.subject ? `${deadline.subject} · ` : ''}
            {deadline.date}
            {deadline.time ? ` · ${formatClock(deadline.time, timeFormat)}` : ''} ·{' '}
            {PREP_LABEL[deadline.prep]}
          </small>
          {deadline.notes && <p className="task-note">{deadline.notes}</p>}
        </div>
        <div className="deadline-side">
          <span className="deadline-countdown">{countdown?.label || 'No date'}</span>
          <div className="deadline-actions">
            {deadline.prep !== 'ready' ? (
              <button type="button" className="btn btn-done btn-sm" onClick={() => setPrep(deadline, 'ready')}>
                Prep complete ✓
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPrep(deadline, 'in-progress')}>
                Reopen prep
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => edit(deadline)}>
              Edit
            </button>
            <button
              type="button"
              className="btn btn-icon btn-icon-danger"
              aria-label={`Delete ${deadline.title}`}
              onClick={() => remove(deadline)}
            >
              ✕
            </button>
          </div>
        </div>
      </li>
    )
  }

  return (
    <div className="deadlines-panel">
      <form className="panel task-form" onSubmit={save}>
        <div className="task-form__head">
          <p className="eyebrow">{editingId ? 'Edit deadline' : 'Add an exam or deadline'}</p>
          {editingId && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setEditingId(null)
                setDraft(emptyDraft(todayKey))
                setError('')
              }}
            >
              Cancel edit
            </button>
          )}
        </div>
        <div className="field-row">
          <label className="field">
            <span>Type</span>
            <select value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value })}>
              {DEADLINE_KINDS.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {kind.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field task-form__title">
            <span>Title</span>
            <input
              value={draft.title}
              maxLength={120}
              placeholder="e.g. CN midterm"
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Subject</span>
            <input
              value={draft.subject}
              list="deadline-subjects"
              placeholder="Computer Networks"
              onChange={(event) => setDraft({ ...draft, subject: event.target.value })}
            />
                        <datalist id="deadline-subjects">
              {SUBJECTS.map((subject) => (
                <option key={subject.name} value={subject.name} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
          </label>
          <label className="field">
            <span>Time (optional)</span>
            <input type="time" value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
          </label>
          <label className="field">
            <span>Priority</span>
            <select
              value={draft.priority}
              onChange={(event) => setDraft({ ...draft, priority: event.target.value })}
            >
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority.id} value={priority.id}>
                  {priority.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Preparation</span>
            <select value={draft.prep} onChange={(event) => setDraft({ ...draft, prep: event.target.value })}>
              {PREP_STATUSES.map((status) => (
                <option key={status.id} value={status.id}>
                  {status.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Notes (optional)</span>
          <input
            value={draft.notes}
            maxLength={600}
            placeholder="Syllabus, room, submission link"
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
          />
        </label>
        {error && (
          <p className="diet-warn" role="alert">
            {error}
          </p>
        )}
        <div className="task-form__actions">
          <button type="submit" className="btn btn-primary">
            {editingId ? 'Save changes' : 'Add deadline'}
          </button>
          <span className="form-note">Only what you add here appears — no sample exams.</span>
        </div>
      </form>

      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}

      <section className="panel">
        <p className="eyebrow">Upcoming · nearest first, then priority</p>
        {upcoming.length === 0 ? (
          <p className="diet-empty">No upcoming deadlines. Add an exam or assignment above to start the countdown.</p>
        ) : (
          <ul className="deadline-list">{upcoming.map(row)}</ul>
        )}
      </section>

      {past.length > 0 && (
        <section className="panel">
          <p className="eyebrow">Past</p>
          <ul className="deadline-list">{past.map(row)}</ul>
        </section>
      )}
    </div>
  )
}
