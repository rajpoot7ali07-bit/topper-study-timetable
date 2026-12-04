import { useEffect, useState } from 'react'
import {
  STALE_AFTER_MS,
  WEATHER_REFRESH_MS,
  fetchWeather,
  loadCachedWeather,
  saveCachedWeather,
} from '../utils/weather.js'

const IDLE = { status: 'idle', data: null, fetchedAt: 0, error: '' }

/**
 * Current conditions for one location. The cached reading is shown instantly,
 * a fresh request runs on mount only when the cache is old, then every
 * WEATHER_REFRESH_MS and whenever the tab comes back into view. Failures keep
 * the last real reading and mark it stale; nothing is ever made up.
 */
export function useWeather({ enabled, location, simulation }) {
  const [state, setState] = useState(IDLE)

  useEffect(() => {
    if (!enabled || simulation || !location) {
      setState(IDLE)
      return undefined
    }

    let alive = true
    let controller = null
    let timer = 0

    const load = async (force) => {
      const cached = loadCachedWeather(location)
      const age = cached ? Date.now() - cached.savedAt : Infinity

      if (cached) {
        if (alive) {
          setState({
            status: age < STALE_AFTER_MS ? 'live' : 'stale',
            data: cached.data,
            fetchedAt: cached.savedAt,
            error: '',
          })
        }
        // A fresh cache means no request at all, so a reload is free.
        if (!force && age < WEATHER_REFRESH_MS) return
      } else if (alive) {
        setState((prev) => ({
          status: prev.data ? 'stale' : 'loading',
          data: prev.data,
          fetchedAt: prev.fetchedAt,
          error: '',
        }))
      }

      controller?.abort()
      controller = new AbortController()
      try {
        const data = await fetchWeather(location, controller.signal)
        if (!alive) return
        saveCachedWeather(location, data)
        setState({ status: 'live', data, fetchedAt: Date.now(), error: '' })
      } catch (error) {
        if (!alive || error.name === 'AbortError') return
        setState((prev) => ({
          status: prev.data ? 'stale' : 'error',
          data: prev.data,
          fetchedAt: prev.fetchedAt,
          error: error.message || 'Weather request failed',
        }))
      }
    }

    load(false)
    timer = setInterval(() => load(true), WEATHER_REFRESH_MS)
    const onVisible = () => {
      if (!document.hidden) load(false)
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      alive = false
      clearInterval(timer)
      controller?.abort()
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [enabled, simulation, location?.lat, location?.lon])

  return state
}
