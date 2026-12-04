import { useMemo, useState } from 'react'
import { appNow } from '../utils/clock.js'
import { getPlanDay } from '../utils/planDay.js'
import { resolveDay } from '../utils/planner.js'
import { weekStartKey } from '../utils/academic.js'
import { uid } from '../utils/id.js'
import {
  FOOD_GROUPS,
  MEAL_SLOTS,
  dayNutrition,
  estimateTargets,
  foodById,
  itemsNutrition,
  mealsInStudyBlocks,
  nextMeal,
  nextWaterReminder,
  proteinConsistency,
  resolveTargets,
  round,
  suggestMealTimes,
  planForDay,
  waterReminderTimes,
  weightTrend,
  activeFoods,
  foodsBySection,
} from '../utils/diet.js'
import FoodImage from './FoodImage.jsx'
import { removePhoto, savePhoto } from '../utils/photoStore.js'
import FoodLibrary from './FoodLibrary.jsx'
import GroceryPlanner from './GroceryPlanner.jsx'
import CoffeePlanner from './CoffeePlanner.jsx'

const pct = (value, target) =>
  !target ? 0 : Math.min(100, Math.max(0, Math.round((value / target) * 100)))

const mealLabel = (id) => MEAL_SLOTS.find((meal) => meal.id === id)?.label || id
const mealIcon = (id) => MEAL_SLOTS.find((meal) => meal.id === id)?.icon || '🍽'

const emptyFood = {
  name: '',
  group: 'protein',
  unit: 'g',
  servingLabel: '',
  servingGrams: 100,
  kcal: '',
  protein: '',
  carbs: '',
  fat: '',
}

function FoodSelect({ diet, value, onChange, label = 'Food' }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {foodsBySection(diet).map((group) => {
          const { foods } = group
          return (
            <optgroup key={group.id} label={`${group.icon} ${group.label}`}>
              {foods.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name}
                </option>
              ))}
            </optgroup>
          )
        })}
      </select>
    </label>
  )
}

function Bar({ label, value, target, unit = '' }) {
  return (
    <div className="diet-bar-row">
      <div className="diet-bar-head">
        <span>{label}</span>
        <b>
          {round(value)}
          {target ? ` / ${round(target)}` : ''} {unit}
        </b>
      </div>
      <div className="diet-bar" aria-hidden="true">
        <i style={{ width: `${pct(value, target)}%` }} />
      </div>
      {target ? <small className="diet-bar-left">{Math.max(0, round(target - value))} {unit} left</small> : null}
    </div>
  )
}

