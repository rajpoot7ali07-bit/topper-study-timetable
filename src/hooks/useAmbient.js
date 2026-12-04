import { useEffect, useState } from 'react'

// Ambient motion is a preference, not content: it lives with the other
// device-local settings and defaults to on for first-time visitors.
const KEY = 'topper.ambient.v1'

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    return raw === null ? true : raw === 'on'
  } catch (error) {
    return true
  }
}

export function useAmbient() {
  const [ambient, setAmbient] = useState(load)

  useEffect(() => {
    document.documentElement.dataset.ambient = ambient ? 'on' : 'off'
    try {
      localStorage.setItem(KEY, ambient ? 'on' : 'off')
    } catch (error) {
      /* storage may be unavailable */
    }
  }, [ambient])

  return [ambient, setAmbient]
}
