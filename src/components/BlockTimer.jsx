import { useEffect, useState } from 'react'
import { chime } from '../utils/sound.js'
import { clearTimer, readTimer, saveTimer } from '../utils/timer.js'

/** Existing per-block countdown, unchanged: restored from storage per timer key. */
export default function BlockTimer({ remainingMinutes, timerKey }) {
  // The parent keys this component by timerKey, so a new block remounts it empty
  // and never shows the previous block's countdown, not even for one frame.
  const [endsAt, setEndsAt] = useState(() => readTimer(timerKey))
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (endsAt === null) return undefined
    const id = setInterval(() => setTick((value) => value + 1), 1000)
    return () => clearInterval(id)
  }, [endsAt])

  useEffect(() => {
    if (endsAt !== null && Date.now() >= endsAt) {
      chime()
      clearTimer()
      setEndsAt(null)
    }
  }, [tick, endsAt])

  const totalSeconds = Math.max(0, Math.round(remainingMinutes * 60))
  const left = endsAt === null ? totalSeconds : Math.max(0, Math.round((endsAt - Date.now()) / 1000))
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`

  return (
    <div className="timer">
      <button
        type="button"
        className={`btn btn-timer${endsAt !== null ? ' is-running' : ''}`}
        aria-label={
          endsAt !== null
            ? `Pause the block countdown, ${clock} remaining`
            : `Start a ${Math.round(totalSeconds / 60)} minute countdown for this block`
        }
        title="Countdown for this block — it does not mark the block done"
        onClick={() => {
          if (endsAt !== null) {
            clearTimer()
            setEndsAt(null)
            return
          }
          const next = Date.now() + Math.max(0, remainingMinutes) * 60000
          saveTimer(timerKey, next)
          setEndsAt(next)
        }}
      >
        {endsAt !== null
          ? `⏸ Block countdown · ${clock}`
          : `▶ Block countdown · ${Math.round(totalSeconds / 60)} min`}
      </button>
      <span className="timer-note">
        {endsAt !== null ? 'Chime at the end of this block' : 'Countdown for this block'}
      </span>
    </div>
  )
}
