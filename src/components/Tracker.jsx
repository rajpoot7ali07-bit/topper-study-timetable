import { useEffect, useRef, useState } from 'react'
import { SUBJECTS } from '../data.js'
import {
  backupFileName,
  daysSinceBackup,
  downloadFile,
  markBackupTaken,
  parseTrackerFile,
  trackerToCSV,
  trackerToJSON,
} from '../utils/backup.js'
import { dueTopics, revisionDue } from '../utils/revision.js'
import { isTopicDone, validateTopic } from '../utils/topics.js'
import SaveBar from './SaveBar.jsx'

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

function formatTarget(value) {
  if (!value) return ''
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

function nextTopic(topics = []) {
  let best = null
  let last = Infinity
  topics.forEach((topic) => {
    const latest = topic.revisions.length ? topic.revisions[topic.revisions.length - 1] : 0
    if (latest < last) {
      last = latest
      best = topic
    }
  })
  return best
}

/** Add/edit form for one revision topic. Validation blocks empty or duplicate names. */
function TopicEditor({ tracker, subject, initial, submitLabel, onSubmit, onCancel }) {
  const [form, setForm] = useState({
    name: '',
    section: '',
    dueDate: '',
    notes: '',
    status: 'pending',
    ...initial,
  })
  const [error, setError] = useState('')

  const bind = (field) => ({
    value: form[field] ?? '',
    onChange: (event) => setForm((prev) => ({ ...prev, [field]: event.target.value })),
  })

  return (
    <form
      className="topic-edit"
      onSubmit={(event) => {
        event.preventDefault()
        const check = validateTopic({
          tracker,
          subject,
          name: form.name,
          dueDate: form.dueDate,
          editingId: initial?.id || null,
        })
        if (!check.ok) {
          setError(check.error)
          return
        }
        setError('')
        onSubmit({ ...form, name: check.value })
      }}
    >
      <input {...bind('name')} placeholder="Topic name" aria-label="Topic name" autoFocus />
      <div className="topic-edit-grid">
        <label>
          <span>Syllabus section</span>
          <input {...bind('section')} placeholder="e.g. Unit 3 · Trees" />
        </label>
        <label>
          <span>Revision date</span>
          <input {...bind('dueDate')} type="date" />
        </label>
        <label>
          <span>Status</span>
          <select {...bind('status')}>
            <option value="pending">Pending</option>
            <option value="done">Completed</option>
          </select>
        </label>
      </div>
      <textarea {...bind('notes')} rows={2} placeholder="Personal notes (optional)" />
      {error && (
        <p className="topic-error" role="alert">
          {error}
        </p>
      )}
      <div className="topic-edit-actions">
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

function SubjectCard({ subject, topics, tracker, onAdd, onRevise, onRemove, onUpdate }) {
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const upNext = nextTopic(topics)
  const done = topics.filter(isTopicDone).length
  const progress = topics.length ? Math.round((done / topics.length) * 100) : 0

  return (
    <article
      className={`panel subject${subject.level === 'Major' ? ' is-major' : ''}${
        topics.length ? '' : ' is-empty'
      }`}
    >
      <header className="subject-head">
        <h3>{subject.name}</h3>
        <span className="badge">{subject.level}</span>
        <span
          className="ring"
          style={{ '--p': `${progress * 3.6}deg` }}
          aria-label={`${done} of ${topics.length} topics revised`}
        >
          <span>{topics.length ? `${progress}%` : '—'}</span>
        </span>
      </header>

      <p className="upnext">
        {upNext ? (
          <>
            Next up: <strong>{upNext.name}</strong>
          </>
        ) : (
          'No topics yet — add one below'
        )}
      </p>

      {!topics.length && (
        <p className="empty-note">Add the first topic right after the lecture, then revise it today.</p>
      )}

      <ul className="topics">
        {topics.map((topic, index) => {
          const count = topic.revisions.length
          const due = revisionDue(topic)
          const completed = isTopicDone(topic)

          if (editingId === topic.id) {
            return (
              <li className="topic is-editing" key={topic.id}>
                <TopicEditor
                  tracker={tracker}
                  subject={subject.name}
                  initial={topic}
                  submitLabel="Save topic"
                  onCancel={() => setEditingId(null)}
                  onSubmit={(fields) => {
                    onUpdate(subject.name, index, fields)
                    setEditingId(null)
                  }}
                />
              </li>
            )
          }

          return (
            <li className="topic" key={topic.id}>
              <div className="topic-text">
                <span>{topic.name}</span>
                <small>
                  {count ? `Revised ×${count} · last ${formatDate(topic.revisions[count - 1])}` : 'Not revised yet'}
                  {topic.section && <span className="topic-section"> · {topic.section}</span>}
                  <span className={`due due-${due.state}`}>{due.label}</span>
                  {topic.dueDate && <span className="due due-new">Target {formatTarget(topic.dueDate)}</span>}
                  {completed && !count && <span className="due due-new">Completed</span>}
                  {topic.notes && <em className="topic-note">{topic.notes}</em>}
                </small>
              </div>
              <button
                type="button"
                className={count ? 'btn btn-done is-on' : 'btn btn-done'}
                onClick={() => onRevise(subject.name, index)}
              >
                Revised ✓
              </button>
              <button type="button" className="btn" onClick={() => setEditingId(topic.id)}>
                Edit
              </button>
              <button
                type="button"
                className="btn btn-icon btn-icon-danger"
                aria-label={`Delete ${topic.name}`}
                onClick={() => onRemove(subject.name, index)}
              >
                ✕
              </button>
            </li>
          )
        })}
      </ul>

      {adding ? (
        <TopicEditor
          tracker={tracker}
          subject={subject.name}
          submitLabel="Add topic"
          onCancel={() => setAdding(false)}
          onSubmit={(fields) => {
            onAdd(subject.name, fields)
            setAdding(false)
          }}
        />
      ) : (
        <button type="button" className="btn add-topic-button" onClick={() => setAdding(true)}>
          + Add topic
        </button>
      )}
    </article>
  )
}

export default function Tracker({ tracker, labs, store, onAdd, onRevise, onRemove, onUpdate, onReset, onImport }) {
  const fileRef = useRef(null)
  const [status, setStatus] = useState('')
  const [backupAge, setBackupAge] = useState(() => daysSinceBackup())
  const [pendingImport, setPendingImport] = useState(null)
  const due = dueTopics(tracker)

  useEffect(() => {
    if (!status) return undefined
    const id = setTimeout(() => setStatus(''), 6000)
    return () => clearTimeout(id)
  }, [status])

  function exportJson() {
    downloadFile(backupFileName('json'), trackerToJSON(tracker, labs), 'application/json')
    markBackupTaken()
    setBackupAge(0)
    setStatus('JSON backup downloaded — it includes your revision topics and both lab modules.')
  }

  function exportCsv() {
    downloadFile(backupFileName('csv'), trackerToCSV(tracker, SUBJECTS), 'text/csv')
    markBackupTaken()
    setBackupAge(0)
    setStatus('CSV downloaded — opens in Excel or Google Sheets.')
  }

  async function handleFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    let parsed = null
    try {
      parsed = parseTrackerFile(await file.text())
    } catch (error) {
      parsed = null
    }

    if (!parsed) {
      setStatus('That file is not a valid tracker backup.')
      return
    }

    setPendingImport({ ...parsed, fileName: file.name })
  }

  const importCount = pendingImport
    ? Object.values(pendingImport.tracker).reduce((total, list) => total + list.length, 0)
    : 0

  return (
    <section className="tracker">
      <div className="day-head">
        <div>
          <p className="eyebrow">Revision log</p>
          <h2 className="day-title">Revision Tracker</h2>
        </div>
        <button type="button" className="btn btn-danger" onClick={onReset}>
          Reset tracker
        </button>
      </div>

      <SaveBar store={store} label="changes" />

      <p className="tracker-note">
        Add each topic after its lecture. Press “Revised” after every revision — the queue uses
        spaced gaps (1 day → 3 → 7 → 21). Everything you save stays in this browser on this device;
        export a backup before clearing browser data or switching phones.
      </p>

      {(backupAge === null || backupAge > 7) && (
        <p className="backup-nudge">
          <span>
            {backupAge === null
              ? 'This tracker has never been backed up.'
              : `Last backup was ${backupAge} days ago.`}{' '}
            Export a JSON copy — browser data can vanish.
          </span>
          <button type="button" className="btn" onClick={exportJson}>
            Back up now
          </button>
        </p>
      )}

      <div className="tracker-tools">
        <button type="button" className="btn" onClick={exportJson}>
          ↓ Export JSON
        </button>
        <button type="button" className="btn" onClick={exportCsv}>
          ↓ Export CSV
        </button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
          ↑ Import JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={handleFile}
          hidden
        />
      </div>

      {status && (
        <p className="tracker-status" role="status">
          {status}
        </p>
      )}

      {pendingImport && (
        <div className="panel import-panel">
          <p className="picks-kicker">Import backup</p>
          <p className="import-note">
            “{pendingImport.fileName}” contains {importCount} topic(s)
            {pendingImport.labs ? ' and saved lab records' : ''}. Merge keeps what you already have
            and adds new topics; replace swaps everything after a confirmation.
          </p>
          <div className="topic-edit-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onImport(pendingImport, 'merge')
                setStatus(`Merged topics from ${pendingImport.fileName}.`)
                setPendingImport(null)
              }}
            >
              Merge into tracker
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!window.confirm('Replace the current tracker and labs with this backup?')) return
                onImport(pendingImport, 'replace')
                setStatus(`Replaced tracker with ${pendingImport.fileName}.`)
                setPendingImport(null)
              }}
            >
              Replace everything
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPendingImport(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {due.length > 0 && (
        <section className="panel due-panel" aria-label="Topics due for revision">
          <header className="due-head">
            <div>
              <p className="eyebrow">Due now</p>
              <h3>Revision queue · {due.length}</h3>
            </div>
          </header>
          <ul className="due-list">
            {due.map((item) => (
              <li key={`${item.subject}-${item.index}`} className="due-item">
                <div className="due-text">
                  <span className="pick-subject">{item.subject}</span>
                  <span>{item.topic.name}</span>
                </div>
                <span className={`due due-${item.due.state}`}>{item.due.label}</span>
                <button
                  type="button"
                  className="btn btn-done"
                  onClick={() => onRevise(item.subject, item.index)}
                >
                  Revised ✓
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="tracker-grid">
        {SUBJECTS.map((subject) => (
          <SubjectCard
            key={subject.name}
            subject={subject}
            topics={tracker[subject.name] || []}
            tracker={tracker}
            onAdd={onAdd}
            onRevise={onRevise}
            onRemove={onRemove}
            onUpdate={onUpdate}
          />
        ))}
      </div>
    </section>
  )
}
