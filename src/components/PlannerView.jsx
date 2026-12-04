import { useEffect, useMemo, useState } from 'react'
import { CATEGORIES } from '../data.js'
import {
  DAY_KEYS,
  WEEKDAY_LABELS,
  academicBadges,
  diffDays,
  formatDateLong,
  formatDateShort,
  formatMonthTitle,
  formatWeekRange,
  monthMatrix,
  semesterWeeks,
  weekNumberFor,
  weekStartKey,
} from '../utils/academic.js'
import {
  addActivity,
  applyActivityDelete,
  applyActivityEdit,
  archiveSemester,
  removeExtra,
  resolveDay,
  updateExtra,
  updateSemester,
  updateSettings,
} from '../utils/planner.js'
import { semesterOverview, weeklyBalance } from '../utils/balance.js'
import { dateKeyOf, parseDateKey, shiftDateKey, weekDates } from '../utils/planDay.js'
import { formatDuration } from '../utils/time.js'
import { uid } from '../utils/id.js'
import SaveBar from './SaveBar.jsx'
import ActivityForm from './ActivityForm.jsx'
import SkySettings from './SkySettings.jsx'

const VIEWS = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'semester', label: 'Semester' },
  { id: 'settings', label: 'Settings' },
]

const WORK = new Set(['class', 'study', 'night'])

const typeLabel = (id) => CATEGORIES.find((category) => category.id === id)?.label || id

function Metric({ label, value, note }) {
  return (
    <div className="balance-metric">
      <strong>{value}</strong>
      <span>{label}</span>
      {note && <small>{note}</small>}
    </div>
  )
}

