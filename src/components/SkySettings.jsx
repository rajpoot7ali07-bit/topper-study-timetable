import { useState } from 'react'
import { SIMULATIONS, geocode } from '../utils/weather.js'

const SIM_LABELS = {
  off: 'Off — follow live weather',
  clear: 'Clear day',
  partly: 'Partly cloudy',
  overcast: 'Overcast',
  rain: 'Rain',
  storm: 'Thunderstorm',
  fog: 'Fog',
  snow: 'Light snow',
  'snow-heavy': 'Heavy snow',
  sleet: 'Sleet / mixed',
}

function Toggle({ label, checked, onChange, note }) {
  return (
    <label className="toggle sky-toggle">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
    </label>
  )
}

/**
 * Sky & weather settings. The hero's atmosphere follows real conditions, so
 * this is where the visitor chooses which place those conditions come from,
 * which layers are drawn, and whether a preview sky is being shown.
 */
export default function SkySettings({ settings, ambient, onAmbient, onChange }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState({
    lat: settings.location?.lat ?? '',
    lon: settings.location?.lon ?? '',
  })

  const set = (patch) => onChange(patch)

  async function search(event) {
    event.preventDefault()
    if (!query.trim()) return
    setSearching(true)
    setMessage('')
    try {
      const found = await geocode(query)
      setResults(found)
      if (!found.length) setMessage('No place found — try a nearby town, or enter coordinates.')
    } catch (error) {
      setMessage('Place search is unavailable right now. You can still enter coordinates.')
    } finally {
      setSearching(false)
    }
  }

  function choosePlace(place) {
    set({
      location: { name: place.label, lat: place.lat, lon: place.lon, source: 'manual' },
      simulation: 'off',
    })
    setResults([])
    setQuery('')
    setMessage('')
    setManual({ lat: place.lat, lon: place.lon })
  }

  function applyManual() {
    const lat = Number(manual.lat)
    const lon = Number(manual.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      setMessage('Enter a latitude between -90 and 90 and a longitude between -180 and 180.')
      return
    }
    set({
      location: { name: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, lat, lon, source: 'manual' },
      simulation: 'off',
    })
    setMessage('Coordinates saved as the weather location.')
  }

  // Prompts only from this button, once. Explains what the coordinates are for.
  function useDevice() {
    if (!navigator.geolocation) {
      setMessage('This browser has no location support — search for your city instead.')
      return
    }
    setLocating(true)
    setMessage('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = +position.coords.latitude.toFixed(3)
        const lon = +position.coords.longitude.toFixed(3)
        set({ location: { name: 'My location', lat, lon, source: 'device' }, simulation: 'off' })
        setManual({ lat, lon })
        setLocating(false)
        setMessage('Using this device’s location for weather and the sun and moon.')
      },
      () => {
        setLocating(false)
        setMessage('Location permission was not granted — search for your city instead.')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 30 * 60 * 1000 }
    )
  }

  return (
    <section className="panel settings-card sky-settings">
      <p className="eyebrow">Sky &amp; weather</p>
      <h3>Atmosphere</h3>
      <p className="form-note">
        The hero reads live weather from Open-Meteo and real sun and moon positions for the place
        below. Every reading updates about every 10 minutes; the sun, moon and stars follow local
        time. If the weather cannot be read, the sky keeps the astronomical scene and the hero says
        the weather is unavailable.
      </p>

      <div className="sky-location">
        <div className="sky-location-head">
          <strong>Weather location</strong>
          {settings.location ? (
            <span>
              {settings.location.name} · {Number(settings.location.lat).toFixed(2)},{' '}
              {Number(settings.location.lon).toFixed(2)}
            </span>
          ) : (
            <span>Not set — the sky follows local time only.</span>
          )}
          {settings.location && (
            <button
              type="button"
              className="btn btn-icon btn-icon-danger"
              aria-label="Clear weather location"
              onClick={() => set({ location: null })}
            >
              ✕
            </button>
          )}
        </div>

        <form className="sky-search" onSubmit={search}>
          <input
            value={query}
            placeholder="Search a city or town"
            aria-label="Search for a weather location"
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="submit" className="btn" disabled={searching}>
            {searching ? 'Searching…' : 'Search'}
          </button>
          <button type="button" className="btn" onClick={useDevice} disabled={locating}>
            {locating ? 'Locating…' : 'Use my location'}
          </button>
        </form>

        {results.length > 0 && (
          <ul className="sky-results">
            {results.map((place) => (
              <li key={place.id}>
                <button type="button" onClick={() => choosePlace(place)}>
                  {place.label}
                </button>
              </li>
            ))}
          </ul>
        )}

        <details className="sky-manual">
          <summary>Enter coordinates instead</summary>
          <div className="field-row">
            <label className="field">
              <span>Latitude</span>
              <input
                type="number"
                step="0.001"
                min="-90"
                max="90"
                value={manual.lat}
                onChange={(event) => setManual({ ...manual, lat: event.target.value })}
              />
            </label>
            <label className="field">
              <span>Longitude</span>
              <input
                type="number"
                step="0.001"
                min="-180"
                max="180"
                value={manual.lon}
                onChange={(event) => setManual({ ...manual, lon: event.target.value })}
              />
            </label>
            <button type="button" className="btn" onClick={applyManual}>
              Use coordinates
            </button>
          </div>
        </details>

        <p className="form-note sky-privacy">
          Location is used only for the weather request and the sun/moon maths. “Use my location”
          asks the browser once; nothing is sent anywhere else.
        </p>
        {message && <p className="sky-message">{message}</p>}
      </div>

      <div className="toggle-row sky-toggles">
        <Toggle
          label="Ambient animation"
          checked={ambient !== false}
          onChange={(value) => onAmbient?.(value)}
          note="Same switch as the hero chip: stills the motion, keeps the real sky."
        />
        <Toggle
          label="Live weather"
          checked={settings.liveWeather !== false}
          onChange={(value) => set({ liveWeather: value })}
          note="Clouds, rain, storms and stars follow current conditions."
        />
        <Toggle
          label="Real-time Sun & Moon"
          checked={settings.sunMoon !== false}
          onChange={(value) => set({ sunMoon: value })}
          note="Only a body above the horizon is drawn."
        />
        <Toggle
          label="Realistic cloud movement"
          checked={settings.cloudMotion !== false}
          onChange={(value) => set({ cloudMotion: value })}
        />
        <Toggle
          label="Galaxy scene"
          checked={settings.galaxy !== false}
          onChange={(value) => set({ galaxy: value })}
        />
        <Toggle
          label="Decorative galaxy theme"
          checked={Boolean(settings.galaxyTheme)}
          onChange={(value) => set({ galaxyTheme: value })}
          note="A visual theme, not the real sky: ignores cloud cover."
        />
        <Toggle
          label="Reduced motion"
          checked={Boolean(settings.reducedMotion)}
          onChange={(value) => set({ reducedMotion: value })}
          note="Stills the animation, keeps the weather and astronomy."
        />
      </div>

      <div className="field-row sky-sliders">
        <label className="field">
          <span>Rain animation intensity</span>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round((settings.rainIntensity ?? 1) * 100)}
            onChange={(event) => set({ rainIntensity: Number(event.target.value) / 100 })}
          />
          <small>{Math.round((settings.rainIntensity ?? 1) * 100)}%</small>
        </label>
        <label className="field">
          <span>Lightning effect intensity</span>
          <input
            type="range"
            min="0"
            max="100"
            value={Math.round((settings.lightning ?? 1) * 100)}
            onChange={(event) => set({ lightning: Number(event.target.value) / 100 })}
          />
          <small>{Math.round((settings.lightning ?? 1) * 100)}%</small>
        </label>
      </div>

      <label className="field sky-sim">
        <span>Preview a sky (not real weather)</span>
        <select
          value={settings.simulation || 'off'}
          onChange={(event) => set({ simulation: event.target.value })}
        >
          {SIMULATIONS.map((id) => (
            <option key={id} value={id}>
              {SIM_LABELS[id]}
            </option>
          ))}
        </select>
      </label>
              <p className="form-note">
          Previews exist to check every scene. While a preview is on, the hero labels it as a preview
          and never presents it as current local weather. Snow only falls in live mode when the
          weather service reports snow for your location — the winter month alone never starts it.
        </p>

      <p className="form-note">
        The full theme library — clouds, rain, snow, thunderstorms, wind, night skies and the
        campfire — opens from the <strong>Weather &amp; Atmosphere Themes</strong> button in the hero. A manual theme
        overrides the atmosphere until you switch back to live weather. A saved default adds a
        one-tap restore chip to the hero and is used on load when the saved theme is unavailable.
      </p>
    </section>
  )
}
