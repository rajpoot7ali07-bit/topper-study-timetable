import { useEffect, useMemo, useState } from 'react'
import { LABS } from '../data.js'
import { shiftDateKey } from '../utils/planDay.js'
import { WORK_TYPES } from '../utils/planner.js'
import { focusTotals, loadFocusLog } from '../utils/focus.js'
import {
  activeDeadlineCount,
  deadlineCountdown,
  durationLabel,
  formatClock,
  planMinutes,
  sortDeadlines,
  sortTasks,
  taskStats,
  weekKeysFor,
} from '../utils/productivity.js'
import { reportComparison } from '../utils/report.js'
import TasksPanel from './TasksPanel.jsx'
import DeadlinesPanel from './DeadlinesPanel.jsx'
import WeeklyReport from './WeeklyReport.jsx'
import SettingsPanel from './SettingsPanel.jsx'
import BackupPanel from './BackupPanel.jsx'

const VIEWS = [
  { id: 'today', label: 'Today' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'deadlines', label: 'Deadlines' },
  { id: 'report', label: 'Report' },
  { id: 'settings', label: 'Settings' },
  { id: 'backup', label: 'Backup' },
]

/** Tasks, deadlines, the weekly report and every preference, in one desk. */
export default function ProductivityView({
  productivity,
  update,
  planner,
  tracker,
  labs,
  progress,
  dateKey,
  todayKey,
  dayForDate,
  onOpenTab,
  updateSky,
  view: viewProp,
  onView,
}) {
  const [localView, setLocalView] = useState('today')
  const view = viewProp || localView
  const setView = onView || setLocalView
  const [focusLog, setFocusLog] = useState(loadFocusLog)
  const timeFormat = productivity.settings.timeFormat
  const day = dayForDate(dateKey)
  const today = dayForDate(todayKey)

  const weekStartThisWeek = weekKeysFor(todayKey, productivity.settings.weekStart)[0]
  const [reportStart, setReportStart] = useState(() => weekStartThisWeek)

  useEffect(() => {
    if (view === 'report') setFocusLog(loadFocusLog())
  }, [view])

  const report = useMemo(
    () =>
      reportComparison({
        planner,
        progress,
        productivity,
        labs,
        focusLog,
        startKey: reportStart,
        todayKey,
      }),
    [planner, progress, productivity, labs, focusLog, reportStart, todayKey]
  )

  const todayFocus = focusTotals(focusLog, todayKey)
  const stats = taskStats(productivity.tasks, todayKey)
  const todayTasks = useMemo(
    () => sortTasks(productivity.tasks.filter((task) => task.date === todayKey)),
    [productivity.tasks, todayKey]
  )
  const upcoming = sortDeadlines(productivity.deadlines).filter((deadline) => {
    const countdown = deadlineCountdown(deadline)
    return countdown && countdown.diff >= 0
  })

  const timeline = useMemo(() => {
    const items = []
    ;(today?.slots || []).forEach((slot) => {
      if (!WORK_TYPES.has(slot.type)) return
      items.push({
        id: `slot-${slot.id || slot.time}`,
        kind: slot.type === 'class' ? 'Class' : 'Study',
        title: slot.label,
        time: slot.time,
        start: Number.isFinite(slot.start) ? slot.start : planMinutes(slot.time),
        action: () => onOpenTab('today'),
      })
    })
    productivity.tasks
      .filter((task) => task.date === todayKey)
      .forEach((task) => {
        items.push({
          id: `task-${task.id}`,
          kind: 'Task',
          title: task.title,
          time: task.start ? formatClock(task.start, timeFormat) : 'Anytime',
          start: planMinutes(task.start) ?? 9999,
          done: task.status === 'done',
          action: () => setView('tasks'),
        })
      })
    LABS.forEach((lab) => {
      ;(labs?.labs?.[lab.id]?.slots || [])
        .filter((slot) => slot.date === todayKey && !slot.done)
        .forEach((slot) => {
          items.push({
            id: `lab-${lab.id}-${slot.id}`,
            kind: 'Lab',
            title: slot.title || `${lab.short} slot`,
            time: `${slot.start}–${slot.end}`,
            start: planMinutes(slot.start) ?? 9999,
            action: () => onOpenTab(`lab-${lab.id}`),
          })
        })
    })
    productivity.deadlines
      .filter((deadline) => deadline.date === todayKey)
      .forEach((deadline) => {
        items.push({
          id: `deadline-${deadline.id}`,
          kind: 'Deadline',
          title: deadline.title,
          time: deadline.time ? formatClock(deadline.time, timeFormat) : 'Due today',
          start: planMinutes(deadline.time) ?? 9999,
          action: () => setView('deadlines'),
        })
      })
    return items.sort((a, b) => (a.start ?? 9999) - (b.start ?? 9999))
  }, [today, productivity.tasks, productivity.deadlines, labs, todayKey, dateKey, timeFormat, onOpenTab])

  const toggleTask = (id) =>
    update((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === id
          ? {
              ...task,
              status: task.status === 'done' ? 'open' : 'done',
              completedAt: task.status === 'done' ? null : Date.now(),
            }
          : task
      ),
    }))

  const backupDays = weekKeysFor(todayKey, 'monday').map((key) => ({ dateKey: key, day: dayForDate(key) }))

  return (
    <section className="productivity">
      <header className="productivity-head">
        <div>
          <p className="eyebrow">Productivity desk</p>
          <h2>
            Tasks, deadlines &amp; focus
            <span className="productivity-date"> · {dateKey}</span>
          </h2>
          <p className="form-note">
            Planning lives beside your timetable — nothing here ever overwrites a scheduled block.
          </p>
        </div>
        <div className="productivity-stats">
          <span className="stat-pill">
            <b>{stats.today}</b> tasks today
          </span>
          <span className="stat-pill">
            <b>{activeDeadlineCount(productivity.deadlines)}</b> deadlines ahead
          </span>
          <span className="stat-pill">
            <b>{todayFocus.sessions}</b> focus · {durationLabel(todayFocus.minutes)}
          </span>
        </div>
      </header>

      <nav className="diet-tabs productivity-tabs" aria-label="Productivity sections">
        {VIEWS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`diet-tab${view === entry.id ? ' is-on' : ''}`}
            aria-pressed={view === entry.id}
            onClick={() => setView(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </nav>

      {view === 'today' && (
        <div className="productivity-today">
          <div className="productivity-cards">
            <article className="panel productivity-card">
              <p className="eyebrow">Today’s tasks</p>
              {todayTasks.length === 0 ? (
                <p className="form-note">Nothing planned for today.</p>
              ) : (
                <ul className="productivity-tasklist">
                  {todayTasks.map((task) => (
                    <li key={task.id} className={task.status === 'done' ? 'is-done' : ''}>
                      <label className="task-check">
                        <input
                          type="checkbox"
                          checked={task.status === 'done'}
                          onChange={() => toggleTask(task.id)}
                          aria-label={`Mark ${task.title} done`}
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
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setView('tasks')}>
                Manage tasks →
              </button>
            </article>

            <article className="panel productivity-card">
              <p className="eyebrow">Next deadlines</p>
              {upcoming.length === 0 ? (
                <p className="form-note">No deadlines saved yet.</p>
              ) : (
                <ul className="productivity-deadlines">
                  {upcoming.slice(0, 3).map((deadline) => {
                    const countdown = deadlineCountdown(deadline)
                    return (
                      <li key={deadline.id}>
                        <b>{deadline.title}</b>
                        <small>
                          {deadline.date} · {countdown?.label}
                        </small>
                      </li>
                    )
                  })}
                </ul>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setView('deadlines')}>
                All deadlines →
              </button>
            </article>

            <article className="panel productivity-card">
              <p className="eyebrow">Focus today</p>
              <p className="productivity-focus">
                <b>{todayFocus.sessions}</b> session{todayFocus.sessions === 1 ? '' : 's'} ·{' '}
                {durationLabel(todayFocus.minutes)}
              </p>
              <p className="form-note">
                Start Focus from any study block on today’s timetable; completed rounds are saved here and in
                the weekly report.
              </p>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onOpenTab('today')}>
                Open today’s timetable →
              </button>
            </article>
          </div>

          <section className="panel productivity-timeline">
            <p className="eyebrow">Today, in order</p>
            {timeline.length === 0 ? (
              <p className="diet-empty">No study blocks, tasks, lab work or deadlines saved for this date.</p>
            ) : (
              <ol>
                {timeline.map((item) => (
                  <li key={item.id} className={item.done ? 'is-done' : ''}>
                    <span className={`timeline-kind is-${item.kind.toLowerCase()}`}>{item.kind}</span>
                    <button type="button" className="timeline-title" onClick={item.action}>
                      {item.title}
                    </button>
                    <span className="timeline-time">{item.time}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}

      {view === 'tasks' && (
        <TasksPanel
          productivity={productivity}
          update={update}
          dateKey={dateKey}
          todayKey={todayKey}
          dayForDate={dayForDate}
          timeFormat={timeFormat}
        />
      )}

      {view === 'deadlines' && (
        <DeadlinesPanel
          productivity={productivity}
          update={update}
          todayKey={todayKey}
          timeFormat={timeFormat}
        />
      )}

      {view === 'report' && (
        <WeeklyReport
          report={report}
          timeFormat={timeFormat}
          onPrev={() => setReportStart((prev) => shiftDateKey(prev, -7))}
          onNext={() => setReportStart((prev) => shiftDateKey(prev, 7))}
          onThisWeek={() => setReportStart(weekStartThisWeek)}
          isCurrent={reportStart === weekStartThisWeek}
        />
      )}

      {view === 'settings' && (
        <SettingsPanel
          productivity={productivity}
          update={update}
          planner={planner}
          updateSky={updateSky}
        />
      )}

      {view === 'backup' && (
        <BackupPanel
          planner={planner}
          tracker={tracker}
          labs={labs}
          productivity={productivity}
          progress={progress}
          days={backupDays}
        />
      )}

      <p className="form-note productivity-foot">
        {day ? `Timetable for ${dateKey} loaded from the planner.` : 'No timetable data for this date.'}
        {' '}Saved automatically with the rest of the app; no cloud sync.
      </p>
    </section>
  )
}
