import { useEffect, useMemo, useState } from 'react'
import { focusTotals, loadFocusLog } from '../utils/focus.js'
import {
  deadlineCountdown,
  durationLabel,
  formatClock,
  nextDeadlines,
  sortTasks,
} from '../utils/productivity.js'

/**
 * Small dashboard widgets for today: open tasks, the nearest deadlines and
 * today's focus time. Each one is optional from Settings and reads only saved data.
 */
export default function DayGlance({
  productivity,
  dateKey,
  isToday,
  timeFormat,
  onToggleTask,
  onOpen,
  now,
  focusVersion = 0,
}) {
  const [focusLog, setFocusLog] = useState(loadFocusLog)
  const widgets = productivity.settings.dashboard

  useEffect(() => {
    setFocusLog(loadFocusLog())
    const id = window.setInterval(() => setFocusLog(loadFocusLog()), 60000)
    return () => window.clearInterval(id)
  }, [focusVersion])

  const tasks = useMemo(
    () => sortTasks(productivity.tasks.filter((task) => task.date === dateKey)),
    [productivity.tasks, dateKey]
  )
  const deadlines = useMemo(
    () => nextDeadlines(productivity.deadlines, now, 3),
    [productivity.deadlines, now]
  )
  const focus = useMemo(() => focusTotals(focusLog, dateKey), [focusLog, dateKey])

  if (!widgets.tasks && !widgets.deadlines && !widgets.focus) return null
  const openTasks = tasks.filter((task) => task.status !== 'done')

  return (
    <section className="day-glance" aria-label="Tasks, deadlines and focus">
      {widgets.tasks && (
        <article className="panel glance-card">
          <header className="glance-head">
            <p className="eyebrow">Tasks</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpen}>
              Open desk →
            </button>
          </header>
          {tasks.length === 0 ? (
            <p className="form-note">No tasks for this day.</p>
          ) : (
            <ul className="glance-tasks">
              {tasks.slice(0, 4).map((task) => (
                <li key={task.id} className={task.status === 'done' ? 'is-done' : ''}>
                  <label className="task-check">
                    <input
                      type="checkbox"
                      checked={task.status === 'done'}
                      onChange={() => onToggleTask(task.id)}
                      aria-label={`Mark ${task.title} ${task.status === 'done' ? 'not done' : 'done'}`}
                    />
                  </label>
                  <span>
                    <b>{task.title}</b>
                    <small>
                      {task.start ? formatClock(task.start, timeFormat) : 'No time'} ·{' '}
                      {durationLabel(task.duration)} · {task.priority}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {openTasks.length > 4 && <p className="form-note">{openTasks.length - 4} more open.</p>}
        </article>
      )}

      {widgets.deadlines && (
        <article className="panel glance-card">
          <header className="glance-head">
            <p className="eyebrow">Deadlines</p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onOpen}>
              Add / view →
            </button>
          </header>
          {deadlines.length === 0 ? (
            <p className="form-note">No upcoming deadlines saved.</p>
          ) : (
            <ul className="glance-deadlines">
              {deadlines.map((deadline) => (
                <li key={deadline.id}>
                  <b>{deadline.title}</b>
                  <small>
                    {deadline.subject ? `${deadline.subject} · ` : ''}
                    {deadlineCountdown(deadline, now)?.label}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </article>
      )}

      {widgets.focus && (
        <article className="panel glance-card">
          <header className="glance-head">
            <p className="eyebrow">Focus</p>
            {isToday && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpen}>
                Desk →
              </button>
            )}
          </header>
          <p className="glance-focus">
            <b>{focus.sessions}</b> session{focus.sessions === 1 ? '' : 's'} · {durationLabel(focus.minutes)}
          </p>
          <p className="form-note">Start Focus from a study block; every completed round is saved.</p>
        </article>
      )}
    </section>
  )
}
