import { useEffect, useState } from 'react'
import { loadCoords, saveCoords } from '../utils/sky.js'
import { simulationPreset } from '../utils/weather.js'
import { useWeather } from './useWeather.js'

/**
 * The sky's whole data story in one place: the chosen weather location (or the
 * device's coordinates when the browser already allows them), live conditions,
 * and the preview conditions when a simulation is on. Location is only used for
 * the sky; it is never sent anywhere except the weather/astronomy lookup.
 */
export function useSkyWeather(settings = {}) {
  const [device, setDevice] = useState(loadCoords)

  // Never prompts: only reads coordinates the visitor already granted before.
  useEffect(() => {
    if (device || !navigator.geolocation || !navigator.permissions?.query) return undefined
    let alive = true

    navigator.permissions
      .query({ name: 'geolocation' })
      .then((status) => {
        if (status.state !== 'granted' || !alive) return
        navigator.geolocation.getCurrentPosition(
          (position) => {
            if (!alive) return
            const { latitude, longitude } = position.coords
            saveCoords(latitude, longitude)
            setDevice({ lat: latitude, lon: longitude })
          },
          () => {},
          { maximumAge: 6 * 60 * 60 * 1000, timeout: 8000 }
        )
      })
      .catch(() => {})

    return () => {
      alive = false
    }
  }, [device])

  const explicit = settings.location
  const location =
    explicit ||
    (device ? { name: 'Current location', lat: device.lat, lon: device.lon, source: 'device' } : null)

  const simulation = settings.simulation && settings.simulation !== 'off' ? settings.simulation : null
  const weather = useWeather({
    enabled: settings.liveWeather !== false,
    location,
    simulation,
  })

  const conditions = simulation ? simulationPreset(simulation) : weather.data

  let status = weather.status
  if (simulation) status = 'simulated'
  else if (settings.liveWeather === false) status = 'disabled'
  else if (!location) status = 'no-location'

  return {
    // Astronomy uses the same coordinates as the weather, so the sun and moon
    // above the card really are the ones above that place.
    coords: explicit ? { lat: explicit.lat, lon: explicit.lon } : device,
    location,
    conditions,
    status,
    fetchedAt: weather.fetchedAt,
    error: weather.error,
  }
}
