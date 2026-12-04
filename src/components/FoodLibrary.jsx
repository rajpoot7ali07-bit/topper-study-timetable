import { useEffect, useMemo, useState } from 'react'
import { FOOD_FILTERS, FOOD_SECTIONS, MEAL_SLOTS, activeFoods, foodMeta, foodSection, round } from '../utils/diet.js'
import FoodImage from './FoodImage.jsx'
import FoodPhotoEditor from './FoodPhotoEditor.jsx'

const CATEGORY_LABEL = {
  protein: 'Protein source',
  carbs: 'Carbohydrate',
  fruit: 'Fruit',
  vegetables: 'Vegetable',
  nuts: 'Nuts & dry foods',
  dairy: 'Dairy',
  drinks: 'Drink',
}

const TAG_LABEL = {
  affordable: 'Affordable',
  quick: 'Quick meal',
  vegetarian: 'Vegetarian',
  'protein-rich': 'Protein-rich',
}

const perServing = (food) => ({
  kcal: (food.kcal * food.servingGrams) / 100,
  protein: (food.protein * food.servingGrams) / 100,
  carbs: (food.carbs * food.servingGrams) / 100,
  fat: (food.fat * food.servingGrams) / 100,
})

function matchesFilter(food, filter) {
  if (filter === 'all') return true
  return foodSection(food).id === filter
}

const SECTION_POSITION = {}
FOOD_SECTIONS.forEach((section) => section.foods.forEach(([id], index) => { SECTION_POSITION[id] = index }))
const sectionIndex = (food) => SECTION_POSITION[food.id] ?? 999

const SECTION_LABEL = Object.fromEntries(FOOD_SECTIONS.map((section) => [section.id, section.label]))

