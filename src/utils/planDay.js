import { TAIL_CUTOFF } from './time.js'

const ORDER = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function dateKeyOf(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function parseDateKey(key) {
  const [year, month, day] = String(key).split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function shiftDateKey(key, days) {
  const date = parseDateKey(key)
  date.setDate(date.getDate() + days)
  return dateKeyOf(date)
}

/**
 * The plan day starts at 4 AM: at 1:30 AM on Tuesday you are still inside
 * Monday's night-owl tail, so the app should open Monday, not Tuesday.
 */
export function getPlanDay(date = new Date()) {
  const minutes = date.getHours() * 60 + date.getMinutes()
  const tail = minutes < TAIL_CUTOFF
  const planDate = new Date(date)
  if (tail) planDate.setDate(planDate.getDate() - 1)

  return {
    key: ORDER[planDate.getDay()],
    dateKey: dateKeyOf(planDate),
    tail,
  }
}

export function previousDayKey(key) {
  const index = ORDER.indexOf(key)
  return ORDER[(index + 6) % 7]
}

const MONDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Calendar dates for the Monday–Sunday week that contains a plan date. */
export function weekDates(dateKey) {
  const base = parseDateKey(dateKey)
  const weekday = base.getDay()
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday
  const monday = new Date(base)
  monday.setDate(monday.getDate() + mondayOffset)

  const dates = {}
  MONDAY_ORDER.forEach((key, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    dates[key] = dateKeyOf(date)
  })
  return dates
}
