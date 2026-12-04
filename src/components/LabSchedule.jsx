import { useMemo, useState } from 'react'
import { LABS, LAB_SLOT_TYPES, PREP_STATUSES } from '../data.js'
import { dateKeyOf, shiftDateKey } from '../utils/planDay.js'
import {
  emptySlot,
  labItems,
  practicalLabel,
  slotClockRange,
  slotDayLabel,
  slotMinutes,
  slotState,
  upcomingDeadlines,
  weekSlotMatrix,
} from '../utils/labs.js'
import { formatDuration } from '../utils/time.js'

const VIEWS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'all', label: 'All sessions' },
]

const STATE_LABELS = {
  live: 'In progress',
  upcoming: 'Upcoming',
  done: 'Completed',
  missed: 'Missed',
}

const typeLabel = (id) => LAB_SLOT_TYPES.find((type) => type.id === id)?.short || 'Slot'

function dayLabel(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

function SlotForm({ practicals, slot, onSave, onCancel }) {
  const [form, setForm] = useState(slot)
  const bind = (field) => ({
    value: form[field] ?? '',
    onChange: (event) => setForm((prev) => ({ ...prev, [field]: event.target.value })),
  })
  const duration = slotMinutes(form)

  return (
    <form
      className="lab-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSave(form)
      }}
    >
      <div className="lab-form-grid">
        <label className="span-2">
          <span>Practical</span>
          <select {...bind('practicalId')}>
            <option value="">No specific practical</option>
            {practicals.map((practical) => (
              <option key={practical.id} value={practical.id}>
                {practicalLabel(practical)}
              </option>
            ))}
          </select>
        </label>
        <label className="span-2">
          <span>Topic (optional)</span>
          <input {...bind('title')} placeholder="e.g. ACL + routing table practice" />
        </label>
        <label>
          <span>Date</span>
          <input {...bind('date')} type="date" required />
        </label>
        <label>
          <span>Slot type</span>
          <select {...bind('type')}>
            {LAB_SLOT_TYPES.map((type) => (
              <option key={type.id} value={type.id}>
                {type.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Start</span>
          <input {...bind('start')} type="time" required />
        </label>
        <label>
          <span>End</span>
          <input {...bind('end')} type="time" required />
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
        <p className="lab-form-note">Duration: {duration ? formatDuration(duration) : '—'}</p>
      </div>

      <div className="lab-form-actions">
        <button type="submit" className="btn btn-primary">
          Save slot
        </button>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function SlotRow({ item, now, owned, onToggle, onEdit, onRemove }) {
  const state = slotState(item.slot, now)
  const range = slotClockRange(item.slot)
  const title = item.slot.title || (item.practical ? practicalLabel(item.practical) : 'Lab slot')

  return (
    <li className={`lab-slot ${item.lab.tone} state-${state}`}>
      <span className="lab-slot-tag">{item.lab.short}</span>
      <div className="lab-slot-main">
        <p className="lab-slot-title">{title}</p>
        <p className="lab-slot-meta">
          {typeLabel(item.slot.type)} · {slotDayLabel(item, now)} · {range.startLabel}–
          {range.endLabel} · {formatDuration(slotMinutes(item.slot))}
        </p>
      </div>
      <span className={`pill state-pill state-${state}`}>{STATE_LABELS[state]}</span>
      {owned && (
        <span className="lab-slot-tools">
          <label className="lab-done">
            <input type="checkbox" checked={item.slot.done} onChange={onToggle} />
            Done
          </label>
          <button type="button" className="btn" onClick={onEdit}>
            Edit
          </button>
          <button
            type="button"
            className="btn btn-icon btn-icon-danger"
            aria-label={`Delete ${title}`}
            onClick={onRemove}
          >
            ✕
          </button>
        </span>
      )}
    </li>
  )
}

export default function LabSchedule({ lab, data, labs, onChange, now }) {
  const todayKey = dateKeyOf(new Date(now))
  const [view, setView] = useState('weekly')
  const [date, setDate] = useState(todayKey)
  const [weekStart, setWeekStart] = useState(todayKey)
  const [filter, setFilter] = useState('both')
  const [draft, setDraft] = useState(null)

  const items = useMemo(() => labItems(labs), [labs])
  const matrix = useMemo(() => weekSlotMatrix(labs, weekStart), [labs, weekStart])
  const deadlines = useMemo(() => upcomingDeadlines(labs, weekStart, 13), [labs, weekStart])

  const dayItems = items.filter((item) => item.slot.date === date)
  const allItems = items
    .filter((item) => filter === 'both' || item.lab.id === filter)
    .sort((a, b) => b.start - a.start)

  function openNewSlot() {
    setDraft(emptySlot({ date: view === 'daily' ? date : todayKey }))
  }

  function persistSlot(values) {
    onChange((current) => {
      const exists = current.slots.some((slot) => slot.id === values.id)
      const slots = exists
        ? current.slots.map((slot) => (slot.id === values.id ? { ...slot, ...values } : slot))
        : [...current.slots, values]
      return { ...current, slots }
    })
    setDraft(null)
  }

  function toggleDone(slot) {
    onChange((current) => {
      const found = current.slots.find((entry) => entry.id === slot.id)
      if (!found) return current
      const done = !found.done
      // Completing a lab session also ticks its practical; never the reverse.
      const practicals =
        done && found.type === 'session' && found.practicalId
          ? current.practicals.map((practical) =>
              practical.id === found.practicalId ? { ...practical, done: true } : practical
            )
          : current.practicals
      return {
        ...current,
        practicals,
        slots: current.slots.map((entry) => (entry.id === slot.id ? { ...entry, done } : entry)),
      }
    })
  }

  function removeSlot(slot) {
    if (!window.confirm('Delete this lab slot?')) return
    onChange((current) => ({
      ...current,
      slots: current.slots.filter((entry) => entry.id !== slot.id),
    }))
  }

  const counts = {
    scheduled: items.length,
    done: items.filter((item) => item.slot.done).length,
    missed: items.filter((item) => slotState(item.slot, now) === 'missed').length,
  }

  return (
    <section className="lab-section">
      <div className="lab-summary">
        <div className="lab-summary-stats">
          <span>
            <b>{counts.scheduled}</b> lab slots
          </span>
          <span>
            <b>{counts.done}</b> completed
          </span>
          <span>
            <b>{counts.missed}</b> missed
          </span>
        </div>
        <button type="button" className="btn btn-primary" onClick={openNewSlot}>
          + Add lab slot
        </button>
      </div>

      {draft && (
        <div className="panel lab-panel">
          <p className="lab-kicker">{draft.id && data.slots.some((slot) => slot.id === draft.id) ? 'Edit lab slot' : `New ${lab.short} slot`}</p>
          <SlotForm
            practicals={data.practicals}
            slot={draft}
            onSave={persistSlot}
            onCancel={() => setDraft(null)}
          />
        </div>
      )}

      <div className="lab-switch" role="tablist" aria-label="Lab schedule views">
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

      {view === 'daily' && (
        <div className="panel lab-panel">
          <div className="lab-day-head">
            <p className="lab-kicker">Daily lab view</p>
            <span className="lab-day-controls">
              <button type="button" className="btn" onClick={() => setDate(shiftDateKey(date, -1))}>
                ←
              </button>
              <input
                type="date"
                value={date}
                aria-label="Lab day"
                onChange={(event) => setDate(event.target.value || todayKey)}
              />
              <button type="button" className="btn" onClick={() => setDate(shiftDateKey(date, 1))}>
                →
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setDate(todayKey)}>
                Today
              </button>
            </span>
          </div>
          <p className="lab-day-label">{dayLabel(date)}</p>
          {dayItems.length ? (
            <ul className="lab-slot-list">
              {dayItems.map((item) => (
                <SlotRow
                  key={item.slot.id}
                  item={item}
                  now={now}
                  owned={item.lab.id === lab.id}
                  onToggle={() => toggleDone(item.slot)}
                  onEdit={() => setDraft(item.slot)}
                  onRemove={() => removeSlot(item.slot)}
                />
              ))}
            </ul>
          ) : (
            <p className="lab-empty">No lab slots on {dayLabel(date)}.</p>
          )}
        </div>
      )}

      {view === 'weekly' && (
        <div className="panel lab-panel">
          <div className="lab-day-head">
            <p className="lab-kicker">Weekly lab schedule</p>
            <span className="lab-day-controls">
              <button
                type="button"
                className="btn"
                onClick={() => setWeekStart(shiftDateKey(weekStart, -7))}
              >
                ←
              </button>
              <input
                type="date"
                value={weekStart}
                aria-label="Week starting"
                onChange={(event) => setWeekStart(event.target.value || todayKey)}
              />
              <button
                type="button"
                className="btn"
                onClick={() => setWeekStart(shiftDateKey(weekStart, 7))}
              >
                →
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setWeekStart(todayKey)}>
                This week
              </button>
            </span>
          </div>

          <div className="lab-week">
            {matrix.map((day) => (
              <article
                key={day.dateKey}
                className={`lab-week-day${day.dateKey === todayKey ? ' is-today' : ''}`}
              >
                <header>
                  <span>{day.dayKey}</span>
                  <small>{day.dateKey.slice(8)}</small>
                </header>
                {day.items.length ? (
                  <ul>
                    {day.items.map((item) => {
                      const state = slotState(item.slot, now)
                      const range = slotClockRange(item.slot)
                      return (
                        <li key={item.slot.id} className={`${item.lab.tone} state-${state}`}>
                          <b>{range.startLabel}</b>
                          <span>{item.slot.title || practicalLabel(item.practical) || typeLabel(item.slot.type)}</span>
                          <small>
                            {typeLabel(item.slot.type)} · {STATE_LABELS[state]}
                          </small>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <p className="lab-week-empty">—</p>
                )}
              </article>
            ))}
          </div>

          <div className="lab-week-foot">
            <div>
              <p className="lab-kicker">Upcoming lab deadlines</p>
              {deadlines.length ? (
                <ul className="lab-deadlines">
                  {deadlines.map(({ lab: deadlineLab, practical }) => (
                    <li key={`${deadlineLab.id}-${practical.id}`}>
                      <span className={`lab-dot ${deadlineLab.tone}`} aria-hidden="true" />
                      {deadlineLab.short} · {practicalLabel(practical)}
                      <b>{dayLabel(practical.deadline)}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="lab-empty">No deadlines in this range.</p>
              )}
            </div>
            <div className="lab-legend">
              <p className="lab-kicker">Legend</p>
              {LABS.map((entry) => (
                <span key={entry.id} className="lab-legend-item">
                  <span className={`lab-dot ${entry.tone}`} aria-hidden="true" />
                  {entry.short}
                </span>
              ))}
              <span className="lab-legend-item state-done">Completed</span>
              <span className="lab-legend-item state-missed">Missed</span>
            </div>
          </div>
        </div>
      )}

      {view === 'all' && (
        <div className="panel lab-panel">
          <div className="lab-day-head">
            <p className="lab-kicker">All lab sessions</p>
            <span className="lab-day-controls">
              <select value={filter} aria-label="Filter by lab" onChange={(event) => setFilter(event.target.value)}>
                <option value="both">Both labs</option>
                {LABS.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.short}
                  </option>
                ))}
              </select>
            </span>
          </div>
          {allItems.length ? (
            <ul className="lab-slot-list">
              {allItems.map((item) => (
                <SlotRow
                  key={item.slot.id}
                  item={item}
                  now={now}
                  owned={item.lab.id === lab.id}
                  onToggle={() => toggleDone(item.slot)}
                  onEdit={() => setDraft(item.slot)}
                  onRemove={() => removeSlot(item.slot)}
                />
              ))}
            </ul>
          ) : (
            <p className="lab-empty">No lab sessions yet — add one above.</p>
          )}
        </div>
      )}
    </section>
  )
}
