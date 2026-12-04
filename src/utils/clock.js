// One clock for the whole dashboard. Everything (hero sky, greeting, day
// snapshot, countdown) reads it, so `?clock=18:10` simulates a time of day for
// testing without touching the computer's clock. The simulated clock starts at
// the requested minute and keeps ticking with real time.
let shift = null
let resolved = false

function resolveShift() {
  if (resolved) return shift
  resolved = true
  try {
    const value = new URLSearchParams(window.location.search).get('clock')
    const match = /^(\d{1,2}):(\d{2})$/.exec(value || '')
    if (!match) return null
    const target = new Date()
    target.setHours(Number(match[1]), Number(match[2]), 0, 0)
    shift = target.getTime() - Date.now()
  } catch (error) {
    shift = null
  }
  return shift
}

/** Real local time, or the simulated time pinned by `?clock=HH:MM`. */
export function appNow() {
  const offset = resolveShift()
  return offset === null ? new Date() : new Date(Date.now() + offset)
}

export function isSimulatedClock() {
  return resolveShift() !== null
}
