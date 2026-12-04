import { parseDateKey } from './planDay.js'
import { solarGeometry, loadCoords } from './sky.js'
import { clockMinutes, minutesClock } from './planner.js'

/**
 * Rest, food and drink suggestions. Purely general wellness ideas — never a
 * prescription. Day and night pools are separate, and the day/night category is
 * decided from the real sun position for that date, not from an AM/PM guess.
 */

export const REST_DISCLAIMER =
  'General wellness suggestions, not medical advice. Eat and drink when you feel like it — no break needs food. Skip anything that does not suit you.'

export const DAY_REST = {
  drinks: ['Water', 'Milk', 'Unsweetened tea', 'Lemon water without added sugar'],
  foods: [
    'Seasonal fruit',
    'A small bowl of yogurt',
    'Nuts in a moderate portion',
    'A light homemade snack',
    'Water and a piece of fruit',
  ],
  activities: [
    'Take a short walk',
    'Gentle stretching',
    'Rest your eyes for a few minutes',
    'Step outside for fresh air',
    'A brief relaxation pause',
    'Prepare your materials for the next lecture',
  ],
}

export const NIGHT_REST = {
  drinks: ['Water', 'Warm milk if you like it', 'Caffeine-free herbal drink'],
  foods: ['A little light fruit', 'A small serving of yogurt', 'A light snack if you are hungry'],
  activities: [
    'Gentle stretching',
    'Relaxation for a few minutes',
    'Slow breathing',
    'A short screen-free break',
    'Set up for the next study block',
    'Write down tomorrow’s first task',
  ],
}

function hash(text) {
  let value = 0
  const string = String(text || '')
  for (let index = 0; index < string.length; index += 1) {
    value = (value * 31 + string.charCodeAt(index)) | 0
  }
  return Math.abs(value)
}

function pick(list, seed) {
  if (!list?.length) return ''
  return list[hash(seed) % list.length]
}

/** Day or night at a given clock time, from the same solar geometry as the hero. */
export function breakCategory(dateKey, startClock) {
  const minutes = clockMinutes(startClock)
  const base = parseDateKey(dateKey || new Date().toISOString().slice(0, 10))
  if (minutes === null) {
    return base.getHours() >= 7 && base.getHours() < 19 ? 'day' : 'night'
  }

  const date = new Date(base)
  date.setMinutes(minutes)
  const geo = solarGeometry(date, loadCoords())
  const local = date.getHours() * 60 + date.getMinutes()
  return local >= geo.sunrise && local < geo.sunset ? 'day' : 'night'
}

export function categoryLabel(category) {
  return category === 'night' ? 'Night break' : 'Day break'
}

/**
 * A stable suggestion for one break: the same break keeps its suggestion, while
 * different breaks of the week get different ones.
 */
export function restSuggestion(category, seed, settings = {}) {
  const pools = category === 'night' ? NIGHT_REST : DAY_REST
  const drinks = settings.recommendDrinks === false ? [] : [...pools.drinks, ...(settings.customDrinks || [])]
  const foods = settings.recommendFood === false ? [] : [...pools.foods, ...(settings.customFoods || [])]
  const activities = [...pools.activities, ...(settings.customActivities || [])]

  return {
    drink: pick(drinks, `${seed}:drink`),
    food: pick(foods, `${seed}:food`),
    activity: pick(activities, `${seed}:activity`),
  }
}

/**
 * What kind of break a row is, read from its title. Different kinds get
 * suggestions that fit them: a nap never suggests a meal, a meal row suggests
 * the meal itself, and a wake-up row suggests waking up rather than planning.
 */
export function breakKind(label = '') {
  const text = String(label).toLowerCase()
  if (/\bnap\b/.test(text)) return 'nap'
  if (/breakfast|lunch|dinner|\bmeal\b/.test(text)) return 'meal'
  if (/\bwake\b/.test(text)) return 'wake'
  if (/shutdown|wind-?down|before sleep/.test(text)) return 'wind-down'
  return 'break'
}

const KIND_REST = {
  nap: {
    drinks: ['Water'],
    foods: [''],
    activities: [
      'Lie down, eyes closed — set an alarm so it stays a short nap',
      'Dim the light and put the phone face down',
    ],
  },
  wake: {
    drinks: ['A glass of water', 'Water, then tea or milk if you like'],
    foods: [''],
    activities: ['Wash your face and get some light', 'Open the curtains and stretch for a minute'],
  },
  meal: {
    drinks: ['Water with the meal'],
    foods: ['Your planned meal (see Diet)'],
    activities: ['Eat away from the desk and screen', 'A short walk after eating'],
  },
  'wind-down': {
    drinks: ['Water or a caffeine-free drink'],
    foods: [''],
    activities: ['Screens off, lights low', 'Write tomorrow’s first task, then stop'],
  },
}

/**
 * Final recommendation for a break row, combining the automatic suggestion with
 * the user's own edits. Custom values always win.
 */
export function restForSlot(slot, dateKey, settings = {}) {
  const startClock =
    typeof slot.start === 'number' ? minutesClock(slot.start) : slot.start ?? slot.time
  const category = breakCategory(dateKey, startClock)
  const seed = `${slot.activityId || slot.id}:${dateKey}`
  const kind = breakKind(slot.label || slot.title)
  const kindPool = KIND_REST[kind]
  const suggestion = kindPool
    ? {
        drink: settings.recommendDrinks === false ? '' : pick(kindPool.drinks, `${seed}:drink`),
        food: settings.recommendFood === false ? '' : pick(kindPool.foods, `${seed}:food`),
        activity: pick(kindPool.activities, `${seed}:activity`),
      }
    : restSuggestion(category, seed, settings)
  const custom = slot.rest || {}

  return {
    category,
    kind,
    categoryLabel: categoryLabel(category),
    drink: custom.drink || suggestion.drink,
    food: custom.food || suggestion.food,
    activity: custom.activity || suggestion.activity,
    note: custom.note || '',
    custom: Boolean(custom.drink || custom.food || custom.activity || custom.note),
    enabled: settings.recommendRest !== false,
  }
}
