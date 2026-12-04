import { useMemo, useState } from 'react'
import {
  CAFFEINE_LIMITS,
  COFFEE_OPTIONS,
  COFFEE_SCHEDULE_SLOTS,
  coffeeCaution,
  coffeeCaffeine,
  coffeeCutoffClock,
  coffeeDayTotals,
  coffeeLogFor,
  coffeeOption,
  round,
} from '../utils/diet.js'
import { uid } from '../utils/id.js'
import { clockMinutes, minutesClock } from '../utils/planner.js'

function CoffeeSelect({ value, onChange }) {
  return (
    <select value={value} onChange={onChange}>
      {COFFEE_OPTIONS.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  )
}

/**
 * Coffee scheduling, caffeine guidance and a daily log. Nothing is scheduled
 * automatically: every cup is a deliberate choice, and the adult reference
 * limit is never applied silently when a caution flag is present.
 */
export default function CoffeePlanner({ diet, patchDiet, dateKey, day, slots = [] }) {
  const coffee = diet.coffee
  const caution = coffeeCaution(diet)
  const limitApplied = caution.any && coffee.limitMg === 400 ? null : coffee.limitMg
  const cutoff = coffeeCutoffClock(coffee, day)
  const cutoffMinutes = clockMinutes(cutoff)
  const totals = coffeeDayTotals(coffee, dateKey)
  const entries = coffeeLogFor(coffee, dateKey)
  const remaining = limitApplied === null ? null : Math.max(0, limitApplied - totals.caffeine)
  const [draft, setDraft] = useState({ optionId: 'milk', ml: 240, time: '', caffeine: '', milkMl: 0, sugarTsp: 0 })
  const [notice, setNotice] = useState('')

  const patchCoffee = (patch) =>
    patchDiet((current) => ({ ...current, coffee: { ...current.coffee, ...patch } }))

  const patchSchedule = (id, patch) =>
    patchCoffee({
      schedule: coffee.schedule.map((slot) => (slot.id === id ? { ...slot, ...patch } : slot)),
    })

  const patchLog = (updater) =>
    patchCoffee({
      logs: { ...coffee.logs, [dateKey]: updater(coffeeLogFor(coffee, dateKey)) },
    })

  const logCup = (optionId, ml, time, caffeineOverride, milkMl = 0, sugarTsp = 0) => {
    const option = coffeeOption(optionId)
    const size = Math.min(1000, Math.max(30, Math.round(Number(ml) || option.ml)))
    const override = Number(caffeineOverride)
    const milk = Math.min(300, Math.max(0, Math.round(Number(milkMl) || 0)))
    const sugar = Math.min(6, Math.max(0, Number(sugarTsp) || 0))
    const entry = {
      id: uid('cf'),
      optionId: option.id,
      ml: size,
      milkMl: milk,
      sugarTsp: sugar,
      caffeine: Number.isFinite(override) && override > 0 ? Math.round(override) : coffeeCaffeine(option.id, size),
      calories: Math.round(option.kcal * (size / option.ml) + milk * 0.61 + sugar * 16),
      time: /^\d{2}:\d{2}$/.test(time) ? time : '',
    }
    patchLog((list) => [...list, entry].slice(-30))
    setNotice(`${option.name} logged · ${entry.caffeine} mg caffeine`)
  }

  const removeEntry = (id) => patchLog((list) => list.filter((entry) => entry.id !== id))

  const editCaffeine = (id, value) => {
    const caffeine = Math.max(0, Math.min(1000, Math.round(Number(value) || 0)))
    patchLog((list) => list.map((entry) => (entry.id === id ? { ...entry, caffeine } : entry)))
  }

  const editMl = (id, value) => {
    const ml = Math.max(30, Math.min(1000, Math.round(Number(value) || 30)))
    patchLog((list) =>
      list.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              ml,
              calories: Math.round(
                coffeeOption(entry.optionId).kcal * (ml / coffeeOption(entry.optionId).ml) +
                  (entry.milkMl || 0) * 0.61 +
                  (entry.sugarTsp || 0) * 16
              ),
            }
          : entry
      )
    )
  }

  // A long study block earns an *optional* suggestion a little after it ends —
  // never an automatic cup, and never after the caffeine cutoff.
  const suggestion = useMemo(() => {
    const studies = slots
      .filter((slot) => slot.type === 'study' && Number.isFinite(slot.start) && slot.end - slot.start >= 75)
      .sort((a, b) => b.end - b.start - (a.end - a.start))
    const block = studies[0]
    if (!block || totals.cups >= 2) return null
    const at = block.end + 10
    if (cutoffMinutes !== null && at % 1440 > cutoffMinutes) return null
    return { block, clock: minutesClock(at) }
  }, [slots, totals.cups, cutoffMinutes])

  return (
    <div className="coffee">
      <div className="panel coffee-safety">
        <p className="eyebrow">☕ Caffeine &amp; sleep</p>
        <div className="coffee-safety__grid">
          <div>
            <label className="field">
              <span>My daily caffeine limit (mg)</span>
              <select value={coffee.limitMg} onChange={(event) => patchCoffee({ limitMg: Number(event.target.value) })}>
                {CAFFEINE_LIMITS.map((value) => (
                  <option key={value} value={value}>
                    {value} mg{value === 400 ? ' (general adult reference)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <p className="form-note">
              For healthy adults, general guidance is often about 400 mg a day. Sensitivity varies a lot with
              body size, medicine and how fast you metabolise caffeine.
            </p>
          </div>
          <div>
            <label className="field">
              <span>Stop caffeine this many hours before sleep</span>
              <select value={coffee.cutoffHours} onChange={(event) => patchCoffee({ cutoffHours: Number(event.target.value) })}>
                {[0, 4, 6, 8, 10, 12].map((value) => (
                  <option key={value} value={value}>
                    {value === 0 ? 'No cutoff' : `${value} hours`}
                  </option>
                ))}
              </select>
            </label>
            <p className="form-note">
              Your planned sleep time gives a cutoff of <b>{cutoff}</b>. Caffeine close to bedtime can make
              sleep shorter and lighter.
            </p>
          </div>
        </div>

        <div className="coffee-caution">
          <p className="eyebrow">Personal caution</p>
          <label className="toggle">
            <input
              type="checkbox"
              checked={coffee.caution.pregnant}
              onChange={(event) => patchCoffee({ caution: { ...coffee.caution, pregnant: event.target.checked } })}
            />
            Pregnant or breastfeeding
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={coffee.caution.condition}
              onChange={(event) => patchCoffee({ caution: { ...coffee.caution, condition: event.target.checked } })}
            />
            Heart, stomach, anxiety or another condition
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={coffee.caution.sensitive}
              onChange={(event) => patchCoffee({ caution: { ...coffee.caution, sensitive: event.target.checked } })}
            />
            Sensitive to caffeine
          </label>
        </div>

        {caution.any ? (
          <p className="diet-warn">
            {caution.under18 ? 'You are under 18. ' : ''}
            The general adult 400 mg figure is <b>not</b> being applied as your target. Choose a lower limit
            with a parent, doctor or pharmacist, and keep coffee occasional rather than routine.
            {caution.pregnant ? ' Pregnancy has its own, lower guidance — follow your clinician.' : ''}
          </p>
        ) : (
          <p className="form-note">
            Choose a lower limit any time. Decaf is always available. Coffee is not a replacement for sleep,
            food or water, and energy drinks are not recommended.
          </p>
        )}
        <p className="form-note">
          Caffeine estimates vary with coffee type, serving size and preparation — treat every number here
          as approximate.
        </p>
      </div>

      <div className="coffee-today panel">
        <div className="coffee-today__head">
          <div>
            <p className="eyebrow">Today</p>
            <p className="coffee-today__numbers">
              <b>{totals.cups}</b> {totals.cups === 1 ? 'cup' : 'cups'} · <b>{totals.caffeine}</b> mg caffeine ·{' '}
              {totals.calories} kcal
            </p>
          </div>
          <p className="coffee-remaining">
            {remaining === null ? (
              <span className="diet-warn">No personal limit applied</span>
            ) : (
              <>
                <b>{remaining} mg</b> left of {limitApplied} mg
              </>
            )}
          </p>
        </div>
        {limitApplied !== null && (
          <div className="diet-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, Math.round((totals.caffeine / limitApplied) * 100))}%` }} />
          </div>
        )}

        <form
          className="coffee-add"
          onSubmit={(event) => {
            event.preventDefault()
            logCup(draft.optionId, draft.ml, draft.time, draft.caffeine, draft.milkMl, draft.sugarTsp)
            setDraft({ optionId: 'milk', ml: 240, time: '', caffeine: '', milkMl: 0, sugarTsp: 0 })
          }}
        >
          <div className="field-row">
            <label className="field">
              <span>Coffee</span>
              <CoffeeSelect value={draft.optionId} onChange={(event) => setDraft({ ...draft, optionId: event.target.value })} />
            </label>
            <label className="field">
              <span>Size (ml)</span>
              <input type="number" min="30" max="1000" step="10" value={draft.ml} onChange={(event) => setDraft({ ...draft, ml: event.target.value })} />
            </label>
            <label className="field">
              <span>Time (optional)</span>
              <input type="time" value={draft.time} onChange={(event) => setDraft({ ...draft, time: event.target.value })} />
            </label>
            <label className="field">
              <span>Caffeine mg (optional)</span>
              <input
                type="number"
                min="0"
                max="1000"
                placeholder={String(coffeeCaffeine(draft.optionId, draft.ml))}
                value={draft.caffeine}
                onChange={(event) => setDraft({ ...draft, caffeine: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Milk (ml)</span>
              <input
                type="number"
                min="0"
                max="300"
                step="10"
                value={draft.milkMl}
                onChange={(event) => setDraft({ ...draft, milkMl: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Sugar (tsp)</span>
              <input
                type="number"
                min="0"
                max="6"
                step="0.5"
                value={draft.sugarTsp}
                onChange={(event) => setDraft({ ...draft, sugarTsp: event.target.value })}
              />
            </label>
            <button type="submit" className="btn btn-primary diet-add-btn">
              Log cup
            </button>
          </div>
          <p className="form-note">
            Estimated caffeine for this cup: <b>{coffeeCaffeine(draft.optionId, draft.ml)} mg</b>.
          </p>
        </form>

        {entries.length > 0 ? (
          <ul className="coffee-log">
            {entries.map((entry) => {
              const option = coffeeOption(entry.optionId)
              return (
                <li key={entry.id}>
                  <span className="coffee-log__icon" aria-hidden="true">
                    {option.emoji}
                  </span>
                  <div className="coffee-log__text">
                    <strong>{option.name}</strong>
                    <small>
                      {entry.time ? `${entry.time} · ` : ''}
                      {entry.ml} ml · {entry.calories} kcal
                      {entry.milkMl ? ` · ${entry.milkMl} ml milk` : ''}
                      {entry.sugarTsp ? ` · ${entry.sugarTsp} tsp sugar` : ''}
                    </small>
                  </div>
                  <label className="coffee-log__mg">
                    <span className="sr-only">Caffeine for {option.name}</span>
                    <input
                      type="number"
                      min="0"
                      max="1000"
                      value={entry.caffeine}
                      aria-label={`Caffeine in ${option.name}`}
                      onChange={(event) => editCaffeine(entry.id, event.target.value)}
                    />
                    mg
                  </label>
                  <button type="button" className="diet-x" aria-label={`Delete ${option.name} entry`} onClick={() => removeEntry(entry.id)}>
                    ✕
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="diet-empty">No coffee logged today.</p>
        )}
      </div>

      {suggestion && (
        <div className="coffee-suggestion panel">
          <p className="eyebrow">Optional coffee break</p>
          <p>
            <b>{suggestion.block.label}</b> is a long study block. If you want a cup, a good gap is around{' '}
            <b>{suggestion.clock}</b> — after the block and before your {cutoff} cutoff.
          </p>
          <div className="coffee-suggestion__actions">
            <button type="button" className="btn btn-primary" onClick={() => logCup('milk', 240, suggestion.clock, '')}>
              Log a 240 ml coffee
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => logCup('decaf', 240, suggestion.clock, '')}>
              Log decaf instead
            </button>
          </div>
          <p className="form-note">Nothing is scheduled automatically — this is only a suggestion.</p>
        </div>
      )}

      <div className="panel coffee-schedule">
        <p className="eyebrow">Coffee around study &amp; training</p>
        <p className="form-note">
          Pick the moments that suit you. Times are checked against your caffeine cutoff; you can still log a
          cup without a schedule.
        </p>
        <ul>
          {coffee.schedule.map((saved) => {
            const slot = COFFEE_SCHEDULE_SLOTS.find((entry) => entry.id === saved.id)
            const savedMinutes = clockMinutes(saved.time)
            const late =
              saved.enabled && savedMinutes !== null && cutoffMinutes !== null && savedMinutes > cutoffMinutes
            return (
              <li key={saved.id} className={saved.enabled ? '' : 'is-off'}>
                <label className="toggle">
                  <input type="checkbox" checked={saved.enabled} onChange={(event) => patchSchedule(saved.id, { enabled: event.target.checked })} />
                  {slot?.label || saved.id}
                </label>
                <label className="field">
                  <span>Time</span>
                  <input type="time" value={saved.time} onChange={(event) => patchSchedule(saved.id, { time: event.target.value })} />
                </label>
                <label className="field">
                  <span>Coffee</span>
                  <CoffeeSelect value={saved.optionId} onChange={(event) => patchSchedule(saved.id, { optionId: event.target.value })} />
                </label>
                <label className="field">
                  <span>ml</span>
                  <input type="number" min="30" max="1000" step="10" value={saved.ml} onChange={(event) => patchSchedule(saved.id, { ml: event.target.value })} />
                </label>
                <button type="button" className="btn btn-ghost" onClick={() => logCup(saved.optionId, saved.ml, saved.time, '')}>
                  Log this cup
                </button>
                {late && <p className="diet-warn">This is after your {cutoff} caffeine cutoff — consider decaf.</p>}
              </li>
            )
          })}
        </ul>
      </div>

      <div className="panel coffee-options">
        <p className="eyebrow">Coffee options</p>
        <div className="coffee-options__grid">
          {COFFEE_OPTIONS.map((option) => (
            <article key={option.id} className="coffee-option">
              <span className="coffee-option__emoji" aria-hidden="true">
                {option.emoji}
              </span>
              <strong>{option.name}</strong>
              <small>{option.ingredients}</small>
              <p>
                ≈ {option.caffeine} mg caffeine · {option.kcal} kcal / {option.ml} ml
              </p>
              <small className="form-note">{option.note}</small>
            </article>
          ))}
        </div>
        <p className="form-note">Estimates only; grind, brew strength and cup size all change the numbers.</p>
      </div>

      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}
    </div>
  )
}