export default function DietView({ planner, store }) {
  const diet = planner.settings.diet
  const [tab, setTab] = useState('today')
  const todayKey = getPlanDay(appNow()).dateKey
  const [dateKey, setDateKey] = useState(todayKey)
  const [quick, setQuick] = useState({ meal: 'breakfast', food: activeFoods(diet)[0]?.id || '', grams: 100 })
  const [planQuick, setPlanQuick] = useState({ meal: 'breakfast', food: activeFoods(diet)[0]?.id || '', grams: 100 })
  const [foodDraft, setFoodDraft] = useState(emptyFood)
  const [editingFood, setEditingFood] = useState(null)
  const [weightDraft, setWeightDraft] = useState({
    date: todayKey,
    kg: '',
    waist: '',
    arm: '',
    chest: '',
    note: '',
  })
  const [replacing, setReplacing] = useState(null)
  const [favMeal, setFavMeal] = useState('breakfast')

  const targets = resolveTargets(diet)
  const day = useMemo(() => resolveDay(planner, dateKey), [planner, dateKey])
  const log = diet.logs[dateKey] || { meals: {}, water: 0 }
  const totals = dayNutrition(diet, log)
  const waterTarget = targets.waterMl
  const nowMinutes = (() => {
    const now = appNow()
    return now.getHours() * 60 + now.getMinutes()
  })()
  const todayPlan = day ? planForDay(diet.plan, day.slots) : diet.plan
  const upcoming = nextMeal(todayPlan, nowMinutes)
  const waterPlan = diet.waterPlan || {}
  const waterOn = waterPlan.enabled !== false
  const waterTimes = waterReminderTimes(waterPlan, day?.slots || [])
  const nextWater = nextWaterReminder(waterPlan, day?.slots || [], nowMinutes)
  const clashes = day ? mealsInStudyBlocks(diet.plan, day.slots) : []
  const trend = weightTrend(diet.weights)
  const proteinWeek = proteinConsistency(diet, targets.protein, todayKey)
  const weekKey = weekStartKey(todayKey)
  const workoutsLogged = diet.weeks[weekKey]?.workouts || 0

  function patchDiet(updater) {
    store.update((prev) => {
      const current = prev.settings.diet
      const next = typeof updater === 'function' ? updater(current) : updater
      return { ...prev, settings: { ...prev.settings, diet: next } }
    })
  }

  function patchLog(updater) {
    patchDiet((current) => {
      const currentLog = current.logs[dateKey] || { meals: {}, water: 0 }
      return { ...current, logs: { ...current.logs, [dateKey]: updater(currentLog) } }
    })
  }

  function logPlanned(meal) {
    patchLog((current) => ({
      ...current,
      meals: {
        ...current.meals,
        [meal.id]: { done: true, items: meal.items.map((entry) => ({ ...entry })) },
      },
    }))
  }

  function clearMeal(mealId) {
    patchLog((current) => {
      const meals = { ...current.meals }
      delete meals[mealId]
      return { ...current, meals }
    })
  }

  function toggleDone(mealId) {
    patchLog((current) => {
      const meal = current.meals[mealId]
      if (!meal) return current
      return { ...current, meals: { ...current.meals, [mealId]: { ...meal, done: !meal.done } } }
    })
  }

  function addFood() {
    const grams = Math.max(1, Number(quick.grams) || 100)
    if (!quick.food) return
    patchLog((current) => {
      const meal = current.meals[quick.meal] || { done: false, items: [] }
      return {
        ...current,
        meals: {
          ...current.meals,
          [quick.meal]: { ...meal, items: [...meal.items, { foodId: quick.food, grams }] },
        },
      }
    })
  }

  function setLoggedGrams(mealId, index, grams) {
    patchLog((current) => {
      const meal = current.meals[mealId]
      if (!meal) return current
      return {
        ...current,
        meals: {
          ...current.meals,
          [mealId]: {
            ...meal,
            items: meal.items.map((entry, i) =>
              i === index ? { ...entry, grams: Math.max(1, Number(grams) || 1) } : entry
            ),
          },
        },
      }
    })
  }

  function removeLoggedItem(mealId, index) {
    patchLog((current) => {
      const meal = current.meals[mealId]
      if (!meal) return current
      return {
        ...current,
        meals: { ...current.meals, [mealId]: { ...meal, items: meal.items.filter((_, i) => i !== index) } },
      }
    })
  }

  function setWater(value) {
    patchLog((current) => ({ ...current, water: Math.min(8000, Math.max(0, Math.round(value))) }))
  }

  // Added, not set, so quick repeated taps cannot overwrite each other.
  function addWater(delta) {
    patchLog((current) => ({
      ...current,
      water: Math.min(8000, Math.max(0, Math.round((current.water || 0) + delta))),
    }))
  }

  function patchWater(patch) {
    patchDiet((current) => ({ ...current, waterPlan: { ...current.waterPlan, ...patch } }))
  }

  function fitMealTimes() {
    if (!day) return
    patchDiet((current) => ({ ...current, plan: suggestMealTimes(current.plan, day.slots) }))
  }

  function updatePlanMeal(mealId, patch) {
    patchDiet((current) => ({
      ...current,
      plan: current.plan.map((meal) => (meal.id === mealId ? { ...meal, ...patch } : meal)),
    }))
  }

  function addPlanFood() {
    const grams = Math.max(1, Number(planQuick.grams) || 100)
    if (!planQuick.food) return
    patchDiet((current) => ({
      ...current,
      plan: current.plan.map((meal) =>
        meal.id === planQuick.meal
          ? { ...meal, items: [...meal.items, { foodId: planQuick.food, grams }] }
          : meal
      ),
    }))
  }

  function setPlanGrams(mealId, index, grams) {
    patchDiet((current) => ({
      ...current,
      plan: current.plan.map((meal) =>
        meal.id === mealId
          ? {
              ...meal,
              items: meal.items.map((entry, i) =>
                i === index ? { ...entry, grams: Math.max(1, Number(grams) || 1) } : entry
              ),
            }
          : meal
      ),
    }))
  }

  function removePlanItem(mealId, index) {
    patchDiet((current) => ({
      ...current,
      plan: current.plan.map((meal) =>
        meal.id === mealId ? { ...meal, items: meal.items.filter((_, i) => i !== index) } : meal
      ),
    }))
  }

  function replacePlanItem(mealId, index, foodId) {
    patchDiet((current) => ({
      ...current,
      plan: current.plan.map((meal) =>
        meal.id === mealId
          ? {
              ...meal,
              items: meal.items.map((entry, i) => (i === index ? { ...entry, foodId } : entry)),
            }
          : meal
      ),
    }))
    setReplacing(null)
  }

  /** Adds one food, at a serving weight, to a chosen meal in the plan. */
  function addFoodToPlan(foodId, grams, mealId) {
    const size = Math.max(1, Math.round(Number(grams) || 100))
    patchDiet((current) => ({
      ...current,
      plan: current.plan.map((meal) =>
        meal.id === mealId && meal.enabled
          ? { ...meal, items: [...meal.items, { foodId, grams: size }] }
          : meal
      ),
    }))
  }

  /** One grocery row per food: extras merge into the aggregated quantity. */
  function addFoodToGrocery(foodId, grams) {
    const size = Math.max(1, Math.round(Number(grams) || 100))
    patchDiet((current) => {
      const grocery = current.grocery
      const manual = { ...(grocery.manual || {}) }
      manual[foodId] = Math.round((Number(manual[foodId]) || 0) + size)
      const purchased = { ...(grocery.purchased || {}) }
      delete purchased[foodId]
      return {
        ...current,
        grocery: {
          ...grocery,
          manual,
          hidden: (grocery.hidden || []).filter((key) => key !== foodId),
          purchased,
        },
      }
    })
  }

  /**
   * Saves one food's picture (or removes it) in the browser's photo storage.
   * Resolves { ok: true } only after the browser has committed the write, so
   * the editor never reports a save that did not happen.
   */
  async function saveFoodPhoto(foodId, patch) {
    try {
      if (patch.photo) await savePhoto(foodId, patch.photo)
      else await removePhoto(foodId)
    } catch (error) {
      const full = error?.name === 'QuotaExceededError' || /quota/i.test(error?.message || '')
      return {
        ok: false,
        error: full
          ? 'This device’s photo storage is full — nothing was saved. Remove another photo or free some space, then try again.'
          : `The picture could not be saved on this device — nothing was changed. (${error?.message || 'unknown error'})`,
      }
    }
    // Clear any older copy that still lived inside the plan.
    const planner = store.data
    const food = planner.settings.diet.foods.find((entry) => entry.id === foodId)
    if (food && (food.photo || food.photoHidden)) {
      store.writeNow({
        ...planner,
        settings: {
          ...planner.settings,
          diet: {
            ...planner.settings.diet,
            foods: planner.settings.diet.foods.map((entry) =>
              entry.id === foodId ? { ...entry, photo: '', photoHidden: false } : entry
            ),
          },
        },
      })
    }
    return { ok: true }
  }

  function saveFavourite(meal) {
    if (!meal.items.length) return
    const name = window.prompt('Name this favourite meal', mealLabel(meal.id))
    if (!name || !name.trim()) return
    patchDiet((current) => ({
      ...current,
      favourites: [
        ...current.favourites.slice(-19),
        { id: uid('fav'), name: name.trim().slice(0, 60), items: meal.items.map((entry) => ({ ...entry })) },
      ],
    }))
  }

  function applyFavourite(favouriteId, mealId) {
    patchDiet((current) => {
      const favourite = current.favourites.find((entry) => entry.id === favouriteId)
      if (!favourite) return current
      return {
        ...current,
        plan: current.plan.map((meal) =>
          meal.id === mealId
            ? { ...meal, enabled: true, items: favourite.items.map((entry) => ({ ...entry })) }
            : meal
        ),
      }
    })
  }

  function removeFavourite(favouriteId) {
    patchDiet((current) => ({
      ...current,
      favourites: current.favourites.filter((entry) => entry.id !== favouriteId),
    }))
  }

  function addWeight() {
    const kg = Number(weightDraft.kg)
    if (!(kg > 20 && kg < 300)) return
    patchDiet((current) => ({
      ...current,
      weights: [
        ...current.weights,
        {
          id: uid('wt'),
          date: weightDraft.date,
          kg: Math.round(kg * 10) / 10,
          waist: Number(weightDraft.waist) || null,
          arm: Number(weightDraft.arm) || null,
          chest: Number(weightDraft.chest) || null,
          note: weightDraft.note.trim(),
        },
      ],
    }))
    setWeightDraft({ date: todayKey, kg: '', waist: '', arm: '', chest: '', note: '' })
  }

  function saveFood() {
    const name = foodDraft.name.trim()
    if (!name) return
    const entry = {
      id: editingFood || uid('food'),
      name,
      group: foodDraft.group,
      unit: foodDraft.unit,
      servingLabel: foodDraft.servingLabel.trim() || '100 g',
      servingGrams: Math.max(1, Number(foodDraft.servingGrams) || 100),
      kcal: Number(foodDraft.kcal) || 0,
      protein: Number(foodDraft.protein) || 0,
      carbs: Number(foodDraft.carbs) || 0,
      fat: Number(foodDraft.fat) || 0,
      base: false,
      photo: typeof foodDraft.photo === 'string' ? foodDraft.photo : '',
      photoHidden: Boolean(foodDraft.photoHidden),
    }
    patchDiet((current) => ({
      ...current,
      foods: editingFood
        ? current.foods.map((food) => (food.id === editingFood ? entry : food))
        : [...current.foods, entry],
    }))
    setFoodDraft(emptyFood)
    setEditingFood(null)
  }

  function removeFood(id) {
    if (!window.confirm('Remove this food from your database and from any meals that use it?')) return
    patchDiet((current) => {
      const strip = (items) => items.filter((entry) => entry.foodId !== id)
      const logs = {}
      Object.entries(current.logs).forEach(([key, value]) => {
        const meals = {}
        Object.entries(value.meals || {}).forEach(([mealId, meal]) => {
          meals[mealId] = { ...meal, items: strip(meal.items) }
        })
        logs[key] = { ...value, meals }
      })
      return {
        ...current,
        foods: current.foods.filter((food) => food.id !== id),
        plan: current.plan.map((meal) => ({ ...meal, items: strip(meal.items) })),
        logs,
      }
    })
  }

  function startEditFood(food) {
    setEditingFood(food.id)
    setFoodDraft({ ...food, servingLabel: food.servingLabel })
  }

  function setProfile(patch) {
    patchDiet((current) => ({ ...current, profile: { ...current.profile, ...patch } }))
  }

  function setTargets(patch) {
    patchDiet((current) => ({ ...current, targets: { ...current.targets, ...patch } }))
  }

  const estimate = estimateTargets(diet.profile)
  const planNutrition = itemsNutrition(diet, diet.plan.flatMap((meal) => (meal.enabled ? meal.items : [])))
  const weightSeries = trend?.series || []

  const chart = (() => {
    if (weightSeries.length < 2) return null
    const values = weightSeries.slice(-24)
    const min = Math.min(...values.map((entry) => entry.kg)) - 0.6
    const max = Math.max(...values.map((entry) => entry.kg)) + 0.6
    const span = Math.max(0.8, max - min)
    const points = values
      .map((entry, index) => {
        const x = (index / (values.length - 1)) * 100
        const y = 100 - ((entry.kg - min) / span) * 100
        return `${x.toFixed(1)},${y.toFixed(1)}`
      })
      .join(' ')
    return { points, min: Math.round(min * 10) / 10, max: Math.round(max * 10) / 10 }
  })()

  return (
    <section className="diet-view">
      <div className="diet-tabs" role="tablist" aria-label="Diet and eating views">
        {[
          ['today', 'Today'],
          ['plan', 'Meal plan'],
          ['library', 'Food library'],
          ['grocery', 'Grocery list'],
          ['coffee', 'Coffee'],
          ['foods', 'Foods'],
          ['progress', 'Progress'],
          ['targets', 'Targets'],
          ['guidance', 'Guidance'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`diet-tab${tab === id ? ' is-on' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'today' && (
        <>
          <div className="diet-head-row">
            <label className="field field-inline">
              <span>Logging for</span>
              <input type="date" value={dateKey} onChange={(event) => setDateKey(event.target.value)} />
            </label>
            <p className="diet-next">
              {upcoming ? (
                <>
                  Next: <b>{mealLabel(upcoming.id)}</b> · {upcoming.time} · about{' '}
                  {round(itemsNutrition(diet, upcoming.items).protein)} g protein
                </>
              ) : (
                'Add a meal in the meal plan to see what comes next.'
              )}
            </p>
          </div>

          <div className="diet-today">
            <div className="panel diet-totals">
              <p className="eyebrow">Today so far</p>
              <Bar label="Calories" value={totals.kcal} target={targets.calories} unit="kcal" />
              <Bar label="Protein" value={totals.protein} target={targets.protein} unit="g" />
              <div className="diet-mini">
                <span>
                  Carbs <b>{round(totals.carbs)} g</b>
                </span>
                <span>
                  Fat <b>{round(totals.fat)} g</b>
                </span>
              </div>

              <div className="diet-water">
                <div className="diet-bar-head">
                  <span>Water</span>
                  <b>{round(log.water)} ml</b>
                </div>
                <div className="diet-bar diet-bar-water" aria-hidden="true">
                  <i style={{ width: `${pct(log.water, waterTarget)}%` }} />
                </div>
                <div className="diet-water-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => addWater(250)}>
                    +250 ml
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => addWater(500)}>
                    +500 ml
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setWater(0)}>
                    Reset
                  </button>
                </div>
                <small className="form-note">
                  {waterTarget
                    ? `About ${round(waterTarget)} ml suggested on your current numbers — estimate.`
                    : 'Set your weight in Targets to estimate water needs, or track it freely.'}
                </small>
                {waterOn && nextWater && (
                  <small className="diet-water-next">
                    Next reminder {nextWater.clock} · {nextWater.amountMl} ml
                  </small>
                )}
              </div>

              {targets.calories === null && (
                <p className="diet-warn">
                  No targets yet. Fill in your details in <b>Targets</b> for an estimate, or set numbers by
                  hand. Nothing is guessed for you.
                </p>
              )}
            </div>

            <div className="diet-meals">
              {todayPlan.filter((meal) => meal.hiddenReason !== 'no-workout' || log.meals[meal.id]).map((meal) => {
                const logged = log.meals[meal.id]
                const shown = logged ? logged.items : meal.items
                const nutrition = itemsNutrition(diet, shown)
                return (
                  <article key={meal.id} className={`panel diet-meal${logged ? ' is-logged' : ''}`}>
                    <header className="diet-meal-head">
                      <span className="diet-meal-icon" aria-hidden="true">
                        {mealIcon(meal.id)}
                      </span>
                      <div>
                        <strong>{mealLabel(meal.id)}</strong>
                        <small>
                          {meal.time} · {round(nutrition.kcal)} kcal · {round(nutrition.protein)} g protein
                        </small>
                      </div>
                      {logged && (
                        <label className="toggle diet-done">
                          <input type="checkbox" checked={logged.done} onChange={() => toggleDone(meal.id)} />
                          Done
                        </label>
                      )}
                    </header>

                    {meal.enabled ? (
                      <>
                        <ul className="diet-items">
                          {shown.map((entry, index) => (
                            <li key={`${entry.foodId}-${index}`} className="diet-item">
                              <FoodImage food={foodById(diet, entry.foodId)} size="sm" />
                              <span>{foodById(diet, entry.foodId)?.name || 'Food'}</span>
                              {logged ? (
                                <input
                                  type="number"
                                  min="1"
                                  value={entry.grams}
                                  aria-label={`Grams of ${foodById(diet, entry.foodId)?.name || 'food'}`}
                                  onChange={(event) => setLoggedGrams(meal.id, index, event.target.value)}
                                />
                              ) : (
                                <em>{entry.grams} g</em>
                              )}
                              {logged && (
                                <button
                                  type="button"
                                  className="diet-x"
                                  aria-label="Remove food"
                                  onClick={() => removeLoggedItem(meal.id, index)}
                                >
                                  ✕
                                </button>
                              )}
                            </li>
                          ))}
                          {!shown.length && <li className="diet-empty">Nothing planned for this meal yet.</li>}
                        </ul>
                        <div className="diet-meal-actions">
                          {!logged && (
                            <button type="button" className="btn btn-primary" onClick={() => logPlanned(meal)}>
                              Log this meal
                            </button>
                          )}
                          {logged && (
                            <button type="button" className="btn btn-ghost" onClick={() => clearMeal(meal.id)}>
                              Clear log
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <p className="diet-empty">This meal is turned off in the meal plan.</p>
                    )}
                  </article>
                )
              })}
            </div>
          </div>

          <form
            className="panel diet-quick"
            onSubmit={(event) => {
              event.preventDefault()
              addFood()
            }}
          >
            <p className="eyebrow">Add food to the log</p>
            <div className="field-row">
              <label className="field">
                <span>Meal</span>
                <select value={quick.meal} onChange={(event) => setQuick({ ...quick, meal: event.target.value })}>
                  {MEAL_SLOTS.map((meal) => (
                    <option key={meal.id} value={meal.id}>
                      {meal.label}
                    </option>
                  ))}
                </select>
              </label>
              <FoodSelect diet={diet} value={quick.food} onChange={(food) => setQuick({ ...quick, food })} />
              <label className="field">
                <span>Grams / ml</span>
                <input
                  type="number"
                  min="1"
                  value={quick.grams}
                  onChange={(event) => setQuick({ ...quick, grams: event.target.value })}
                />
              </label>
              <button type="submit" className="btn btn-primary diet-add-btn">
                Add
              </button>
            </div>
            <p className="form-note">
              Nutrition is per 100 g/ml from ordinary food tables — an estimate, not a lab measurement.
            </p>
          </form>
        </>
      )}

      {tab === 'plan' && (
        <>
          <p className="form-note">
            The plan repeats daily. Edit amounts, swap foods, or turn a meal off. Times are checked against{' '}
            {day ? day.title : 'the selected date'}’s timetable. Pre-workout and post-workout meals sit around
            your training.
          </p>
          <div className="diet-plan-total panel">
            <p className="eyebrow">Planned day</p>
            <p>
              <b>{round(planNutrition.kcal)} kcal</b> · <b>{round(planNutrition.protein)} g protein</b> ·{' '}
              {round(planNutrition.carbs)} g carbs · {round(planNutrition.fat)} g fat
            </p>
            <p className="form-note">Estimates from the foods and amounts in your plan.</p>
          </div>

          <div className="panel diet-favs">
            <div className="diet-favs__head">
              <div>
                <p className="eyebrow">Favourite meals</p>
                <p className="form-note">Save a combination you like, then reuse it on any meal.</p>
              </div>
              <label className="field">
                <span>Apply to</span>
                <select value={favMeal} onChange={(event) => setFavMeal(event.target.value)}>
                  {MEAL_SLOTS.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.icon} {slot.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {diet.favourites.length === 0 ? (
              <p className="diet-empty">No favourites yet — use “Save as favourite” under a meal.</p>
            ) : (
              <ul className="diet-fav-list">
                {diet.favourites.map((favourite) => (
                  <li key={favourite.id}>
                    <span>
                      <b>{favourite.name}</b>{' '}
                      <small>
                        {favourite.items
                          .map((entry) => foodById(diet, entry.foodId)?.name || 'Food')
                          .join(' · ')}
                      </small>
                    </span>
                    <div className="diet-fav-actions">
                      <button type="button" className="btn btn-ghost" onClick={() => applyFavourite(favourite.id, favMeal)}>
                        Use here
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon btn-icon-danger"
                        aria-label={`Delete favourite ${favourite.name}`}
                        onClick={() => removeFavourite(favourite.id)}
                      >
                        ✕
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="panel diet-reminders">
            <div className="diet-reminders-head">
              <div>
                <p className="eyebrow">Timing &amp; water</p>
                <p className="form-note">
                  Fit meals into the gaps of {day ? day.title : 'your timetable'} and keep water nudges out of
                  study blocks.
                </p>
              </div>
              <button type="button" className="btn btn-ghost" onClick={fitMealTimes} disabled={!day}>
                Fit times to my timetable
              </button>
            </div>

            <div className="field-row diet-reminder-fields">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={waterOn}
                  onChange={(event) => patchWater({ enabled: event.target.checked })}
                />
                Water reminders
              </label>
              <label className="field">
                <span>Every (minutes)</span>
                <input
                  type="number"
                  min="30"
                  max="240"
                  step="15"
                  value={waterPlan.everyMins ?? 90}
                  onChange={(event) => patchWater({ everyMins: Number(event.target.value) || 90 })}
                />
              </label>
              <label className="field">
                <span>From</span>
                <input
                  type="time"
                  value={waterPlan.startTime || '08:00'}
                  onChange={(event) => patchWater({ startTime: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Until</span>
                <input
                  type="time"
                  value={waterPlan.endTime || '21:30'}
                  onChange={(event) => patchWater({ endTime: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Each reminder (ml)</span>
                <input
                  type="number"
                  min="100"
                  max="1000"
                  step="50"
                  value={waterPlan.amountMl ?? 250}
                  onChange={(event) => patchWater({ amountMl: Number(event.target.value) || 250 })}
                />
              </label>
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={waterPlan.skipStudyBlocks !== false}
                  onChange={(event) => patchWater({ skipStudyBlocks: event.target.checked })}
                />
                Skip study &amp; sleep
              </label>
            </div>

            {waterOn ? (
              waterTimes.length ? (
                <div className="diet-times">
                  {waterTimes.map((entry) => (
                    <span key={entry.minutes} className="diet-time-chip">
                      💧 {entry.clock}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="diet-empty">No free reminder times in that window on this day.</p>
              )
            ) : (
              <p className="diet-empty">Water reminders are off.</p>
            )}
            <p className="form-note">
              Reminders appear here, on Today and on your dashboard — this app does not send phone
              notifications, so nothing interrupts a study session.
            </p>
          </div>

          <div className="diet-plan">
            {diet.plan.map((meal) => {
              const nutrition = itemsNutrition(diet, meal.items)
              const clash = clashes.find((entry) => entry.meal.id === meal.id)
              return (
                <article key={meal.id} className="panel diet-meal">
                  <header className="diet-meal-head">
                    <span className="diet-meal-icon" aria-hidden="true">
                      {mealIcon(meal.id)}
                    </span>
                    <div>
                      <strong>{mealLabel(meal.id)}</strong>
                      <small>
                        {round(nutrition.kcal)} kcal · {round(nutrition.protein)} g protein
                      </small>
                    </div>
                    <label className="toggle diet-done">
                      <input
                        type="checkbox"
                        checked={meal.enabled}
                        onChange={(event) => updatePlanMeal(meal.id, { enabled: event.target.checked })}
                      />
                      Enabled
                    </label>
                  </header>

                  <div className="field-row diet-meal-fields">
                    <label className="field">
                      <span>Time</span>
                      <input
                        type="time"
                        value={meal.time}
                        onChange={(event) => updatePlanMeal(meal.id, { time: event.target.value })}
                      />
                    </label>
                    <label className="field">
                      <span>Note</span>
                      <input
                        value={meal.note}
                        placeholder="Optional, e.g. before the gym"
                        onChange={(event) => updatePlanMeal(meal.id, { note: event.target.value })}
                      />
                    </label>
                  </div>

                  <ul className="diet-items">
                    {meal.items.map((entry, index) => {
                      const food = foodById(diet, entry.foodId)
                      const isReplacing = replacing?.mealId === meal.id && replacing.index === index
                      return (
                        <li key={`${entry.foodId}-${index}`} className="diet-item">
                          <FoodImage food={food} size="sm" />
                          <span>{food?.name || 'Food'}</span>
                          <input
                            type="number"
                            min="1"
                            value={entry.grams}
                            aria-label={`Grams of ${food?.name || 'food'}`}
                            onChange={(event) => setPlanGrams(meal.id, index, event.target.value)}
                          />
                          <button
                            type="button"
                            className="diet-x"
                            aria-label={`Replace ${food?.name || 'food'}`}
                            onClick={() =>
                              isReplacing
                                ? setReplacing(null)
                                : setReplacing({ mealId: meal.id, index, foodId: entry.foodId })
                            }
                          >
                            ⇄
                          </button>
                          <button
                            type="button"
                            className="diet-x"
                            aria-label="Remove from plan"
                            onClick={() => removePlanItem(meal.id, index)}
                          >
                            ✕
                          </button>
                        </li>
                      )
                    })}
                    {!meal.items.length && <li className="diet-empty">No foods in this meal.</li>}
                  </ul>
                  {replacing?.mealId === meal.id && (
                    <div className="diet-replace">
                      <FoodSelect
                        diet={diet}
                        value={replacing.foodId}
                        label="Replace with"
                        onChange={(food) => setReplacing({ ...replacing, foodId: food })}
                      />
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => replacePlanItem(meal.id, replacing.index, replacing.foodId)}
                      >
                        Replace
                      </button>
                      <button type="button" className="btn" onClick={() => setReplacing(null)}>
                        Cancel
                      </button>
                    </div>
                  )}
                  <div className="diet-meal-actions">
                    <button type="button" className="btn btn-ghost" onClick={() => saveFavourite(meal)} disabled={!meal.items.length}>
                      ☆ Save as favourite
                    </button>
                  </div>
                  {clash && (
                    <p className="diet-warn">
                      {meal.time} falls inside <b>{clash.slot.label}</b>. Move it to a break so study time stays
                      uninterrupted.
                    </p>
                  )}
                </article>
              )
            })}
          </div>

          <form
            className="panel diet-quick"
            onSubmit={(event) => {
              event.preventDefault()
              addPlanFood()
            }}
          >
            <p className="eyebrow">Add to the plan</p>
            <div className="field-row">
              <label className="field">
                <span>Meal</span>
                <select
                  value={planQuick.meal}
                  onChange={(event) => setPlanQuick({ ...planQuick, meal: event.target.value })}
                >
                  {MEAL_SLOTS.map((meal) => (
                    <option key={meal.id} value={meal.id}>
                      {meal.label}
                    </option>
                  ))}
                </select>
              </label>
              <FoodSelect
                diet={diet}
                value={planQuick.food}
                onChange={(food) => setPlanQuick({ ...planQuick, food })}
              />
              <label className="field">
                <span>Grams / ml</span>
                <input
                  type="number"
                  min="1"
                  value={planQuick.grams}
                  onChange={(event) => setPlanQuick({ ...planQuick, grams: event.target.value })}
                />
              </label>
              <button type="submit" className="btn btn-primary diet-add-btn">
                Add
              </button>
            </div>
          </form>
        </>
      )}

      {tab === 'library' && (
        <FoodLibrary
          diet={diet}
          onAddToMeal={addFoodToPlan}
          onAddToGrocery={addFoodToGrocery}
          onSavePhoto={saveFoodPhoto}
        />
      )}

      {tab === 'grocery' && <GroceryPlanner diet={diet} patchDiet={patchDiet} dateKey={dateKey} />}

      {tab === 'coffee' && (
        <CoffeePlanner diet={diet} patchDiet={patchDiet} dateKey={dateKey} day={day} slots={day?.slots || []} />
      )}

      {tab === 'foods' && (
        <>
          <form
            className="panel diet-food-form"
            onSubmit={(event) => {
              event.preventDefault()
              saveFood()
            }}
          >
            <p className="eyebrow">{editingFood ? 'Edit food' : 'Add your own food'}</p>
            <div className="field-row">
              <label className="field">
                <span>Name</span>
                <input
                  value={foodDraft.name}
                  placeholder="e.g. Homemade chana chaat"
                  onChange={(event) => setFoodDraft({ ...foodDraft, name: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Group</span>
                <select
                  value={foodDraft.group}
                  onChange={(event) => setFoodDraft({ ...foodDraft, group: event.target.value })}
                >
                  {FOOD_GROUPS.map((group) => (
                    <option key={group.id} value={group.id}>
                      {group.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Unit</span>
                <select
                  value={foodDraft.unit}
                  onChange={(event) => setFoodDraft({ ...foodDraft, unit: event.target.value })}
                >
                  <option value="g">grams</option>
                  <option value="ml">ml</option>
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>Serving label</span>
                <input
                  value={foodDraft.servingLabel}
                  placeholder="1 bowl (150 g)"
                  onChange={(event) => setFoodDraft({ ...foodDraft, servingLabel: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Serving size</span>
                <input
                  type="number"
                  min="1"
                  value={foodDraft.servingGrams}
                  onChange={(event) => setFoodDraft({ ...foodDraft, servingGrams: event.target.value })}
                />
              </label>
              <label className="field">
                <span>kcal / 100</span>
                <input
                  type="number"
                  min="0"
                  value={foodDraft.kcal}
                  onChange={(event) => setFoodDraft({ ...foodDraft, kcal: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Protein / 100</span>
                <input
                  type="number"
                  min="0"
                  value={foodDraft.protein}
                  onChange={(event) => setFoodDraft({ ...foodDraft, protein: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Carbs / 100</span>
                <input
                  type="number"
                  min="0"
                  value={foodDraft.carbs}
                  onChange={(event) => setFoodDraft({ ...foodDraft, carbs: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Fat / 100</span>
                <input
                  type="number"
                  min="0"
                  value={foodDraft.fat}
                  onChange={(event) => setFoodDraft({ ...foodDraft, fat: event.target.value })}
                />
              </label>
            </div>
            <div className="diet-form-actions">
              <button type="submit" className="btn btn-primary">
                {editingFood ? 'Save food' : 'Add food'}
              </button>
              {editingFood && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setEditingFood(null)
                    setFoodDraft(emptyFood)
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
            <p className="form-note">
              Values are per 100 g (or 100 ml). Use the label on the packet when you have one.
            </p>
          </form>

          <div className="diet-foods">
            {foodsBySection(diet).map((group) => {
              const { foods } = group
              return (
                <section key={group.id} className="panel diet-food-group">
                  <p className="eyebrow">
                    {group.icon} {group.label}
                  </p>
                  <ul>
                    {foods.map((entry) => (
                      <li key={entry.id}>
                        <div>
                          <strong>{entry.name}</strong>
                          <small>
                            {entry.kcal} kcal · {entry.protein} g protein / 100 {entry.unit} ·{' '}
                            {entry.servingLabel}
                          </small>
                        </div>
                        <div className="diet-food-actions">
                          <button type="button" className="btn btn-ghost" onClick={() => startEditFood(entry)}>
                            Edit
                          </button>
                          <button type="button" className="btn btn-danger" onClick={() => removeFood(entry.id)}>
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
          </div>
        </>
      )}

      {tab === 'progress' && (
        <>
          <form
            className="panel diet-weight-form"
            onSubmit={(event) => {
              event.preventDefault()
              addWeight()
            }}
          >
            <p className="eyebrow">Record a weigh-in</p>
            <div className="field-row">
              <label className="field">
                <span>Date</span>
                <input
                  type="date"
                  value={weightDraft.date}
                  onChange={(event) => setWeightDraft({ ...weightDraft, date: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Weight (kg)</span>
                <input
                  type="number"
                  step="0.1"
                  min="20"
                  value={weightDraft.kg}
                  onChange={(event) => setWeightDraft({ ...weightDraft, kg: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Waist (cm, optional)</span>
                <input
                  type="number"
                  step="0.1"
                  value={weightDraft.waist}
                  onChange={(event) => setWeightDraft({ ...weightDraft, waist: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Arm (cm, optional)</span>
                <input
                  type="number"
                  step="0.1"
                  value={weightDraft.arm}
                  onChange={(event) => setWeightDraft({ ...weightDraft, arm: event.target.value })}
                />
              </label>
              <label className="field">
                <span>Chest (cm, optional)</span>
                <input
                  type="number"
                  step="0.1"
                  value={weightDraft.chest}
                  onChange={(event) => setWeightDraft({ ...weightDraft, chest: event.target.value })}
                />
              </label>
            </div>
            <div className="field-row">
              <label className="field field-wide">
                <span>Note</span>
                <input
                  value={weightDraft.note}
                  placeholder="Optional, e.g. after a good week of training"
                  onChange={(event) => setWeightDraft({ ...weightDraft, note: event.target.value })}
                />
              </label>
              <button type="submit" className="btn btn-primary diet-add-btn">
                Save weigh-in
              </button>
            </div>
          </form>

          <div className="diet-progress">
            <div className="panel diet-chart-card">
              <p className="eyebrow">Weight trend</p>
              {chart ? (
                <>
                  <svg className="diet-chart" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Weight over time">
                    <polyline points={chart.points} fill="none" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                  <div className="diet-chart-axis">
                    <span>{chart.max} kg</span>
                    <span>{chart.min} kg</span>
                  </div>
                </>
              ) : (
                <p className="diet-empty">Add at least two weigh-ins to see a trend.</p>
              )}
              {trend && (
                <div className="diet-trend">
                  <span>
                    Latest <b>{trend.latest.kg} kg</b>
                  </span>
                  {trend.change !== null && (
                    <span className={trend.change > 0 ? 'is-up' : 'is-down'}>
                      {trend.change > 0 ? '+' : ''}
                      {trend.change} kg since last
                    </span>
                  )}
                  <span>Total {trend.total > 0 ? '+' : ''}{trend.total} kg</span>
                </div>
              )}
            </div>

            <div className="panel diet-consistency">
              <p className="eyebrow">Consistency</p>
              <p>
                Protein target met on <b>{proteinWeek?.hit || 0}</b> of the last 7 days
                {proteinWeek ? ` (${loggedDaysLabel(proteinWeek)} logged)` : ''}.
              </p>
              <label className="field">
                <span>Workouts this week</span>
                <input
                  type="number"
                  min="0"
                  max="14"
                  value={workoutsLogged}
                  onChange={(event) =>
                    patchDiet((current) => ({
                      ...current,
                      weeks: {
                        ...current.weeks,
                        [weekKey]: { workouts: Math.max(0, Number(event.target.value) || 0) },
                      },
                    }))
                  }
                />
              </label>
              <p className="form-note">
                Aim for steady, gradual change. If progress stalls, add a small snack or a little more
                rice/roti rather than a big jump, and check with a professional if you are unsure.
              </p>
            </div>
          </div>

          {diet.weights.length > 0 && (
            <div className="panel diet-weighins">
              <p className="eyebrow">Saved weigh-ins</p>
              <ul>
                {[...diet.weights].reverse().map((entry) => (
                  <li key={entry.id}>
                    <span>
                      <b>{entry.date}</b> · {entry.kg} kg
                      {entry.waist ? ` · waist ${entry.waist} cm` : ''}
                      {entry.arm ? ` · arm ${entry.arm} cm` : ''}
                      {entry.chest ? ` · chest ${entry.chest} cm` : ''}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </span>
                    <button
                      type="button"
                      className="diet-x"
                      aria-label="Remove weigh-in"
                      onClick={() =>
                        patchDiet((current) => ({
                          ...current,
                          weights: current.weights.filter((item) => item.id !== entry.id),
                        }))
                      }
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {tab === 'targets' && (
        <>
          <div className="panel diet-profile">
            <p className="eyebrow">Your details</p>
            <p className="form-note">
              Used only for an estimate. Leave anything blank and nothing is assumed — you can also set
              calories and protein by hand.
            </p>
            <div className="field-row">
              <label className="field">
                <span>Age</span>
                <input type="number" min="13" max="99" value={diet.profile.age} onChange={(event) => setProfile({ age: event.target.value })} />
              </label>
              <label className="field">
                <span>Sex</span>
                <select value={diet.profile.sex} onChange={(event) => setProfile({ sex: event.target.value })}>
                  <option value="">Prefer not to say</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                </select>
              </label>
              <label className="field">
                <span>Height (cm)</span>
                <input type="number" min="120" max="230" value={diet.profile.heightCm} onChange={(event) => setProfile({ heightCm: event.target.value })} />
              </label>
              <label className="field">
                <span>Current weight (kg)</span>
                <input type="number" step="0.1" min="30" max="250" value={diet.profile.weightKg} onChange={(event) => setProfile({ weightKg: event.target.value })} />
              </label>
              <label className="field">
                <span>Goal weight (kg, optional)</span>
                <input type="number" step="0.1" min="30" max="250" value={diet.profile.goalWeight} onChange={(event) => setProfile({ goalWeight: event.target.value })} />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>Activity level</span>
                <select value={diet.profile.activity} onChange={(event) => setProfile({ activity: event.target.value })}>
                  <option value="sedentary">Mostly sitting, little exercise</option>
                  <option value="light">Light activity 1–3 days a week</option>
                  <option value="moderate">Moderate activity 3–5 days a week</option>
                  <option value="high">Very active 6–7 days a week</option>
                </select>
              </label>
              <label className="field">
                <span>Workouts per week</span>
                <input type="number" min="0" max="14" value={diet.profile.workouts} onChange={(event) => setProfile({ workouts: event.target.value })} />
              </label>
              <label className="field">
                <span>Goal</span>
                <select value={diet.profile.goal} onChange={(event) => setProfile({ goal: event.target.value })}>
                  <option value="lean-bulk">Lean bulk — small surplus</option>
                  <option value="maintain">Maintain weight</option>
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field field-wide">
                <span>Food preferences</span>
                <input
                  value={diet.profile.preferences}
                  placeholder="e.g. chicken, daal, eggs, oats"
                  onChange={(event) => setProfile({ preferences: event.target.value })}
                />
              </label>
              <label className="field field-wide">
                <span>Dietary restrictions</span>
                <input
                  value={diet.profile.restrictions}
                  placeholder="e.g. no beef, lactose free"
                  onChange={(event) => setProfile({ restrictions: event.target.value })}
                />
              </label>
            </div>
            <label className="field">
              <span>Medical conditions, medication or other guidance</span>
              <textarea
                rows={2}
                value={diet.profile.medical}
                placeholder="Optional. This app will not give medical nutrition advice."
                onChange={(event) => setProfile({ medical: event.target.value })}
              />
            </label>
          </div>

          <div className="panel diet-targets">
            <p className="eyebrow">Daily targets</p>
            {estimate ? (
              <p className="diet-estimate">
                Estimate: resting energy <b>{estimate.bmr} kcal</b>, maintenance about{' '}
                <b>{estimate.maintenance} kcal</b>, plus a small surplus of about{' '}
                <b>{estimate.surplus} kcal</b> → <b>{estimate.calories} kcal</b> and{' '}
                <b>{estimate.protein} g protein</b> (1.6 g/kg), water about{' '}
                <b>{estimate.waterMl} ml</b>.
              </p>
            ) : (
              <p className="diet-warn">
                Add age, sex, height and current weight for an estimate — or enter your own targets below.
              </p>
            )}

            <div className="field-row">
              <label className="field">
                <span>Use</span>
                <select value={diet.targets.mode} onChange={(event) => setTargets({ mode: event.target.value })}>
                  <option value="estimate">Estimate from my details</option>
                  <option value="manual">My own numbers</option>
                </select>
              </label>
              <label className="field">
                <span>Calories</span>
                <input type="number" min="0" value={diet.targets.calories} placeholder={estimate ? String(estimate.calories) : '—'} onChange={(event) => setTargets({ calories: event.target.value })} />
              </label>
              <label className="field">
                <span>Protein (g)</span>
                <input type="number" min="0" value={diet.targets.protein} placeholder={estimate ? String(estimate.protein) : '—'} onChange={(event) => setTargets({ protein: event.target.value })} />
              </label>
              <label className="field">
                <span>Water (ml)</span>
                <input type="number" min="0" value={diet.targets.waterMl} placeholder={estimate ? String(estimate.waterMl) : '—'} onChange={(event) => setTargets({ waterMl: event.target.value })} />
              </label>
            </div>
            <p className="form-note">
              Targets are estimates using the Mifflin-St Jeor formula, an activity factor and a modest
              surplus for gradual muscle gain. Individual needs vary — this is general guidance, not medical
              or dietetic advice.
            </p>
            {diet.profile.medical.trim() && (
              <p className="diet-warn">
                You noted a medical condition, medication or restriction. This app cannot give personalised
                medical nutrition advice — please follow your clinician’s guidance and ask a qualified
                healthcare professional before changing your diet.
              </p>
            )}
          </div>
        </>
      )}

      {tab === 'guidance' && (
        <div className="panel diet-guidance">
          <p className="eyebrow">Everyday habits</p>
          <ul>
            <li>Eat protein-containing foods across the day, not just at dinner.</li>
            <li>Include fruit and vegetables regularly — they are cheap and seasonal here.</li>
            <li>Prefer balanced homemade meals over restaurant and packaged food.</li>
            <li>Drink water steadily; keep a bottle at your desk.</li>
            <li>Do not rely on junk food or sugary drinks for extra calories.</li>
            <li>Add healthy calories with milk, yogurt, daal, rice, roti, nuts and dates.</li>
            <li>Avoid unnecessary supplements; food first, unless a professional advises otherwise.</li>
            <li>Sleep and recovery matter as much as training for steady progress.</li>
          </ul>
          <p className="form-note">
            No app can promise muscle gain or any medical result. Progress is gradual, and your weight,
            training and appetite all vary week to week.
          </p>
          <p className="diet-disclaimer">
            General wellness information only, not medical advice. If you have a health condition, take
            medication, are pregnant, or need personalised nutrition, consult a qualified doctor or
            registered dietitian.
          </p>
        </div>
      )}
    </section>
  )
}

function loggedDaysLabel(week) {
  return `${week.logged} ${week.logged === 1 ? 'day' : 'days'}`
}
