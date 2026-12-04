// The focus countdown survives tab switches and reloads, but it belongs to one
// block: a key of date + day + block index means a new block starts empty.
const KEY = 'topper.timer.v1'

// No block in the plan runs longer than a few hours; anything bigger is stale.
const MAX_MS = 6 * 60 * 60 * 1000

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const saved = JSON.parse(raw)
    if (!saved || typeof saved.key !== 'string' || typeof saved.endsAt !== 'number') return null
    return saved
  } catch (error) {
    return null
  }
}

export function timerKeyOf(dateKey, dayKey, blockIndex) {
  return `${dateKey}:${dayKey}:${blockIndex}`
}

/** When does the stored countdown for this block end? null if it is not running. */
export function readTimer(timerKey) {
  // Only the key match makes a stored timer belong to this block.
  const now = Date.now()
  const saved = load()
  if (!saved || saved.key !== timerKey || !(saved.endsAt > now)) return null
  if (saved.endsAt - now > MAX_MS) return null
  return saved.endsAt
}

export function saveTimer(timerKey, endsAt) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ key: timerKey, endsAt }))
  } catch (error) {
    /* storage may be unavailable */
  }
}

export function clearTimer() {
  try {
    localStorage.removeItem(KEY)
  } catch (error) {
    /* storage may be unavailable */
  }
}