function BalancePanel({ balance, weekNumber }) {
  return (
    <section className="panel balance-panel" aria-label="Weekly study and rest balance">
      <div className="balance-head">
        <div>
          <p className="eyebrow">Weekly balance</p>
          <h3>Week {weekNumber} at a glance</h3>
        </div>
      </div>

      <div className="balance-grid">
        <Metric label="Study planned" value={`${balance.plannedStudy}h`} />
        <Metric label="Study done" value={`${balance.doneStudy}h`} />
        <Metric label="Lab planned" value={`${balance.plannedLab}h`} />
        <Metric label="Lab done" value={`${balance.doneLab}h`} />
        <Metric label="Rest time" value={formatDuration(balance.restMinutes)} />
        <Metric
          label="Average sleep"
          value={balance.averageSleep ? formatDuration(balance.averageSleep) : '—'}
          note={
            balance.sleepLabels
              ? `${balance.sleepLabels.sleepLabel} → ${balance.sleepLabels.wakeLabel}`
              : ''
          }
        />
        <Metric
          label="Revision blocks"
          value={`${balance.revisionDone}/${balance.revisionTotal}`}
          note="ticked / planned"
        />
        <Metric label="Deadlines" value={balance.deadlines.length} note="next 14 days" />
      </div>

      {balance.warnings.length > 0 && (
        <ul className="balance-warnings">
          {balance.warnings.map((warning) => (
            <li key={warning.id}>
              <span aria-hidden="true">⚖️</span> {warning.text}
            </li>
          ))}
        </ul>
      )}

      {balance.deadlines.length > 0 && (
        <div className="balance-deadlines">
          <p className="picks-kicker">Upcoming academic deadlines</p>
          <ul>
            {balance.deadlines.map((deadline) => (
              <li key={deadline.id}>
                <span>{deadline.label}</span>
                <b>{formatDateShort(deadline.date)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ListEditor({ label, items, placeholder, onAdd, onRemove }) {
  const [draft, setDraft] = useState('')

  function add() {
    const value = draft.trim()
    if (!value) return
    onAdd(value)
    setDraft('')
  }

  return (
    <div className="list-editor">
      <span className="field-label">{label}</span>
      <div className="list-editor-row">
        <input
          value={draft}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              add()
            }
          }}
        />
        <button type="button" className="btn" onClick={add}>
          + Add
        </button>
      </div>
      {items.length > 0 && (
        <div className="chip-row">
          {items.map((item, index) => (
            <span key={`${item}-${index}`} className="chip chip-removable">
              {item}
              <button
                type="button"
                className="chip-remove"
                aria-label={`Remove ${item}`}
                onClick={() => onRemove(index)}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

function WeekChips({ label, weeks, total, onChange }) {
  const active = new Set(weeks)
  return (
    <div className="week-chips">
      <span className="field-label">{label}</span>
      <div className="chip-row">
        {Array.from({ length: total }, (_, index) => index + 1).map((number) => (
          <button
            key={number}
            type="button"
            className={`chip-pick chip-small${active.has(number) ? ' is-on' : ''}`}
            aria-pressed={active.has(number)}
            onClick={() => onChange(number)}
          >
            {number}
          </button>
        ))}
      </div>
    </div>
  )
}

function SettingsPanel({ planner, store, onWeekChange, ambient, onAmbient }) {
  const semester = planner.semester
  const settings = planner.settings
  const totalWeeks = semesterWeeks(semester)
  const [holiday, setHoliday] = useState({ date: '', label: '' })
  const [vacation, setVacation] = useState({ from: '', to: '', label: '' })
  const [newSemester, setNewSemester] = useState({
    name: '',
    startDate: weekStartKey(dateKeyOf(new Date())),
    weeks: totalWeeks,
  })

  const setSemester = (patch) => store.update((prev) => updateSemester(prev, patch))
  const setSetting = (patch) => store.update((prev) => updateSettings(prev, patch))

  function addHoliday() {
    if (!holiday.date) return
    setSemester({ holidays: [...semester.holidays, { id: uid('hol'), date: holiday.date, label: holiday.label }] })
    setHoliday({ date: '', label: '' })
  }

  function addVacation() {
    if (!vacation.from || !vacation.to) return
    setSemester({
      vacations: [
        ...semester.vacations,
        { id: uid('vac'), from: vacation.from, to: vacation.to, label: vacation.label },
      ],
    })
    setVacation({ from: '', to: '', label: '' })
  }

  function toggleWeek(field, number) {
    const list = new Set(semester[field] || [])
    if (list.has(number)) list.delete(number)
    else list.add(number)
    setSemester({ [field]: [...list].sort((a, b) => a - b) })
  }

  function toggleOwlDay(day) {
    const active = settings.nightOwlDays.includes(day)
    const next = active
      ? settings.nightOwlDays.filter((item) => item !== day)
      : [...settings.nightOwlDays, day]
    setSetting({ nightOwlDays: next })
  }

  function startNewSemester() {
    if (!newSemester.startDate) return
    if (
      !window.confirm(
        'Start a new semester? The current semester settings are archived; your timetable, study progress, labs and tracker stay saved.'
      )
    ) {
      return
    }
    store.update((prev) =>
      archiveSemester(prev, {
        name: newSemester.name.trim() || 'New semester',
        startDate: newSemester.startDate,
        weeks: Math.max(1, Math.min(60, Number(newSemester.weeks) || 16)),
        holidays: [],
        vacations: [],
        examWeeks: [],
        midtermWeeks: [],
        finalWeeks: [],
      })
    )
    onWeekChange(weekStartKey(newSemester.startDate))
    setNewSemester({ name: '', startDate: '', weeks: totalWeeks })
  }

  return (
    <div className="settings-stack">
      <section className="panel settings-card">
        <p className="eyebrow">Academic calendar</p>
        <h3>Semester</h3>
        <div className="field-row">
          <label className="field">
            <span>Semester name</span>
            <input value={semester.name} onChange={(event) => setSemester({ name: event.target.value })} />
          </label>
          <label className="field">
            <span>Start date (Monday)</span>
            <input
              type="date"
              value={semester.startDate}
              onChange={(event) => setSemester({ startDate: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Total weeks</span>
            <input
              type="number"
              min="1"
              max="60"
              value={semester.weeks}
              onChange={(event) => setSemester({ weeks: Number(event.target.value) || 1 })}
            />
          </label>
          <label className="field">
            <span>End date</span>
            <input
              type="date"
              value={shiftDateKey(semester.startDate, totalWeeks * 7 - 1)}
              onChange={(event) => {
                const value = event.target.value
                if (!value) return
                const span = diffDays(semester.startDate, value)
                if (span < 0) return
                setSemester({ weeks: Math.max(1, Math.min(60, Math.ceil((span + 1) / 7))) })
              }}
            />
          </label>
        </div>
        <p className="form-note">
          Semester ends {formatDateLong(shiftDateKey(semester.startDate, totalWeeks * 7 - 1))} · today
          is week {weekNumberFor(dateKeyOf(new Date()), semester)}. Week 1 snaps to the Monday of the
          chosen start date, because recurring rules are Monday-based. Weeks keep generating after the
          semester ends, so the timetable never stops.
        </p>
      </section>

      <section className="panel settings-card">
        <p className="eyebrow">Days off</p>
        <h3>Holidays &amp; vacations</h3>
        <p className="form-note">
          Marked clearly in the calendar and week view. Lectures are never removed automatically — edit
          that day if the university cancels it.
        </p>
        <div className="field-row">
          <label className="field">
            <span>Holiday date</span>
            <input type="date" value={holiday.date} onChange={(event) => setHoliday({ ...holiday, date: event.target.value })} />
          </label>
          <label className="field">
            <span>Label</span>
            <input value={holiday.label} placeholder="e.g. University holiday" onChange={(event) => setHoliday({ ...holiday, label: event.target.value })} />
          </label>
          <button type="button" className="btn settings-add" onClick={addHoliday}>
            + Add holiday
          </button>
        </div>
        {semester.holidays.length > 0 && (
          <ul className="settings-list">
            {semester.holidays.map((item) => (
              <li key={item.id}>
                <span>{formatDateLong(item.date)}</span>
                <small>{item.label || 'Holiday'}</small>
                <button
                  type="button"
                  className="btn btn-icon btn-icon-danger"
                  aria-label="Remove holiday"
                  onClick={() => setSemester({ holidays: semester.holidays.filter((entry) => entry.id !== item.id) })}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="field-row vacation-row">
          <label className="field">
            <span>Vacation from</span>
            <input type="date" value={vacation.from} onChange={(event) => setVacation({ ...vacation, from: event.target.value })} />
          </label>
          <label className="field">
            <span>To</span>
            <input type="date" value={vacation.to} onChange={(event) => setVacation({ ...vacation, to: event.target.value })} />
          </label>
          <label className="field">
            <span>Label</span>
            <input value={vacation.label} placeholder="e.g. Mid-semester break" onChange={(event) => setVacation({ ...vacation, label: event.target.value })} />
          </label>
          <button type="button" className="btn settings-add" onClick={addVacation}>
            + Add vacation
          </button>
        </div>
        {semester.vacations.length > 0 && (
          <ul className="settings-list">
            {semester.vacations.map((item) => (
              <li key={item.id}>
                <span>{formatDateShort(item.from)} → {formatDateShort(item.to)}</span>
                <small>{item.label || 'Vacation'}</small>
                <button
                  type="button"
                  className="btn btn-icon btn-icon-danger"
                  aria-label="Remove vacation"
                  onClick={() => setSemester({ vacations: semester.vacations.filter((entry) => entry.id !== item.id) })}
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel settings-card">
        <p className="eyebrow">Exam periods</p>
        <h3>Academic weeks</h3>
        <WeekChips label="Midterm weeks" weeks={semester.midtermWeeks} total={totalWeeks} onChange={(number) => toggleWeek('midtermWeeks', number)} />
        <WeekChips label="Exam weeks" weeks={semester.examWeeks} total={totalWeeks} onChange={(number) => toggleWeek('examWeeks', number)} />
        <WeekChips label="Final exam weeks" weeks={semester.finalWeeks} total={totalWeeks} onChange={(number) => toggleWeek('finalWeeks', number)} />
      </section>

      <section className="panel settings-card">
        <p className="eyebrow">Routine</p>
        <h3>Study, breaks and sleep</h3>
        <div className="field-row">
          <label className="field">
            <span>Focus block (minutes)</span>
            <input
              type="number"
              min="10"
              max="240"
              value={settings.studyMinutes}
              onChange={(event) => setSetting({ studyMinutes: Number(event.target.value) })}
            />
          </label>
          <label className="field">
            <span>Break (minutes)</span>
            <input
              type="number"
              min="3"
              max="90"
              value={settings.breakMinutes}
              onChange={(event) => setSetting({ breakMinutes: Number(event.target.value) })}
            />
          </label>
          <label className="field">
            <span>Wake-up time</span>
            <input type="time" value={settings.wakeTime} onChange={(event) => setSetting({ wakeTime: event.target.value })} />
          </label>
          <label className="field">
            <span>Sleep time</span>
            <input type="time" value={settings.sleepTime} onChange={(event) => setSetting({ sleepTime: event.target.value })} />
          </label>
        </div>

        <p className="form-note">
          Focus and break lengths are the starting duration for new study and break activities; edit any
          activity to fine-tune its own block.
        </p>

        <div className="week-chips">
          <span className="field-label">Night owl days</span>
          <div className="chip-row">
            {DAY_KEYS.map((day) => (
              <button
                key={day}
                type="button"
                className={`chip-pick${settings.nightOwlDays.includes(day) ? ' is-on' : ''}`}
                aria-pressed={settings.nightOwlDays.includes(day)}
                onClick={() => toggleOwlDay(day)}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-row">
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.recommendRest}
              onChange={(event) => setSetting({ recommendRest: event.target.checked })}
            />
            Rest suggestions
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.recommendDrinks}
              onChange={(event) => setSetting({ recommendDrinks: event.target.checked })}
            />
            Drink suggestions
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={settings.recommendFood}
              onChange={(event) => setSetting({ recommendFood: event.target.checked })}
            />
            Food suggestions
          </label>
        </div>

        <ListEditor
          label="Your own drinks"
          items={settings.customDrinks}
          placeholder="e.g. Coconut water"
          onAdd={(value) => setSetting({ customDrinks: [...settings.customDrinks, value] })}
          onRemove={(index) =>
            setSetting({ customDrinks: settings.customDrinks.filter((_, position) => position !== index) })
          }
        />
        <ListEditor
          label="Your own snacks"
          items={settings.customFoods}
          placeholder="e.g. Roasted chickpeas"
          onAdd={(value) => setSetting({ customFoods: [...settings.customFoods, value] })}
          onRemove={(index) =>
            setSetting({ customFoods: settings.customFoods.filter((_, position) => position !== index) })
          }
        />
        <ListEditor
          label="Your own break activities"
          items={settings.customActivities}
          placeholder="e.g. Water the plants"
          onAdd={(value) => setSetting({ customActivities: [...settings.customActivities, value] })}
          onRemove={(index) =>
            setSetting({
              customActivities: settings.customActivities.filter((_, position) => position !== index),
            })
          }
        />
      </section>

      <SkySettings
        settings={settings.sky}
        ambient={ambient}
        onAmbient={onAmbient}
        onChange={(patch) => setSetting({ sky: { ...settings.sky, ...patch } })}
      />

      <section className="panel settings-card">
        <p className="eyebrow">End of semester</p>
        <h3>Start a new semester</h3>
        <p className="form-note">
          Archives the current semester settings. Your recurring timetable, revision tracker, labs and
          every completed day stay saved.
        </p>
        <div className="field-row">
          <label className="field">
            <span>Name</span>
            <input value={newSemester.name} placeholder="e.g. Semester 6" onChange={(event) => setNewSemester({ ...newSemester, name: event.target.value })} />
          </label>
          <label className="field">
            <span>Start date</span>
            <input type="date" value={newSemester.startDate} onChange={(event) => setNewSemester({ ...newSemester, startDate: event.target.value })} />
          </label>
          <label className="field">
            <span>Weeks</span>
            <input
              type="number"
              min="1"
              max="60"
              value={newSemester.weeks}
              onChange={(event) => setNewSemester({ ...newSemester, weeks: Number(event.target.value) || 16 })}
            />
          </label>
          <button type="button" className="btn btn-primary settings-add" onClick={startNewSemester}>
            Start semester
          </button>
        </div>

        {planner.archived.length > 0 && (
          <ul className="semester-archive">
            {planner.archived.map((entry, index) => (
              <li key={`${entry.name}-${index}`}>
                <strong>{entry.name}</strong>
                <span>
                  {formatDateShort(entry.startDate)} · {entry.weeks} weeks · archived{' '}
                  {new Date(entry.archivedAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export default function PlannerView({
  planner,
  store,
  progress,
  labs,
  weekStart,
  todayKey,
  onWeekChange,
  onPickDate,
  ambient,
  onAmbient,
}) {
  const [view, setView] = useState('week')
  const [editor, setEditor] = useState(null)
  const [month, setMonth] = useState(() => {
    const date = parseDateKey(weekStart)
    return { year: date.getFullYear(), month: date.getMonth() }
  })

  const dates = useMemo(() => weekDates(weekStart), [weekStart])
  const days = useMemo(() => DAY_KEYS.map((key) => resolveDay(planner, dates[key])), [planner, dates])
  const balance = useMemo(
    () => weeklyBalance(planner, progress, weekStart, { labs }),
    [planner, progress, weekStart, labs]
  )
  const weekNumber = weekNumberFor(weekStart, planner.semester)
  const totalWeeks = semesterWeeks(planner.semester)
  const overview = useMemo(
    () => (view === 'semester' ? semesterOverview(planner, progress) : []),
    [view, planner, progress]
  )

  useEffect(() => {
    if (view !== 'month') return
    const date = parseDateKey(weekStart)
    setMonth({ year: date.getFullYear(), month: date.getMonth() })
  }, [view, weekStart])

  const monthWeeks = useMemo(() => monthMatrix(month.year, month.month), [month])
  const monthCells = useMemo(() => {
    const map = {}
    monthWeeks.flat().filter(Boolean).forEach((dateKey) => {
      const day = resolveDay(planner, dateKey)
      map[dateKey] = {
        work: day.slots.filter((slot) => WORK.has(slot.type)).length,
        rest: day.slots.filter((slot) => slot.type === 'rest').length,
        badges: academicBadges(day.meta),
      }
    })
    return map
  }, [planner, monthWeeks])

  function openSlot(slot, dateKey) {
    if (slot.isExtra) {
      const extra = planner.extras.find((item) => item.id === slot.activityId)
      if (extra) setEditor({ kind: 'extra', extra, dateKey })
      return
    }
    const activity = planner.activities.find((item) => item.id === slot.activityId)
    if (activity) setEditor({ kind: 'activity', activity, dateKey })
  }

  function saveEditor(fields, scope) {
    const current = editor
    if (!current) return
    store.update((prev) => {
      if (current.kind === 'new') return addActivity(prev, fields)
      if (current.kind === 'extra') return updateExtra(prev, current.extra.id, fields)
      return applyActivityEdit(prev, {
        activityId: current.activity.id,
        dateKey: current.dateKey,
        fields,
        scope,
      })
    })
    setEditor(null)
  }

  function deleteEditor(scope) {
    const current = editor
    if (!current) return
    const message =
      current.kind === 'extra'
        ? 'Delete this one-off activity?'
        : scope === 'all'
          ? 'Delete this activity from the entire recurring schedule?'
          : scope === 'future'
            ? 'Delete this and all future occurrences?'
            : 'Delete only this occurrence?'
    if (!window.confirm(message)) return

    store.update((prev) => {
      if (current.kind === 'extra') return removeExtra(prev, current.extra.id)
      return applyActivityDelete(prev, {
        activityId: current.activity.id,
        dateKey: current.dateKey,
        scope,
      })
    })
    setEditor(null)
  }

  function openWeek(row) {
    onWeekChange(shiftDateKey(planner.semester.startDate, (row.number - 1) * 7))
    setView('week')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  function shiftMonth(delta) {
    setMonth((prev) => {
      const date = new Date(prev.year, prev.month + delta, 1)
      return { year: date.getFullYear(), month: date.getMonth() }
    })
  }

  return (
    <section className="planner">
      <div className="day-head">
        <div>
          <p className="eyebrow">Recurring academic planner</p>
          <h2 className="day-title">Planner</h2>
          <p className="planner-sub">
            {planner.semester.name} · {formatWeekRange(weekStart)} · Week {weekNumber} of {totalWeeks}
          </p>
        </div>
      </div>

      <SaveBar store={store} label="planner changes" extra={<span className="save-hint">Recurring rules, semester and rest preferences</span>} />

      <div className="planner-switch" role="tablist" aria-label="Planner views">
        {VIEWS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={view === entry.id}
            className={`lab-switch-button${view === entry.id ? ' is-active' : ''}`}
            onClick={() => setView(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {view === 'week' && (
        <>
          {editor && (
            <ActivityForm
              target={editor}
              defaults={planner.settings}
              onSave={saveEditor}
              onCancel={() => setEditor(null)}
              onDelete={deleteEditor}
            />
          )}

          <BalancePanel balance={balance} weekNumber={weekNumber} />

          <div className="plan-toolbar">
            <div>
              <p className="eyebrow">Recurring schedule</p>
              <h3>Every Monday to Sunday, automatically</h3>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                setEditor({ kind: 'new', dateKey: weekStart, defaultDay: DAY_KEYS[0] })
              }
            >
              + Add activity
            </button>
          </div>
          <p className="plan-note">
            Click any activity to edit it. Choose “only this occurrence” for a one-week change,
            “this and future” for a schedule change, or “entire schedule” for the permanent rule.
          </p>

          <div className="plan-week">
            {days.map((day) => {
              const badges = academicBadges(day.meta)
              return (
                <article
                  key={day.dateKey}
                  className={`plan-day${day.dateKey === todayKey ? ' is-today' : ''}`}
                >
                  <header className="plan-day-head">
                    <div>
                      <span className="plan-day-name">{WEEKDAY_LABELS[day.key]}</span>
                      <small>{formatDateShort(day.dateKey)}</small>
                    </div>
                    <button
                      type="button"
                      className="btn btn-icon plan-add"
                      aria-label={`Add activity on ${WEEKDAY_LABELS[day.key]}`}
                      onClick={() => setEditor({ kind: 'new', dateKey: day.dateKey, defaultDay: day.key })}
                    >
                      +
                    </button>
                  </header>

                  {badges.length > 0 && (
                    <div className="plan-badges">
                      {badges.map((badge, index) => (
                        <span key={`${badge.id}-${index}`} className={`badge badge-${badge.id}`}>
                          {badge.label}
                        </span>
                      ))}
                    </div>
                  )}

                  <ul className="plan-slots">
                    {day.slots.map((slot) => (
                      <li key={slot.id} className="plan-slot" data-tone={slot.type}>
                        <button
                          type="button"
                          className="plan-slot-button"
                          onClick={() => openSlot(slot, day.dateKey)}
                          title={`${slot.time} · ${typeLabel(slot.type)}`}
                        >
                          <span className="plan-slot-time">{slot.time}</span>
                          <span className="plan-slot-label">
                            {slot.label}
                            {slot.isExtra && <em> · one-off</em>}
                          </span>
                          <span className="plan-slot-type">{typeLabel(slot.type)}</span>
                        </button>
                      </li>
                    ))}
                    {!day.slots.length && <li className="plan-empty">No activities</li>}
                  </ul>
                </article>
              )
            })}
          </div>
        </>
      )}

      {view === 'month' && (
        <div className="panel cal-panel">
          <div className="cal-head">
            <button type="button" className="btn btn-icon" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              ←
            </button>
            <div>
              <p className="eyebrow">Monthly calendar</p>
              <h3>{formatMonthTitle(month.year, month.month)}</h3>
            </div>
            <button type="button" className="btn btn-icon" onClick={() => shiftMonth(1)} aria-label="Next month">
              →
            </button>
          </div>

          <div className="cal-weekdays">
            {DAY_KEYS.map((key) => (
              <span key={key}>{key}</span>
            ))}
          </div>

          <div className="cal-weeks">
            {monthWeeks.map((week, weekIndex) => (
              <div className="cal-week" key={`week-${weekIndex}`}>
                {week.map((dateKey, dayIndex) => {
                  if (!dateKey) return <span key={`empty-${dayIndex}`} className="cal-cell is-empty" />
                  const info = monthCells[dateKey] || { work: 0, rest: 0, badges: [] }
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      className={`cal-cell${dateKey === todayKey ? ' is-today' : ''}${
                        info.badges.length ? ' has-event' : ''
                      }`}
                      onClick={() => onPickDate(dateKey)}
                      title={info.badges.map((badge) => badge.label).join(' · ') || 'Open this day'}
                    >
                      <span className="cal-date">{Number(dateKey.slice(8))}</span>
                      <span className="cal-dots" aria-hidden="true">
                        {info.work > 0 && <i className="cal-dot cal-dot-work" />}
                        {info.rest > 0 && <i className="cal-dot cal-dot-rest" />}
                      </span>
                      {info.badges.slice(0, 1).map((badge, index) => (
                        <small key={`${badge.id}-${index}`} className="cal-badge">
                          {badge.label}
                        </small>
                      ))}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          <p className="cal-legend">
            <i className="cal-dot cal-dot-work" /> study / class · <i className="cal-dot cal-dot-rest" /> rest ·
            click a day to open it
          </p>
        </div>
      )}

      {view === 'semester' && (
        <>
          <div className="panel sem-panel">
            <div className="sem-head">
              <div>
                <p className="eyebrow">Semester overview</p>
                <h3>{planner.semester.name}</h3>
                <p className="planner-sub">
                  {formatDateLong(planner.semester.startDate)} →{' '}
                  {formatDateLong(shiftDateKey(planner.semester.startDate, totalWeeks * 7 - 1))}
                </p>
              </div>
            </div>

            <div className="sem-table">
              <div className="sem-row sem-row-head" aria-hidden="true">
                <span>Week</span>
                <span>Dates</span>
                <span>Study</span>
                <span>Lab</span>
                <span>Done</span>
                <span>Rest</span>
                <span />
              </div>
              {overview.map((row) => (
                <button
                  key={row.number}
                  type="button"
                  className={`sem-row${row.number === weekNumber ? ' is-current' : ''}`}
                  onClick={() => openWeek(row)}
                >
                  <span className="sem-week">
                    {row.number}
                    {(row.exam || row.midterm || row.finals) && (
                      <i className="sem-flag" title="Exam period">
                        ★
                      </i>
                    )}
                  </span>
                  <span>{formatDateShort(row.start)} – {formatDateShort(row.end)}</span>
                  <span>{row.studyHours}h</span>
                  <span>{row.labHours}h</span>
                  <span>{row.doneHours}h</span>
                  <span>{row.restHours}h</span>
                  <span className="sem-tags">
                    {row.midterm && <em>midterm</em>}
                    {row.exam && <em>exam</em>}
                    {row.finals && <em>finals</em>}
                    {row.holidayDays > 0 && <em>{row.holidayDays} day off</em>}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {planner.archived.length > 0 && (
            <div className="panel sem-panel">
              <div className="sem-head">
                <div>
                  <p className="eyebrow">Earlier semesters</p>
                  <h3>Academic history</h3>
                </div>
              </div>
              <ul className="semester-archive">
                {planner.archived.map((entry, index) => (
                  <li key={`${entry.name}-${index}`}>
                    <strong>{entry.name}</strong>
                    <span>
                      {formatDateShort(entry.startDate)} · {entry.weeks} weeks · archived{' '}
                      {new Date(entry.archivedAt).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="form-note">
                Study progress, completed days, lab practicals and tracker revisions are kept in
                their own stores and are never cleared when a semester ends.
              </p>
            </div>
          )}
        </>
      )}

      {view === 'settings' && (
        <SettingsPanel
          planner={planner}
          store={store}
          onWeekChange={onWeekChange}
          ambient={ambient}
          onAmbient={onAmbient}
        />
      )}
    </section>
  )
}
