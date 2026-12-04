import { useMemo, useState } from 'react'
import { SUBJECTS } from '../data.js'
import { appNow } from '../utils/clock.js'
import { shiftDateKey } from '../utils/planDay.js'
import { clockMinutes, minutesClock } from '../utils/planner.js'
import {
  TASK_PRIORITIES,
  conflictsFor,
  durationLabel,
  formatClock,
  isTaskMissed,
  sortTasks,
  suggestSlot,
} from '../utils/productivity.js'
import { uid } from '../utils/id.js'

const emptyDraft = (dateKey, minutes = 30) => ({
  title: '',
  subject: '',
  date: dateKey,
  start: '',
  duration: minutes,
  priority: 'medium',
  notes: '',
})

function conflictText(clashes) {
  return clashes
    .map((clash) => `${clash.kind === 'task' ? 'Task' : 'Timetable'}: ${clash.label}${clash.time ? ` (${clash.time})` : ''}`)
    .join(' · ')
}

/**
 * Tasks sit beside the timetable, never inside it. Saving a task with a clash
 * warns first and offers a free slot; the user decides whether to take it.
 */
export default function TasksPanel({ productivity, update, dateKey, todayKey, dayForDate, timeFormat }) {
  const defaultMinutes = productivity.settings?.defaultTaskMinutes || 30
  const [draft, setDraft] = useState(() => emptyDraft(dateKey, defaultMinutes))
  const [editingId, setEditingId] = useState(null)
  const [warning, setWarning] = useState(null)
  const [postponing, setPostponing] = useState(null)
  const [notice, setNotice] = useState('')

  const tasks = productivity.tasks
  const now = appNow()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()

  const groups = useMemo(() => {
    const sorted = sortTasks(tasks)
    const byDate = new Map()
    sorted.forEach((task) => {
      const key = task.date || 'no-date'
      if (!byDate.has(key)) byDate.set(key, [])
      byDate.get(key).push(task)
    })
    return [...byDate.entries()]
  }, [tasks])

  const setTasks = (next) => update((prev) => ({ ...prev, tasks: next }))

  const findSlot = (task) => {
    let cursor = task.date || dateKey
    for (let offset = 0; offset < 14; offset += 1) {
      const day = dayForDate(cursor)
      if (day) {
        const after = cursor === todayKey ? nowMinutes : 0
        const slot = suggestSlot({
          day,
          tasks,
          dateKey: cursor,
          duration: task.duration,
          excludeId: task.id,
          afterMinutes: after,
        })
        if (slot) return { date: cursor, start: minutesClock(slot.start % 1440) }
      }
      cursor = shiftDateKey(cursor, 1)
    }
    return null
  }

  const draftConflict = useMemo(() => {
    const start = clockMinutes(draft.start)
    if (start === null) return []
    return conflictsFor({
      day: dayForDate(draft.date),
      tasks,
      dateKey: draft.date,
      start,
      end: start + Math.max(5, Number(draft.duration) || 30),
      excludeId: editingId,
    })
  }, [draft, dayForDate, tasks, editingId])

  const resetDraft = () => {
    setDraft(emptyDraft(dateKey, defaultMinutes))
    setEditingId(null)
    setWarning(null)
  }

  const saveDraft = () => {
    const title = draft.title.trim()
    if (!title) {
      setWarning({ tone: 'error', text: 'Give the task a title before saving.' })
      return
    }
    const start = clockMinutes(draft.start) === null ? '' : draft.start
    const base = {
      title,
      subject: draft.subject.trim(),
      date: draft.date,
      start,
      duration: Math.min(600, Math.max(5, Math.round(Number(draft.duration) || 30))),
      priority: draft.priority,
      notes: draft.notes.trim(),
    }

    if (editingId) {
      setTasks(
        tasks.map((task) =>
          task.id === editingId ? { ...task, ...base } : task
        )
      )
      setNotice(`“${title}” updated`)
    } else {
      setTasks([
        ...tasks,
        {
          ...base,
          id: uid('task'),
          status: 'open',
          createdAt: Date.now(),
          completedAt: null,
          postponed: 0,
          movedFrom: '',
        },
      ])
      setNotice(`“${title}” added`)
    }
    resetDraft()
  }

  const startEdit = (task) => {
    setEditingId(task.id)
    setWarning(null)
    setDraft({
      title: task.title,
      subject: task.subject,
      date: task.date,
      start: task.start,
      duration: task.duration,
      priority: task.priority,
      notes: task.notes,
    })
    setPostponing(null)
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  const toggleDone = (task) => {
    setTasks(
      tasks.map((entry) =>
        entry.id === task.id
          ? {
              ...entry,
              status: entry.status === 'done' ? 'open' : 'done',
              completedAt: entry.status === 'done' ? null : Date.now(),
            }
          : entry
      )
    )
  }

  const removeTask = (task) => {
    if (!window.confirm(`Delete “${task.title}”? This cannot be undone.`)) return
    setTasks(tasks.filter((entry) => entry.id !== task.id))
    if (editingId === task.id) resetDraft()
    setNotice('Task deleted')
  }

  const applyPostpone = (task, when) => {
    setTasks(
      tasks.map((entry) =>
        entry.id === task.id
          ? {
              ...entry,
              date: when.date,
              start: when.start,
              postponed: (entry.postponed || 0) + 1,
              movedFrom: entry.date || entry.movedFrom,
            }
          : entry
      )
    )
    setPostponing(null)
    setNotice(`“${task.title}” moved to ${when.date}${when.start ? ` at ${formatClock(when.start, timeFormat)}` : ''}`)
  }

  const suggestion = postponing ? findSlot(postponing) : null
  const missed = tasks.filter((task) => isTaskMissed(task, now))

  return (
    <div className="tasks-panel">
      <form
        className="panel task-form"
        onSubmit={(event) => {
          event.preventDefault()
          saveDraft()
        }}
      >
        <div className="task-form__head">
          <p className="eyebrow">{editingId ? 'Edit task' : 'Add a task'}</p>
          {editingId && (
            <button type="button" className="btn btn-ghost" onClick={resetDraft}>
              Cancel edit
            </button>
          )}
        </div>
        <div className="field-row">
          <label className="field task-form__title">
            <span>Task</span>
            <input
              value={draft.title}
              maxLength={120}
              placeholder="e.g. Finish DSA assignment 3"
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Subject</span>
            <input
              value={draft.subject}
              list="task-subjects"
              placeholder="DSA"
              onChange={(event) => setDraft({ ...draft, subject: event.target.value })}
            />
            <datalist id="task-subjects">
              {SUBJECTS.map((subject) => (
                <option key={subject.name} value={subject.name} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>Date</span>
            <input
              type="date"
              value={draft.date}
              onChange={(event) => setDraft({ ...draft, date: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Start (optional)</span>
            <input
              type="time"
              value={draft.start}
              onChange={(event) => setDraft({ ...draft, start: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Minutes</span>
            <input
              type="number"
              min="5"
              max="600"
              step="5"
              value={draft.duration}
              onChange={(event) => setDraft({ ...draft, duration: event.target.value })}
            />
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
        </div>
        <label className="field">
          <span>Notes (optional)</span>
          <input
            value={draft.notes}
            maxLength={600}
            placeholder="Pages, links or what “done” means"
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
          />
        </label>

        {draftConflict.length > 0 && (
          <p className={draftConflict.some((clash) => clash.severe) ? 'diet-warn' : 'form-note'}>
            This time overlaps {conflictText(draftConflict)}. You can save anyway, or pick a
            free rest slot:
            {(() => {
              const slot = findSlot({
                id: editingId,
                date: draft.date,
                duration: draft.duration,
                start: draft.start,
              })
              return slot ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setDraft({ ...draft, date: slot.date, start: slot.start })}
                >
                  Use {formatClock(slot.start, timeFormat)} on {slot.date}
                </button>
              ) : (
                <span> no free slot found that day.</span>
              )
            })()}
          </p>
        )}

        <div className="task-form__actions">
          <button type="submit" className="btn btn-primary">
            {editingId ? 'Save changes' : 'Add task'}
          </button>
          <span className="form-note">Tasks never change your timetable blocks.</span>
        </div>
      </form>

      {warning && (
        <p className={warning.tone === 'error' ? 'diet-warn' : 'form-note'} role="alert">
          {warning.text}
        </p>
      )}
      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}

      {missed.length > 0 && (
        <div className="panel task-missed">
          <p className="eyebrow">Missed tasks</p>
          <p className="form-note">
            {missed.length} task{missed.length === 1 ? '' : 's'} went past their time. Reschedule one into
            a free slot, or move it yourself.
          </p>
          <ul>
            {missed.map((task) => (
              <li key={task.id}>
                <span>
                  <b>{task.title}</b> <small>{task.date}</small>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPostponing(task)}>
                  Reschedule
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {postponing && (
        <div className="panel task-postpone">
          <div className="task-postpone__head">
            <p className="eyebrow">Reschedule “{postponing.title}”</p>
            <button type="button" className="btn btn-icon" onClick={() => setPostponing(null)} aria-label="Close reschedule">
              ✕
            </button>
          </div>
          {suggestion ? (
            <p>
              The next free slot is <b>{suggestion.date}</b> at{' '}
              <b>{formatClock(suggestion.start, timeFormat)}</b> for {durationLabel(postponing.duration)}.
            </p>
          ) : (
            <p className="diet-warn">
              No free rest slot was found in the next two weeks. Pick a date and time below instead.
            </p>
          )}
          <div className="task-postpone__actions">
            {suggestion && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => applyPostpone(postponing, suggestion)}
              >
                Accept suggestion
              </button>
            )}
            <label className="field">
              <span>New date</span>
              <input
                type="date"
                value={postponing.date}
                onChange={(event) => setPostponing({ ...postponing, date: event.target.value })}
              />
            </label>
            <label className="field">
              <span>New start</span>
              <input
                type="time"
                value={postponing.start}
                onChange={(event) => setPostponing({ ...postponing, start: event.target.value })}
              />
            </label>
            <button
              type="button"
              className="btn"
              onClick={() => applyPostpone(postponing, { date: postponing.date, start: postponing.start })}
            >
              Move to this time
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPostponing(null)}>
              Keep as it is
            </button>
          </div>
        </div>
      )}

      {tasks.length === 0 ? (
        <p className="diet-empty">
          No tasks yet. Add your first task above — it stays beside your timetable, never instead of it.
        </p>
      ) : (
        <div className="task-groups">
          {groups.map(([date, list]) => (
            <section key={date} className="panel task-group">
              <header className="task-group__head">
                <p className="eyebrow">
                  {date === 'no-date' ? 'No date' : date === todayKey ? 'Today' : date}
                  <span className="task-count">{list.filter((task) => task.status !== 'done').length} open</span>
                </p>
              </header>
              <ul>
                {list.map((task) => {
                  const missedTask = isTaskMissed(task, now)
                  return (
                    <li
                      key={task.id}
                      className={`task-row${task.status === 'done' ? ' is-done' : ''}${
                        missedTask ? ' is-missed' : ''
                      }`}
                    >
                      <label className="task-check">
                        <input
                          type="checkbox"
                          checked={task.status === 'done'}
                          onChange={() => toggleDone(task)}
                          aria-label={`Mark ${task.title} ${task.status === 'done' ? 'not done' : 'done'}`}
                        />
                      </label>
                      <div className="task-main">
                        <strong>{task.title}</strong>
                        <small>
                          <span className={`task-priority is-${task.priority}`}>{task.priority}</span>
                          {task.subject ? ` · ${task.subject}` : ''}
                          {task.start ? ` · ${formatClock(task.start, timeFormat)}` : ' · no time set'}
                          {` · ${durationLabel(task.duration)}`}
                          {task.postponed ? ` · moved ${task.postponed}×` : ''}
                          {missedTask ? ' · missed' : ''}
                        </small>
                        {task.notes && <p className="task-note">{task.notes}</p>}
                      </div>
                      <div className="task-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(task)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setPostponing(task)
                            setWarning(null)
                          }}
                        >
                          {missedTask ? 'Reschedule' : 'Postpone'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-icon-danger"
                          aria-label={`Delete ${task.title}`}
                          onClick={() => removeTask(task)}
                        >
                          ✕
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
