import { useEffect, useState } from 'react'
import { appNow } from '../utils/clock.js'

/** Current time, refreshed on an interval so the live banner stays honest. */
export function useNow(intervalMs = 20000) {
  const [now, setNow] = useState(() => appNow())

  useEffect(() => {
    const id = setInterval(() => setNow(appNow()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])

  return now
}
