import {
  MEAL_SLOTS,
  aggregateGrocery,
  coffeeDayTotals,
  dayNutrition,
  groceryPeriodDays,
  itemsNutrition,
  nextMeal,
  nextWaterReminder,
  planForDay,
  resolveTargets,
  round,
  weightSeries,
  weightTrend,
} from '../utils/diet.js'
import { appNow } from '../utils/clock.js'
import FoodImage from './FoodImage.jsx'

const pct = (value, target) =>
  !target ? 0 : Math.min(100, Math.max(0, Math.round((value / target) * 100)))

function Row({ label, value, target, unit }) {
  return (
    <div className="diet-summary-row">
      <span>{label}</span>
      <div className="diet-bar" aria-hidden="true">
        <i style={{ width: `${pct(value, target)}%` }} />
      </div>
      <b>
        {round(value)}
        {target ? `/${round(target)}` : ''} {unit}
      </b>
    </div>
  )
}

/** Compact Diet + Eating card for the day dashboard. */
function Spark({ values }) {
  if (values.length < 2) return null
  const recent = values.slice(-7).map((entry) => entry.kg)
  const min = Math.min(...recent)
  const max = Math.max(...recent)
  const span = Math.max(0.4, max - min)
  const points = recent
    .map((kg, index) => {
      const x = (index / (recent.length - 1)) * 100
      const y = 100 - ((kg - min) / span) * 100
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
  return (
    <svg className="diet-spark" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" />
    </svg>
  )
}

export default function DietSummary({ planner, dateKey, slots = [], onOpenDiet }) {
  const diet = planner.settings.diet
  const targets = resolveTargets(diet)
  const log = diet.logs?.[dateKey] || { meals: {}, water: 0 }
  const totals = dayNutrition(diet, log)
  const now = appNow()
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const todayPlan = planForDay(diet.plan, slots)
  const upcoming = nextMeal(todayPlan, nowMinutes)
  const waterNext = nextWaterReminder(diet.waterPlan, slots, nowMinutes)
  const trend = weightTrend(diet.weights)
  const recentWeighIns = weightSeries(diet.weights).slice(-7)
  const mealLabel = MEAL_SLOTS.find((meal) => meal.id === upcoming?.id)?.label
  const coffee = coffeeDayTotals(diet.coffee, dateKey)
  const groceryDays = groceryPeriodDays(diet.grocery)
  const groceryHidden = new Set(diet.grocery.hidden || [])
  const groceryRemaining =
    aggregateGrocery(diet, groceryDays).filter(
      (row) => !groceryHidden.has(row.key) && !diet.grocery.purchased?.[row.key]
    ).length +
    (diet.grocery.custom || []).filter((entry) => !diet.grocery.purchased?.[`custom:${entry.id}`]).length
  const nextItems = (upcoming?.items || []).slice(0, 4)

  return (
    <section className="panel diet-summary" aria-label="Diet and eating summary">
      <header className="diet-summary-head">
        <p className="eyebrow">🥗 Diet + Eating</p>
        {onOpenDiet && (
          <button type="button" className="btn btn-ghost diet-summary-open" onClick={onOpenDiet}>
            Open diet →
          </button>
        )}
      </header>

      <div className="diet-summary-grid">
        <Row label="Calories" value={totals.kcal} target={targets.calories} unit="kcal" />
        <Row label="Protein" value={totals.protein} target={targets.protein} unit="g" />
        <Row label="Water" value={log.water} target={targets.waterMl} unit="ml" />
      </div>

      {upcoming && nextItems.length > 0 && (
        <div className="diet-summary-next">
          <div className="diet-summary-thumbs">
            {nextItems.map((entry, index) => {
              const food = diet.foods.find((item) => item.id === entry.foodId)
              return food ? <FoodImage key={`${entry.foodId}-${index}`} food={food} size="xs" /> : null
            })}
          </div>
          <span>
            {mealLabel} · {upcoming.time} · {round(itemsNutrition(diet, upcoming.items).kcal)} kcal planned
          </span>
        </div>
      )}

      <div className="diet-meal-chips">
        {todayPlan
          .filter((meal) => meal.enabled)
          .map((meal) => {
            const logged = log.meals?.[meal.id]
            const slot = MEAL_SLOTS.find((entry) => entry.id === meal.id)
            return (
              <span
                key={meal.id}
                className={`diet-chip${logged?.done ? ' is-done' : ''}`}
                title={`${slot?.label || meal.id} · ${meal.time}${logged?.done ? ' · completed' : ''}`}
              >
                {logged?.done ? '✓' : slot?.icon || '🍽'} {slot?.label?.replace(' snack', '') || meal.id}
                <em>{meal.time}</em>
              </span>
            )
          })}
      </div>

      <div className="diet-summary-foot">
        <span>
          {upcoming ? (
            <>
              Next meal: <b>{mealLabel}</b> · {upcoming.time}
            </>
          ) : (
            'No meals enabled in the plan.'
          )}
        </span>
        {waterNext && (
          <span>
            Next water: <b>{waterNext.clock}</b>
          </span>
        )}
        {trend && (
          <span className="diet-summary-weight">
            <Spark values={recentWeighIns} />
            Weight <b>{trend.latest.kg} kg</b>
            {trend.change !== null ? ` (${trend.change > 0 ? '+' : ''}${trend.change} kg)` : ''}
          </span>
        )}
        {coffee.cups > 0 && (
          <span>
            Coffee <b>{coffee.cups}</b> {coffee.cups === 1 ? 'cup' : 'cups'} · {coffee.caffeine} mg
          </span>
        )}
        {groceryRemaining > 0 && (
          <span>
            Grocery <b>{groceryRemaining}</b> to buy
          </span>
        )}
        {!targets.calories && <span className="diet-summary-hint">Set targets in Diet → Targets</span>}
      </div>
    </section>
  )
}
