import { formatDateShort } from '../utils/academic.js'
import { durationLabel, formatClock } from '../utils/productivity.js'

const pct = (value, total) => (total ? Math.min(100, Math.round((value / total) * 100)) : 0)

const delta = (current, previous, unit, { better = 'up' } = {}) => {
  if (!previous) return null
  const change = current - previous
  if (change === 0) return { text: 'same as last week', tone: 'flat' }
  const good = better === 'up' ? change > 0 : change < 0
  return {
    text: `${change > 0 ? '+' : ''}${change} ${unit} vs last week`,
    tone: good ? 'good' : 'bad',
  }
}

function Metric({ label, value, note, children }) {
  return (
    <article className="report-metric panel">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
      {children}
    </article>
  )
}

function Bar({ value, total, tone = '' }) {
  return (
    <div className={`report-bar ${tone}`} aria-hidden="true">
      <i style={{ width: `${pct(value, total)}%` }} />
    </div>
  )
}

/**
 * Weekly productivity, computed only from saved activity: completed timetable
 * blocks, tasks, focus history, lab progress and deadlines.
 */
// Deadline titles are the visitor's own text, so the printed page escapes them.
const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  )

export default function WeeklyReport({ report, timeFormat, onPrev, onNext, onThisWeek, isCurrent }) {
  const { current, previous } = report
  const studyHours = Math.round((current.completedMinutes / 60) * 10) / 10
  const plannedHours = Math.round((current.plannedMinutes / 60) * 10) / 10
  const prevHours = previous ? Math.round((previous.completedMinutes / 60) * 10) / 10 : 0
  const studyDelta = delta(studyHours, prevHours, 'h')
  const focusDelta = delta(current.focusMinutes, previous?.focusMinutes || 0, 'min')
  const taskDelta = delta(current.tasks.done, previous?.tasks.done || 0, 'tasks')

  const printReport = () => {
    const rows = [
      ['Planned study', `${plannedHours} h`],
      ['Completed study', `${studyHours} h (${current.completionPct}%)`],
      ['Focus sessions', `${current.focusSessions} · ${durationLabel(current.focusMinutes)}`],
      ['Tasks', `${current.tasks.done} done · ${current.tasks.missed} missed of ${current.tasks.total}`],
      ...current.labs.map((lab) => [lab.name, `${lab.done}/${lab.total} practicals (${lab.pct}%)`]),
    ]
    const subjectRows = current.subjects
      .filter((subject) => subject.plannedMinutes || subject.completedMinutes)
      .map(
        (subject) =>
          `<tr><td>${subject.name}</td><td>${Math.round((subject.plannedMinutes / 60) * 10) / 10} h</td><td>${
            Math.round((subject.completedMinutes / 60) * 10) / 10
          } h</td></tr>`
      )
      .join('')
    const deadlineRows = current.deadlines
      .map(
        (deadline) =>
          `<li>${escapeHtml(deadline.title)} — ${deadline.date}${deadline.time ? ` ${formatClock(deadline.time, timeFormat)}` : ''}</li>`
      )
      .join('')
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Weekly productivity report</title>
      <style>body{font-family:system-ui,sans-serif;padding:28px;color:#111;max-width:760px}h1{font-size:22px;margin:0 0 4px}p.muted{color:#666;font-size:12px}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #ddd;font-size:13px}th{background:#f5f5f5}ul{font-size:13px}</style>
      </head><body>
      <h1>Weekly productivity report</h1>
      <p class="muted">${formatDateShort(current.startKey)} – ${formatDateShort(current.endKey)} · generated ${new Date().toLocaleString()}</p>
      <table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody>
      ${rows.map(([label, value]) => `<tr><td>${label}</td><td>${value}</td></tr>`).join('')}
      </tbody></table>
      <h2>Subject distribution</h2>
      <table><thead><tr><th>Subject</th><th>Planned</th><th>Completed</th></tr></thead><tbody>${
        subjectRows || '<tr><td colspan="3">No subject-matched blocks this week.</td></tr>'
      }</tbody></table>
      <h2>Upcoming deadlines</h2>
      <ul>${deadlineRows || '<li>No upcoming deadlines.</li>'}</ul>
      <p class="muted">Computed from saved progress, focus history, tasks and lab checklists. Overlapping blocks are counted once.</p>
      </body></html>`
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write(html)
    win.document.close()
    win.focus()
    win.print()
  }

  return (
    <div className="report">
      <div className="report-toolbar panel">
        <div>
          <p className="eyebrow">Weekly performance</p>
          <p className="report-range">
            {formatDateShort(current.startKey)} – {formatDateShort(current.endKey)}
          </p>
        </div>
        <div className="report-toolbar__actions">
          <button type="button" className="btn btn-ghost" onClick={onPrev}>
            ← Previous
          </button>
          {!isCurrent && (
            <button type="button" className="btn btn-ghost" onClick={onThisWeek}>
              This week
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={onNext}>
            Next →
          </button>
          <button type="button" className="btn" onClick={printReport}>
            Print report
          </button>
        </div>
      </div>

      {current.plannedMinutes === 0 && current.focusSessions === 0 && current.tasks.total === 0 ? (
        <p className="diet-empty">
          No saved activity for this week yet. Complete timetable blocks, finish focus sessions or add tasks
          and this report fills itself in.
        </p>
      ) : (
        <>
          <div className="report-metrics">
            <Metric
              label="Study time"
              value={`${studyHours} h`}
              note={`of ${plannedHours} h planned · ${current.completionPct}% done`}
            >
              <Bar value={current.completedMinutes} total={current.plannedMinutes} />
              {studyDelta && <small className={`report-delta is-${studyDelta.tone}`}>{studyDelta.text}</small>}
            </Metric>
            <Metric
              label="Focus sessions"
              value={current.focusSessions}
              note={`${durationLabel(current.focusMinutes)} focused`}
            >
              {focusDelta && <small className={`report-delta is-${focusDelta.tone}`}>{focusDelta.text}</small>}
            </Metric>
            <Metric
              label="Tasks"
              value={current.tasks.done}
              note={`${current.tasks.missed} missed · ${current.tasks.total} planned`}
            >
              <Bar value={current.tasks.done} total={current.tasks.total || 1} tone="is-task" />
              {taskDelta && <small className={`report-delta is-${taskDelta.tone}`}>{taskDelta.text}</small>}
            </Metric>
            <Metric label="Weekly completion" value={`${current.completionPct}%`} note="completed vs planned study">
              <Bar value={current.completionPct} total={100} tone="is-task" />
            </Metric>
          </div>

          <div className="report-grid">
            <section className="panel report-subjects">
              <p className="eyebrow">Subject-wise distribution</p>
              <ul>
                {current.subjects.map((subject) => (
                  <li key={subject.name}>
                    <span className="report-subject-name">
                      {subject.name} <small>{subject.level}</small>
                    </span>
                    <Bar value={subject.completedMinutes} total={subject.plannedMinutes || 1} />
                    <span className="report-subject-time">
                      {Math.round((subject.completedMinutes / 60) * 10) / 10} /{' '}
                      {Math.round((subject.plannedMinutes / 60) * 10) / 10} h
                    </span>
                  </li>
                ))}
              </ul>
              <p className="form-note">Only blocks whose text names the subject are counted.</p>
            </section>

            <section className="panel report-labs">
              <p className="eyebrow">Lab preparation</p>
              <ul>
                {current.labs.map((lab) => (
                  <li key={lab.id}>
                    <span>{lab.short}</span>
                    <Bar value={lab.done} total={lab.total || 1} />
                    <b>
                      {lab.done}/{lab.total}
                    </b>
                  </li>
                ))}
              </ul>
              {current.labs.every((lab) => lab.total === 0) && (
                <p className="form-note">No lab practicals added yet.</p>
              )}
            </section>

            <section className="panel report-deadlines">
              <p className="eyebrow">Upcoming deadlines</p>
              {current.deadlines.length === 0 ? (
                <p className="form-note">Nothing upcoming.</p>
              ) : (
                <ul>
                  {current.deadlines.map((deadline) => (
                    <li key={deadline.id}>
                      <b>{deadline.title}</b>
                      <small>
                        {deadline.subject ? `${deadline.subject} · ` : ''}
                        {deadline.date}
                        {deadline.time ? ` ${formatClock(deadline.time, timeFormat)}` : ''}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {previous && (previous.completedMinutes > 0 || previous.tasks.total > 0) && (
              <section className="panel report-compare">
                <p className="eyebrow">Last week</p>
                <ul>
                  <li>
                    Study <b>{prevHours} h</b>
                  </li>
                  <li>
                    Focus <b>{durationLabel(previous.focusMinutes)}</b>
                  </li>
                  <li>
                    Tasks done <b>{previous.tasks.done}</b>
                  </li>
                  <li>
                    Completion <b>{previous.completionPct}%</b>
                  </li>
                </ul>
                <p className="form-note">Comparison appears only when last week has saved activity.</p>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  )
}
