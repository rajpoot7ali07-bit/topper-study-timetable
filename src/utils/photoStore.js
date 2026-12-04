import { useSyncExternalStore } from 'react'

/**
 * Food photos live in IndexedDB, one record per food id, instead of inside the
 * planner in localStorage. localStorage holds only ~5 MB for the whole app, so
 * a few dozen photos would fill it; IndexedDB has far more room.
 *
 * The store keeps an in-memory copy so every <img> can read a photo
 * synchronously, and React components re-render through usePhotoVersion()
 * when a photo is saved or removed. A write resolves only after the browser
 * has committed it, so the UI never reports a save that did not happen.
 */

const DB_NAME = 'topper-study-timetable'
const DB_VERSION = 1
const STORE = 'food-photos'

const PHOTO_PATTERN = /^data:image\/(jpeg|png|webp);base64,/
export const MAX_PHOTO_CHARS = 400000

const cache = new Map()
const listeners = new Set()
let version = 0
let available = typeof indexedDB !== 'undefined'
let dbPromise = null

export const isPhotoData = (value) =>
  typeof value === 'string' && value.length <= MAX_PHOTO_CHARS && PHOTO_PATTERN.test(value)

function notify() {
  version += 1
  listeners.forEach((listener) => listener())
}

function openDb() {
  if (!available) return Promise.reject(new Error('This browser has no photo storage (IndexedDB).'))
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    let request
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION)
    } catch (error) {
      reject(error)
      return
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error('Photo storage could not be opened.'))
    request.onblocked = () => reject(new Error('Photo storage is busy in another tab. Close it and try again.'))
  }).catch((error) => {
    dbPromise = null
    throw error
  })
  return dbPromise
}

/** Runs one transaction and resolves when the browser reports it committed. */
async function withStore(mode, work) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const store = tx.objectStore(STORE)
    let result
    Promise.resolve(work(store))
      .then((value) => {
        result = value
      })
      .catch(reject)
    tx.oncomplete = () => resolve(result)
    tx.onerror = () => reject(tx.error || new Error('The photo could not be saved.'))
    tx.onabort = () =>
      reject(tx.error || new Error('The photo could not be saved — this device’s storage may be full.'))
  })
}

const requestValue = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })

/** Loads every saved photo into memory. Call once before the first render. */
export async function initPhotoStore() {
  try {
    const entries = await withStore('readonly', async (store) => {
      const [keys, values] = await Promise.all([
        requestValue(store.getAllKeys()),
        requestValue(store.getAll()),
      ])
      return keys.map((key, index) => [key, values[index]])
    })
    cache.clear()
    entries.forEach(([key, value]) => {
      if (typeof key === 'string' && isPhotoData(value?.data)) cache.set(key, value.data)
    })
    notify()
    return true
  } catch (error) {
    available = Boolean(available && error?.name !== 'InvalidStateError')
    return false
  }
}

export function photoStorageAvailable() {
  return available
}

/** The saved photo for a food, or '' when there is none. */
export function getPhoto(foodId) {
  return cache.get(foodId) || ''
}

/** Saves (or replaces) one food's photo. Throws with a readable message on failure. */
export async function savePhoto(foodId, dataUrl) {
  if (!foodId) throw new Error('This food has no id, so its photo cannot be saved.')
  if (!isPhotoData(dataUrl)) throw new Error('That picture is not a supported image.')
  await withStore('readwrite', (store) => {
    store.put({ data: dataUrl, updatedAt: Date.now() }, foodId)
  })
  cache.set(foodId, dataUrl)
  notify()
}

/** Removes one food's photo; the card falls back to its placeholder. */
export async function removePhoto(foodId) {
  await withStore('readwrite', (store) => {
    store.delete(foodId)
  })
  cache.delete(foodId)
  notify()
}

/** Every saved photo as { foodId: dataUrl }, for the full backup. */
export function allPhotos() {
  return Object.fromEntries(cache)
}

/**
 * Replaces all saved photos with the ones from a backup. Only valid image
 * data is written; anything else in the file is ignored.
 */
export async function replaceAllPhotos(photos) {
  const entries = Object.entries(photos || {}).filter(
    ([key, value]) => typeof key === 'string' && key && isPhotoData(value)
  )
  await withStore('readwrite', (store) => {
    store.clear()
    entries.forEach(([key, value]) => store.put({ data: value, updatedAt: Date.now() }, key))
  })
  cache.clear()
  entries.forEach(([key, value]) => cache.set(key, value))
  notify()
  return entries.length
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Re-renders the caller whenever any food photo changes. */
export function usePhotoVersion() {
  return useSyncExternalStore(subscribe, () => version, () => version)
}

/**
 * One-time move of photos that older versions kept inside the planner in
 * localStorage. Each photo is copied to IndexedDB first; only photos that were
 * written successfully are stripped from the planner, so nothing is lost if
 * the browser refuses a write.
 */
export async function migrateLegacyPhotos(plannerKey) {
  let raw
  try {
    raw = localStorage.getItem(plannerKey)
  } catch (error) {
    return 0
  }
  if (!raw || !raw.includes('data:image/')) return 0
  let planner
  try {
    planner = JSON.parse(raw)
  } catch (error) {
    return 0
  }
  const foods = planner?.settings?.diet?.foods
  if (!Array.isArray(foods)) return 0

  const moved = new Set()
  for (const food of foods) {
    if (!food || !isPhotoData(food.photo) || !food.id) continue
    if (cache.has(food.id)) {
      moved.add(food.id)
      continue
    }
    try {
      await savePhoto(food.id, food.photo)
      moved.add(food.id)
    } catch (error) {
      /* keep this photo in the planner; try again next time */
    }
  }
  if (!moved.size) return 0

  planner.settings.diet.foods = foods.map((food) =>
    food && moved.has(food.id) ? { ...food, photo: '', photoHidden: false } : food
  )
  try {
    localStorage.setItem(plannerKey, JSON.stringify(planner))
  } catch (error) {
    /* the copies are safe in IndexedDB either way */
  }
  return moved.size
}
