import { useMemo, useState } from 'react'
import { DAY_KEYS, WEEKDAY_LABELS, formatDateShort } from '../utils/academic.js'
import {
  addActivity,
  minutesClock,
  resolveDay,
  updateActivityRest,
  updateSettings,
} from '../utils/planner.js'
import {
  DAY_REST,
  NIGHT_REST,
  REST_DISCLAIMER,
  breakCategory,
  categoryLabel,
  restForSlot,
} from '../utils/rest.js'
import { weekDates } from '../utils/planDay.js'
import { formatDuration } from '../utils/time.js'
import SaveBar from './SaveBar.jsx'
import DietView from './DietView.jsx'

function SuggestionList({ title, items, icon }) {
  return (
    <div className="rest-pool">
      <p className="picks-kicker">{title}</p>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <span aria-hidden="true">{icon}</span> {item}
          </li>
        ))}
      </ul>
    </div>
  )
}

function BreakRow({ slot, dateKey, settings, onSave }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({
    drink: '',
    food: '',
    activity: '',
    note: '',
    ...(slot.rest || {}),
  })
  const category = breakCategory(dateKey, minutesClock(slot.start))
  const suggestion = restForSlot(slot, dateKey, settings)
  const duration = Math.max(0, (slot.end || 0) - (slot.start || 0))

  return (
    <li className="rest-row" data-category={category}>
      <div className="rest-row-main">
        <div className="rest-row-head">
          <span className={`rest-badge is-${category}`}>{categoryLabel(category)}</span>
          <span className="rest-time">{slot.time}</span>
          <span className="rest-duration">{duration ? formatDuration(duration) : '—'}</span>
        </div>
        <p className="rest-title">{slot.label}</p>
        {settings.recommendRest === false ? (
          <p className="rest-off">Suggestions are turned off in the planner settings.</p>
        ) : (
          <div className="rest-tips">
            {settings.recommendDrinks !== false && suggestion.drink && (
              <span className="rest-tip">🥤 {suggestion.drink}</span>
            )}
            {settings.recommendFood !== false && suggestion.food && (
              <span className="rest-tip">🍎 {suggestion.food}</span>
            )}
            {suggestion.activity && <span className="rest-tip">🚶 {suggestion.activity}</span>}
            {suggestion.note && <span className="rest-tip">📝 {suggestion.note}</span>}
            {suggestion.custom && <span className="rest-tip is-custom">your edit</span>}
          </div>
        )}
        <button type="button" className="btn btn-ghost rest-edit" onClick={() => setOpen((prev) => !prev)}>
          {open ? 'Close' : 'Edit suggestions'}
        </button>
      </div>

      {open && (
        <form
          className="rest-form"
          onSubmit={(event) => {
            event.preventDefault()
            onSave(draft)
            setOpen(false)
          }}
        >
          <div className="field-row">
            <label className="field">
              <span>Drink</span>
              <input
                value={draft.drink}
                placeholder={suggestion.drink || 'Automatic'}
                onChange={(event) => setDraft({ ...draft, drink: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Food</span>
              <input
                value={draft.food}
                placeholder={suggestion.food || 'Automatic'}
                onChange={(event) => setDraft({ ...draft, food: event.target.value })}
              />
            </label>
          </div>
          <label className="field">
            <span>Activity</span>
            <input
              value={draft.activity}
              placeholder={suggestion.activity || 'Automatic'}
              onChange={(event) => setDraft({ ...draft, activity: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Notes</span>
            <input
              value={draft.note}
              placeholder="Optional note for this break"
              onChange={(event) => setDraft({ ...draft, note: event.target.value })}
            />
          </label>
          <div className="rest-form-actions">
            <button type="submit" className="btn btn-primary">
              Save suggestion
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                const empty = { drink: '', food: '', activity: '', note: '' }
                setDraft(empty)
                onSave(empty)
                setOpen(false)
              }}
            >
              Reset to automatic
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
          <p className="form-note">Saved on this repeating break, so every week keeps it.</p>
        </form>
      )}
    </li>
  )
}

/** Rest & Break Planner: every break of the week, with editable suggestions. */
export default function RestView({ planner, store, weekStart }) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState({ title: 'Break', day: 'Mon', start: '16:00', end: '16:20' })

  const dates = useMemo(() => weekDates(weekStart), [weekStart])
  const days = useMemo(
    () =>
      DAY_KEYS.map((key) => {
        const day = resolveDay(planner, dates[key])
        return { ...day, breaks: day.slots.filter((slot) => slot.type === 'rest') }
      }),
    [planner, dates]
  )
  const settings = planner.settings

  function saveSuggestion(slot, rest) {
    store.update((prev) =>
      updateActivityRest(prev, {
        activityId: slot.activityId,
        extraId: slot.isExtra ? slot.activityId : null,
        rest,
      })
    )
  }

  function addBreak() {
    store.update((prev) =>
      addActivity(prev, {
        title: draft.title.trim() || 'Break',
        type: 'rest',
        days: [draft.day],
        start: draft.start,
        end: draft.end,
        point: false,
        recurrence: 'weekly',
        weeks: [],
        subject: '',
        rest: {},
      })
    )
    setAdding(false)
  }

  return (
    <section className="rest-view">
      <div className="day-head">
        <div>
          <p className="eyebrow">Rest, food &amp; breaks</p>
          <h2 className="day-title">Rest Planner</h2>
          <p className="planner-sub">Suggestions follow the real sun for each break, not an AM/PM label.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          + Add break
        </button>
      </div>

      <SaveBar store={store} label="diet and rest preferences" />

      <div className="diet-shell">
        <div className="day-head">
          <div>
            <p className="eyebrow">Diet + Eating</p>
            <h2 className="day-title">Healthy lean bulk</h2>
            <p className="planner-sub">
              Pakistani foods, a daily meal plan, estimated targets and a simple food log. Estimates only —
              not medical advice.
            </p>
          </div>
        </div>
        <DietView planner={planner} store={store} />
      </div>

      {adding && (
        <form
          className="panel rest-add"
          onSubmit={(event) => {
            event.preventDefault()
            addBreak()
          }}
        >
          <p className="eyebrow">New repeating break</p>
          <div className="field-row">
            <label className="field">
              <span>Name</span>
              <input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </label>
            <label className="field">
              <span>Day</span>
              <select value={draft.day} onChange={(event) => setDraft({ ...draft, day: event.target.value })}>
                {DAY_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {WEEKDAY_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Start</span>
              <input type="time" value={draft.start} onChange={(event) => setDraft({ ...draft, start: event.target.value })} />
            </label>
            <label className="field">
              <span>End</span>
              <input type="time" value={draft.end} onChange={(event) => setDraft({ ...draft, end: event.target.value })} />
            </label>
          </div>
          <div className="rest-form-actions">
            <button type="submit" className="btn btn-primary">
              Add break
            </button>
            <button type="button" className="btn" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="toggle-row panel rest-settings">
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.recommendRest}
            onChange={(event) => store.update((prev) => updateSettings(prev, { recommendRest: event.target.checked }))}
          />
          Suggest something for breaks
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.recommendDrinks}
            onChange={(event) => store.update((prev) => updateSettings(prev, { recommendDrinks: event.target.checked }))}
          />
          Include drinks
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.recommendFood}
            onChange={(event) => store.update((prev) => updateSettings(prev, { recommendFood: event.target.checked }))}
          />
          Include food
        </label>
      </div>

      <p className="rest-disclaimer">{REST_DISCLAIMER}</p>

      <div className="rest-days">
        {days.map((day) => (
          <article key={day.dateKey} className="panel rest-day">
            <header className="rest-day-head">
              <div>
                <p className="eyebrow">{WEEKDAY_LABELS[day.key]}</p>
                <h3>{formatDateShort(day.dateKey)}</h3>
              </div>
            </header>

            {day.breaks.length ? (
              <ul className="rest-list">
                {day.breaks.map((slot) => (
                  <BreakRow
                    key={slot.id}
                    slot={slot}
                    dateKey={day.dateKey}
                    settings={settings}
                    onSave={(rest) => saveSuggestion(slot, rest)}
                  />
                ))}
              </ul>
            ) : (
              <p className="lab-empty">No breaks on this day yet.</p>
            )}
          </article>
        ))}
      </div>

      <div className="panel rest-pools">
        <div>
          <p className="eyebrow">During the day</p>
          <h3>Daytime suggestions</h3>
          <div className="rest-pools-grid">
            <SuggestionList title="Drinks" items={DAY_REST.drinks} icon="🥤" />
            <SuggestionList title="Food" items={DAY_REST.foods} icon="🍎" />
            <SuggestionList title="Activities" items={DAY_REST.activities} icon="🚶" />
          </div>
        </div>
        <div>
          <p className="eyebrow">Late at night</p>
          <h3>Nighttime suggestions</h3>
          <p className="form-note">
            Lighter and sleep-friendly. No tea or coffee is suggested late at night, and a break never
            has to include food.
          </p>
          <div className="rest-pools-grid">
            <SuggestionList title="Drinks" items={NIGHT_REST.drinks} icon="🥤" />
            <SuggestionList title="Food" items={NIGHT_REST.foods} icon="🍎" />
            <SuggestionList title="Activities" items={NIGHT_REST.activities} icon="🌙" />
          </div>
        </div>
      </div>

      <p className="rest-foot">
        Want different options? Add your own drinks, snacks and activities in Planner → Settings.
      </p>
    </section>
  )
}
