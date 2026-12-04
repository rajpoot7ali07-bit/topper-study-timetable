import { useState } from 'react'
import { CATEGORIES } from '../data.js'
import { DAY_KEYS, WEEKDAY_LABELS, formatDateLong, formatDateShort } from '../utils/academic.js'
import { clockMinutes, minutesClock } from '../utils/planner.js'
import { formatDuration } from '../utils/time.js'

const RECURRENCE_OPTIONS = [
  { id: 'weekly', label: 'Every week' },
  { id: 'biweekly', label: 'Every 2 weeks' },
  { id: 'weeks', label: 'Custom academic weeks' },
]

const emptyForm = (day) => ({
  title: '',
  type: 'study',
  days: [day || 'Mon'],
  start: '09:00',
  end: '10:30',
  point: false,
  recurrence: 'weekly',
  weeks: '',
  subject: '',
  rest: { drink: '', food: '', activity: '', note: '' },
})

/**
 * One editor for a recurring rule and for a single weird week. The scope choice
 * decides whether the change touches only this date, everything from this date
 * forward, or the whole repeating rule.
 */
function addMinutes(clock, minutes) {
  return minutesClock((clockMinutes(clock) ?? 9 * 60) + minutes)
}

export default function ActivityForm({ target, defaults = {}, onSave, onCancel, onDelete }) {
  const { kind, activity, extra, dateKey } = target
  const source = activity || extra || {}
  const oneOff = kind === 'extra'

  const [form, setForm] = useState(() => {
    const base = { ...emptyForm(target.defaultDay), ...source }
    if (kind === 'new') {
      const length = base.type === 'rest' ? defaults.breakMinutes || 15 : defaults.studyMinutes || 90
      base.end = addMinutes(base.start || '09:00', length)
    }
    return {
      ...base,
      days: source.days?.length ? source.days : [target.defaultDay || 'Mon'],
      weeks: (source.weeks || []).join(', '),
      rest: { drink: '', food: '', activity: '', note: '', ...(source.rest || {}) },
      point: Boolean(source.point),
    }
  })
  const [scope, setScope] = useState('all')
  const [error, setError] = useState('')

  const set = (field, value) => setForm((prev) => ({ ...prev, [field]: value }))
  const setRest = (field, value) =>
    setForm((prev) => ({ ...prev, rest: { ...prev.rest, [field]: value } }))

  const startMinutes = clockMinutes(form.start)
  const endMinutes = clockMinutes(form.end)
  const duration =
    !form.point && startMinutes !== null && endMinutes !== null
      ? endMinutes > startMinutes
        ? endMinutes - startMinutes
        : endMinutes + 1440 - startMinutes
      : null

  function toggleDay(day) {
    setForm((prev) => {
      const active = prev.days.includes(day)
      const next = active ? prev.days.filter((item) => item !== day) : [...prev.days, day]
      return { ...prev, days: next.length ? next : prev.days }
    })
  }

  function submit(event) {
    event.preventDefault()
    if (!form.title.trim()) {
      setError('Give the activity a name.')
      return
    }
    if (!form.start) {
      setError('Pick a start time.')
      return
    }
    if (!form.point && duration === 0) {
      setError('End time must differ from the start — or tick “single time” for a point such as sleep.')
      return
    }

    const fields = {
      title: form.title.trim(),
      type: form.type,
      days: [...form.days].sort((a, b) => DAY_KEYS.indexOf(a) - DAY_KEYS.indexOf(b)),
      start: form.start,
      end: form.point ? form.start : form.end,
      point: form.point,
      recurrence: form.recurrence,
      weeks: form.weeks
        .split(/[^0-9]+/)
        .filter(Boolean)
        .map(Number)
        .filter((number) => number > 0 && number < 100),
      subject: form.subject.trim(),
      rest: {
        drink: form.rest.drink.trim(),
        food: form.rest.food.trim(),
        activity: form.rest.activity.trim(),
        note: form.rest.note.trim(),
      },
    }

    setError('')
    onSave(fields, kind === 'activity' ? scope : 'all')
  }

  return (
    <form className="panel activity-form" onSubmit={submit}>
      <div className="activity-form-head">
        <div>
          <p className="eyebrow">{kind === 'new' ? 'New recurring activity' : oneOff ? 'One-off activity' : 'Edit activity'}</p>
          <h3>{kind === 'new' ? 'Add to the schedule' : form.title || 'Activity'}</h3>
        </div>
        <button type="button" className="btn btn-icon" onClick={onCancel} aria-label="Close editor">
          ✕
        </button>
      </div>

      <label className="field span-2">
        <span>Activity</span>
        <input
          value={form.title}
          onChange={(event) => set('title', event.target.value)}
          placeholder="e.g. Computer Networks Lab"
          autoFocus
        />
      </label>

      <div className="field-row">
        <label className="field">
          <span>Category</span>
          <select value={form.type} onChange={(event) => set('type', event.target.value)}>
            {CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Subject (optional)</span>
          <input
            value={form.subject}
            onChange={(event) => set('subject', event.target.value)}
            placeholder="e.g. Computer Networks"
          />
        </label>
      </div>

      {!oneOff && (
        <fieldset className="field-group">
          <legend>Days</legend>
          <div className="day-picks">
            {DAY_KEYS.map((day) => (
              <button
                key={day}
                type="button"
                className={`chip-pick${form.days.includes(day) ? ' is-on' : ''}`}
                aria-pressed={form.days.includes(day)}
                onClick={() => toggleDay(day)}
                title={WEEKDAY_LABELS[day]}
              >
                {day}
              </button>
            ))}
            <button
              type="button"
              className="btn btn-ghost day-all"
              onClick={() => set('days', [...DAY_KEYS])}
            >
              Every day
            </button>
          </div>
        </fieldset>
      )}

      <div className="field-row">
        <label className="field">
          <span>{form.point ? 'Time' : 'Start'}</span>
          <input
            type="time"
            value={form.start}
            onChange={(event) => set('start', event.target.value)}
            required
          />
        </label>
        {!form.point && (
          <label className="field">
            <span>End</span>
            <input
              type="time"
              value={form.end}
              onChange={(event) => set('end', event.target.value)}
              required
            />
          </label>
        )}
        <label className="field field-check">
          <input
            type="checkbox"
            checked={form.point}
            onChange={(event) => set('point', event.target.checked)}
          />
          <span>Single time (sleep, wake)</span>
        </label>
      </div>

      <p className="form-note">
        {form.point
          ? 'A point in time, not a block.'
          : duration
            ? `Duration ${formatDuration(duration)}${endMinutes !== null && startMinutes !== null && endMinutes <= startMinutes ? ' · runs past midnight' : ''}`
            : 'Pick a start and end.'}
      </p>

      {!oneOff && (
        <div className="field-row">
          <label className="field">
            <span>Repeats</span>
            <select value={form.recurrence} onChange={(event) => set('recurrence', event.target.value)}>
              {RECURRENCE_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {form.recurrence === 'weeks' && (
            <label className="field">
              <span>Academic weeks (e.g. 3, 5, 7)</span>
              <input
                value={form.weeks}
                onChange={(event) => set('weeks', event.target.value)}
                placeholder="3, 5, 7"
              />
            </label>
          )}
        </div>
      )}

      {form.type === 'rest' && (
        <fieldset className="field-group">
          <legend>Rest suggestions for this break</legend>
          <p className="form-note">
            Leave any field blank to use the automatic day/night suggestion. These are general
            wellness ideas, not medical advice.
          </p>
          <div className="field-row">
            <label className="field">
              <span>Drink</span>
              <input value={form.rest.drink} onChange={(event) => setRest('drink', event.target.value)} placeholder="Automatic" />
            </label>
            <label className="field">
              <span>Food</span>
              <input value={form.rest.food} onChange={(event) => setRest('food', event.target.value)} placeholder="Automatic" />
            </label>
          </div>
          <label className="field">
            <span>Activity</span>
            <input value={form.rest.activity} onChange={(event) => setRest('activity', event.target.value)} placeholder="Automatic" />
          </label>
          <label className="field">
            <span>Notes</span>
            <input value={form.rest.note} onChange={(event) => setRest('note', event.target.value)} placeholder="Optional" />
          </label>
        </fieldset>
      )}

      {kind === 'activity' && (
        <fieldset className="field-group">
          <legend>Apply this change to</legend>
          <div className="scope-picks">
            {[
              { id: 'occurrence', label: 'Only this occurrence', hint: formatDateLong(dateKey) },
              { id: 'future', label: 'This and future occurrences', hint: `From ${formatDateShort(dateKey)}` },
              { id: 'all', label: 'Entire recurring schedule', hint: 'Every week' },
            ].map((option) => (
              <label key={option.id} className={`scope-pick${scope === option.id ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="scope"
                  value={option.id}
                  checked={scope === option.id}
                  onChange={() => setScope(option.id)}
                />
                <span>{option.label}</span>
                <small>{option.hint}</small>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="activity-form-actions">
        <button type="submit" className="btn btn-primary">
          Save changes
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        {kind !== 'new' && (
          <button type="button" className="btn btn-danger" onClick={() => onDelete(scope)}>
            Delete{kind === 'activity' ? ' according to scope' : ''}
          </button>
        )}
      </div>
    </form>
  )
}
