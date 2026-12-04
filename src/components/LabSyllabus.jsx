import { useState } from 'react'
import { PREP_STATUSES, REPORT_STATUSES, STARTER_CHECKLIST } from '../data.js'
import { emptyPractical, practicalStats } from '../utils/labs.js'
import { uid } from '../utils/id.js'

const prepLabel = (id) => PREP_STATUSES.find((status) => status.id === id)?.label || 'Not started'
const reportLabel = (id) => REPORT_STATUSES.find((status) => status.id === id)?.label || 'Not Started'

function formatDeadline(value) {
  if (!value) return ''
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  })
}

function PracticalForm({ practical, onSave, onCancel }) {
  const [form, setForm] = useState(practical)
  const bind = (field) => ({
    value: form[field] ?? '',
    onChange: (event) => setForm((prev) => ({ ...prev, [field]: event.target.value })),
  })

  return (
    <form
      className="lab-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(form)
      }}
    >
      <div className="lab-form-grid">
        <label>
          <span>Practical no.</span>
          <input {...bind('number')} inputMode="numeric" maxLength={4} placeholder="03" />
        </label>
        <label className="span-2">
          <span>Title</span>
          <input {...bind('title')} placeholder="Router configuration" />
        </label>
        <label>
          <span>Preparation</span>
          <select {...bind('prep')}>
            {PREP_STATUSES.map((status) => (
              <option key={status.id} value={status.id}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Report</span>
          <select {...bind('report')}>
            {REPORT_STATUSES.map((status) => (
              <option key={status.id} value={status.id}>
                {status.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Submission deadline</span>
          <input {...bind('deadline')} type="date" />
        </label>
      </div>

      <label className="lab-form-wide">
        <span>Lab objective</span>
        <textarea {...bind('objective')} rows={2} placeholder="What this practical should prove" />
      </label>
      <label className="lab-form-wide">
        <span>Topics / concepts covered</span>
        <textarea {...bind('topics')} rows={2} placeholder="Commands, tools, theory it touches" />
      </label>
      <label className="lab-form-wide">
        <span>Personal notes</span>
        <textarea {...bind('notes')} rows={3} placeholder="Anything you want to remember" />
      </label>
      <label className="lab-form-wide">
        <span>Important commands</span>
        <textarea {...bind('commands')} rows={3} placeholder="ip addr&#10;ping 8.8.8.8" />
      </label>
      <label className="lab-form-wide">
        <span>Expected output</span>
        <textarea {...bind('expected')} rows={2} placeholder="What a correct run looks like" />
      </label>

      <div className="lab-form-actions">
        <button type="submit" className="btn btn-primary">
          Save practical
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function Checklist({ practical, update }) {
  const [draft, setDraft] = useState('')
  const items = practical.checklist || []

  function addItem(text, done = false) {
    const clean = text.trim()
    if (!clean) return
    update({ checklist: [...items, { id: uid('check'), text: clean.slice(0, 200), done }] })
  }

  return (
    <div className="lab-checklist">
      <div className="lab-block-head">
        <p className="lab-kicker">Preparation checklist</p>
        {!items.length && (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => update({ checklist: STARTER_CHECKLIST.map((text) => ({ id: uid('check'), text, done: false })) })}
          >
            Add starter checklist
          </button>
        )}
      </div>

      {items.length > 0 && (
        <ul>
          {items.map((item) => (
            <li key={item.id} className={item.done ? 'is-on' : ''}>
              <label>
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() =>
                    update({
                      checklist: items.map((entry) =>
                        entry.id === item.id ? { ...entry, done: !entry.done } : entry
                      ),
                    })
                  }
                />
                {item.text}
              </label>
              <button
                type="button"
                className="btn btn-icon btn-icon-danger"
                aria-label={`Remove ${item.text}`}
                onClick={() => update({ checklist: items.filter((entry) => entry.id !== item.id) })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="lab-inline-form"
        onSubmit={(event) => {
          event.preventDefault()
          addItem(draft)
          setDraft('')
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a checklist item…"
          aria-label="Add a checklist item"
        />
        <button type="submit" className="btn">
          Add
        </button>
      </form>
    </div>
  )
}

function PracticalCard({ practical, index, total, onChange, onRemove, onMove }) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const checklist = practical.checklist || []
  const checksDone = checklist.filter((item) => item.done).length

  const update = (patch) =>
    onChange((lab) => ({
      ...lab,
      practicals: lab.practicals.map((entry) =>
        entry.id === practical.id ? { ...entry, ...patch } : entry
      ),
    }))

  return (
    <article className={`panel lab-prac${practical.done ? ' is-done' : ''}`}>
      <header className="lab-prac-head">
        <span className="lab-num" aria-hidden="true">
          {practical.number}
        </span>
        <div className="lab-prac-title">
          <h3>{practical.title || 'Untitled practical'}</h3>
          <p className="lab-prac-sub">
            <span className={`pill prep-${practical.prep}`}>{prepLabel(practical.prep)}</span>
            <span className={`pill report-${practical.report}`}>
              Report: {reportLabel(practical.report)}
            </span>
            {practical.deadline && (
              <span className="pill pill-due">Due {formatDeadline(practical.deadline)}</span>
            )}
            {checklist.length > 0 && (
              <span className="pill">
                Checklist {checksDone}/{checklist.length}
              </span>
            )}
          </p>
        </div>
        <div className="lab-prac-tools">
          <label className="lab-done">
            <input
              type="checkbox"
              checked={practical.done}
              onChange={(event) => update({ done: event.target.checked })}
            />
            Completed
          </label>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Move practical up"
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
          >
            ↑
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label="Move practical down"
            disabled={index === total - 1}
            onClick={() => onMove(index, 1)}
          >
            ↓
          </button>
          <button type="button" className="btn" onClick={() => setEditing((value) => !value)}>
            {editing ? 'Close' : 'Edit'}
          </button>
          <button
            type="button"
            className="btn btn-icon btn-icon-danger"
            aria-label={`Delete practical ${practical.number}`}
            onClick={onRemove}
          >
            ✕
          </button>
        </div>
      </header>

      {editing && (
        <PracticalForm
          practical={practical}
          onCancel={() => setEditing(false)}
          onSave={(next) => {
            update({
              number: String(next.number || '').trim().slice(0, 4),
              title: next.title,
              objective: next.objective,
              topics: next.topics,
              prep: next.prep,
              report: next.report,
              deadline: next.deadline,
              notes: next.notes,
              commands: next.commands,
              expected: next.expected,
            })
            setEditing(false)
          }}
        />
      )}

      {(practical.objective || practical.topics || practical.notes || practical.commands || practical.expected) && (
        <div className="lab-details">
          {practical.objective && (
            <p>
              <span>Objective</span>
              {practical.objective}
            </p>
          )}
          {practical.topics && (
            <p>
              <span>Topics</span>
              {practical.topics}
            </p>
          )}
          {open && practical.commands && (
            <p>
              <span>Commands</span>
              <code>{practical.commands}</code>
            </p>
          )}
          {open && practical.expected && (
            <p>
              <span>Expected output</span>
              {practical.expected}
            </p>
          )}
          {open && practical.notes && (
            <p>
              <span>Notes</span>
              {practical.notes}
            </p>
          )}
          <button type="button" className="btn btn-ghost lab-more" onClick={() => setOpen((value) => !value)}>
            {open ? 'Hide notes, commands & output' : 'Show notes, commands & output'}
          </button>
        </div>
      )}

      <Checklist practical={practical} update={update} />
    </article>
  )
}

export default function LabSyllabus({ lab, data, onChange }) {
  const stats = practicalStats(data)
  const practicals = data.practicals

  function addPractical() {
    const next = emptyPractical(String(practicals.length + 1).padStart(2, '0'))
    onChange((current) => ({ ...current, practicals: [...current.practicals, next] }))
  }

  function movePractical(index, direction) {
    onChange((current) => {
      const list = [...current.practicals]
      const target = index + direction
      if (target < 0 || target >= list.length) return current
      ;[list[index], list[target]] = [list[target], list[index]]
      return { ...current, practicals: list }
    })
  }

  function removePractical(practical) {
    const linked = data.slots.filter((slot) => slot.practicalId === practical.id).length
    const note = linked
      ? ` Its ${linked} scheduled slot(s) stay on your lab calendar but will be unlinked.`
      : ''
    if (!window.confirm(`Delete practical ${practical.number}?${note}`)) return
    onChange((current) => ({
      ...current,
      practicals: current.practicals.filter((entry) => entry.id !== practical.id),
      slots: current.slots.map((slot) =>
        slot.practicalId === practical.id ? { ...slot, practicalId: '' } : slot
      ),
    }))
  }

  return (
    <section className="lab-section">
      <div className="lab-summary">
        <div className="lab-summary-stats">
          <span>
            <b>{stats.total}</b> practicals
          </span>
          <span>
            <b>{stats.done}</b> completed
          </span>
          <span>
            <b>{stats.remaining}</b> remaining
          </span>
          <span>
            <b>{stats.pct}%</b> done
          </span>
        </div>
        <button type="button" className="btn btn-primary" onClick={addPractical}>
          + Add practical
        </button>
      </div>

      <div className="lab-bar lab-bar-wide" aria-hidden="true">
        <i style={{ width: `${stats.pct}%` }} />
      </div>

      {!practicals.length && (
        <p className="panel lab-empty">
          No practicals yet. Add your university’s {lab.short} practicals as you get them — nothing is
          invented for you, and every field stays editable.
        </p>
      )}

      <div className="lab-prac-list">
        {practicals.map((practical, index) => (
          <PracticalCard
            key={practical.id}
            practical={practical}
            index={index}
            total={practicals.length}
            onChange={onChange}
            onMove={movePractical}
            onRemove={() => removePractical(practical)}
          />
        ))}
      </div>
    </section>
  )
}