function FoodDetail({ food, onClose, onAddToMeal, onAddToGrocery, onEditPhoto, mealId }) {
  const meta = foodMeta(food)
  const serving = perServing(food)
  useEffect(() => {
    const handler = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="food-modal" role="dialog" aria-modal="true" aria-labelledby="food-detail-title">
      <button type="button" className="food-modal__veil" aria-label="Close food details" onClick={onClose} />
      <article className="food-modal__panel">
        <button type="button" className="btn btn-icon food-modal__close" aria-label="Close food details" onClick={onClose}>
          ✕
        </button>
        <div className="food-modal__hero">
          <div className="food-modal__photo">
            <FoodImage food={food} size="xl" />
            <button type="button" className="food-photo-edit" onClick={() => onEditPhoto(food)}>
              ✎ Edit image
            </button>
          </div>
          <div>
            <p className="eyebrow">{CATEGORY_LABEL[meta.category] || meta.category}</p>
            <h3 id="food-detail-title">{food.name}</h3>
            <p className="food-modal__desc">{meta.description}</p>
            <div className="food-tags">
              {meta.tags.map((tag) => (
                <span key={tag} className="food-tag">
                  {TAG_LABEL[tag] || tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="food-modal__grid">
          <section>
            <p className="eyebrow">Common servings</p>
            <ul className="food-facts">
              <li>
                <span>Default serving</span>
                <b>{food.servingLabel}</b>
              </li>
              <li>
                <span>Per 100 {food.unit === 'ml' ? 'ml' : 'g'}</span>
                <b>
                  {food.kcal} kcal · {food.protein} g protein
                </b>
              </li>
              <li>
                <span>Half serving</span>
                <b>{Math.round(food.servingGrams / 2)} {food.unit}</b>
              </li>
              <li>
                <span>Double serving</span>
                <b>{Math.round(food.servingGrams * 2)} {food.unit}</b>
              </li>
            </ul>
            <p className="form-note">Serving appearance is approximate; weigh when you can.</p>
          </section>

          <section>
            <p className="eyebrow">Estimated nutrition</p>
            <ul className="food-facts">
              <li>
                <span>Calories</span>
                <b>{round(serving.kcal)} kcal</b>
              </li>
              <li>
                <span>Protein</span>
                <b>{round(serving.protein)} g</b>
              </li>
              <li>
                <span>Carbs</span>
                <b>{round(serving.carbs)} g</b>
              </li>
              <li>
                <span>Fat</span>
                <b>{round(serving.fat)} g</b>
              </li>
            </ul>
            <p className="form-note">Estimates from ordinary food tables for one serving.</p>
          </section>

          <section>
            <p className="eyebrow">How to eat it</p>
            <p>{meta.eating}</p>
            {meta.combos.length > 0 && (
              <>
                <p className="eyebrow food-modal__subhead">Simple combinations</p>
                <ul className="food-combos">
                  {meta.combos.map((combo) => (
                    <li key={combo}>{combo}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
        </div>

        <div className="food-modal__actions">
          <button type="button" className="btn btn-primary" onClick={() => onAddToMeal(food, food.servingGrams, mealId)}>
            Add to {MEAL_SLOTS.find((slot) => slot.id === mealId)?.label || 'meal'}
          </button>
          <button type="button" className="btn" onClick={() => onAddToGrocery(food, food.servingGrams)}>
            Add to grocery list
          </button>
        </div>
      </article>
    </div>
  )
}

/**
 * Visual food library: search, category filters, grid or list, and a detail
 * view. Adding a food writes to the same plan/store the rest of Diet uses.
 */
export default function FoodLibrary({ diet, onAddToMeal, onAddToGrocery, onSavePhoto }) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [view, setView] = useState('grid')
  const [mealId, setMealId] = useState('breakfast')
  const [detail, setDetail] = useState(null)
  const [photoId, setPhotoId] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!notice) return undefined
    const id = window.setTimeout(() => setNotice(''), 3200)
    return () => window.clearTimeout(id)
  }, [notice])

  const foods = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return activeFoods(diet)
      .filter((food) => matchesFilter(food, filter))
      .filter((food) => {
        if (!needle) return true
        const meta = foodMeta(food)
        return food.name.toLowerCase().includes(needle) || meta.description.toLowerCase().includes(needle)
      })
      // The user's own section order, then the order inside each section.
      .sort((a, b) => foodSection(a).order - foodSection(b).order || sectionIndex(a) - sectionIndex(b) || a.name.localeCompare(b.name))
  }, [diet, filter, query])

  const addToMeal = (food, grams, targetMeal) => {
    onAddToMeal(food.id, grams, targetMeal || mealId)
    const label = MEAL_SLOTS.find((slot) => slot.id === (targetMeal || mealId))?.label || 'meal'
    setNotice(`${food.name} added to ${label}`)
  }

  const addToGrocery = (food, grams) => {
    onAddToGrocery(food.id, grams)
    setNotice(`${food.name} added to the grocery list`)
  }

  const openPhoto = (food) => {
    setDetail(null)
    setPhotoId(food.id)
  }

  // Read the live record, so the editor always starts from the saved picture.
  const photoFood = photoId ? diet.foods.find((food) => food.id === photoId) || null : null

  return (
    <div className="food-library">
      <div className="panel food-library__toolbar">
        <label className="field food-search">
          <span>Search foods</span>
          <input
            type="search"
            value={query}
            placeholder="Search eggs, daal, oats, coffee…"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Add to meal</span>
          <select value={mealId} onChange={(event) => setMealId(event.target.value)}>
            {MEAL_SLOTS.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {slot.icon} {slot.label}
              </option>
            ))}
          </select>
        </label>
        <div className="food-view-toggle" role="group" aria-label="Food library layout">
          <button
            type="button"
            className={`btn btn-ghost${view === 'grid' ? ' is-on' : ''}`}
            aria-pressed={view === 'grid'}
            onClick={() => setView('grid')}
          >
            ▦ Grid
          </button>
          <button
            type="button"
            className={`btn btn-ghost${view === 'list' ? ' is-on' : ''}`}
            aria-pressed={view === 'list'}
            onClick={() => setView('list')}
          >
            ☰ List
          </button>
        </div>
      </div>

      <div className="food-filters" role="group" aria-label="Food categories">
        {FOOD_FILTERS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={`chip chip-filter${filter === entry.id ? ' is-on' : ''}`}
            aria-pressed={filter === entry.id}
            onClick={() => setFilter(entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {notice && (
        <p className="food-notice" role="status">
          ✓ {notice}
        </p>
      )}

      <p className="form-note food-count">
        {foods.length} {foods.length === 1 ? 'food' : 'foods'}
        {filter !== 'all' && SECTION_LABEL[filter] ? ` in ${SECTION_LABEL[filter]}` : ''} · use <b>Edit image</b> on
        any card to add your own photo · nutrition is estimated per serving.
      </p>

      {view === 'grid' ? (
        <div className="food-grid">
          {foods.map((food) => {
            const serving = perServing(food)
            return (
              <article key={food.id} className="food-card">
                <button type="button" className="food-card__media" onClick={() => setDetail(food)} aria-label={`View details for ${food.name}`}>
                  <FoodImage food={food} size="lg" />
                </button>
                <div className="food-card__body">
                  <h4>{food.name}</h4>
                  <p className="food-card__serving">{food.servingLabel}</p>
                  <p className="food-card__nutri">
                    <b>{round(serving.kcal)}</b> kcal · <b>{round(serving.protein)}</b> g protein
                  </p>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm food-card__edit"
                    onClick={() => openPhoto(food)}
                    aria-label={`Edit image for ${food.name}`}
                  >
                    ✎ Edit image
                  </button>
                  <div className="food-card__actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => addToMeal(food, food.servingGrams)}>
                      + Meal
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => addToGrocery(food, food.servingGrams)}>
                      + Grocery
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(food)}>
                      Details
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <ul className="food-list panel">
          {foods.map((food) => {
            const serving = perServing(food)
            return (
              <li key={food.id}>
                <FoodImage food={food} size="sm" />
                <div className="food-list__text">
                  <strong>{food.name}</strong>
                  <small>
                    {food.servingLabel} · {round(serving.kcal)} kcal · {round(serving.protein)} g protein
                  </small>
                </div>
                <div className="food-list__actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => addToMeal(food, food.servingGrams)}>
                    + Meal
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => addToGrocery(food, food.servingGrams)}>
                    + Grocery
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => openPhoto(food)}
                    aria-label={`Edit image for ${food.name}`}
                  >
                    ✎ Edit image
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDetail(food)}>
                    Details
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {foods.length === 0 && <p className="diet-empty">No foods match that search. Clear it or pick another category.</p>}

      {photoFood && (
        <FoodPhotoEditor
          key={photoFood.id}
          food={photoFood}
          onCancel={() => setPhotoId('')}
          onSave={async (patch) => {
            const result = await onSavePhoto(photoFood.id, patch)
            // Stay open on a failed write so nothing claims a save that did not happen.
            if (!result?.ok) return result
            setNotice(patch.photo ? `${photoFood.name} photo saved on this device` : `${photoFood.name} photo removed`)
            setPhotoId('')
            return result
          }}
        />
      )}

      {detail && (
        <FoodDetail
          food={detail}
          mealId={mealId}
          onEditPhoto={openPhoto}
          onClose={() => setDetail(null)}
          onAddToMeal={(food, grams, target) => {
            addToMeal(food, grams, target)
            setDetail(null)
          }}
          onAddToGrocery={(food, grams) => {
            addToGrocery(food, grams)
            setDetail(null)
          }}
        />
      )}
    </div>
  )
}
