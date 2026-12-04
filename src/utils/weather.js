// Live weather for the hero sky.
//
// Data comes from Open-Meteo (https://open-meteo.com): free, keyless and
// CORS-enabled, so the browser reads the visitor's own conditions without a
// server or a shipped secret. Every value the hero shows is a value the API
// returned; when the request fails, or no location has been chosen, the hero
// keeps the astronomical sky and says the weather is unavailable instead of
// inventing conditions. The simulation presets are clearly labelled previews.

const RAD = Math.PI / 180
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/** Open-Meteo refreshes its model hourly; 10 minutes is polite and smooth. */
export const WEATHER_REFRESH_MS = 10 * 60 * 1000
/** Older than this and the shown conditions are marked as possibly outdated. */
export const STALE_AFTER_MS = 30 * 60 * 1000

const CACHE_KEY = 'topper.weather.cache.v1'

/* WMO 4677 codes, the only code table Open-Meteo reports. */
const WEATHER_CODES = {
  0: ['Clear sky', 'clear'],
  1: ['Mainly clear', 'clear'],
  2: ['Partly cloudy', 'partly'],
  3: ['Overcast', 'overcast'],
  45: ['Fog', 'fog'],
  48: ['Rime fog', 'fog'],
  51: ['Light drizzle', 'drizzle'],
  53: ['Drizzle', 'drizzle'],
  55: ['Dense drizzle', 'drizzle'],
  56: ['Freezing drizzle', 'drizzle'],
  57: ['Freezing drizzle', 'drizzle'],
  61: ['Light rain', 'rain'],
  63: ['Rain', 'rain'],
  65: ['Heavy rain', 'rain'],
  66: ['Freezing rain', 'rain'],
  67: ['Freezing rain', 'rain'],
  71: ['Light snow', 'snow'],
  73: ['Snow', 'snow'],
  75: ['Heavy snow', 'snow'],
  77: ['Snow grains', 'snow'],
  80: ['Light showers', 'rain'],
  81: ['Showers', 'rain'],
  82: ['Violent showers', 'rain'],
  85: ['Snow showers', 'snow'],
  86: ['Heavy snow showers', 'snow'],
  95: ['Thunderstorm', 'storm'],
  96: ['Thunderstorm, hail', 'storm'],
  99: ['Thunderstorm, heavy hail', 'storm'],
}

export function describeWeather(code) {
  const entry = WEATHER_CODES[Number(code)]
  if (!entry) return { label: 'Unknown conditions', group: 'unknown', thunder: false }
  return { label: entry[0], group: entry[1], thunder: entry[1] === 'storm' }
}

/**
 * Reported precipitation in mm/h mapped onto 0..1 for the rain layer.
 * Light rain stays a whisper, a heavy downpour fills the scene.
 */
export function rainLevel(mm) {
  const value = Number(mm)
  if (!Number.isFinite(value) || value <= 0) return 0
  return clamp(Math.log1p(value) / Math.log1p(12), 0, 1)
}

/**
 * Reported snowfall in cm/h mapped onto 0..1 for the snow layer. Open-Meteo
 * reports snowfall in centimetres of fresh snow per hour; around 4 cm/h is a
 * heavy fall, so the scale is deliberately short.
 */
export function snowLevel(cm) {
  const value = Number(cm)
  if (!Number.isFinite(value) || value <= 0) return 0
  return clamp(Math.log1p(value) / Math.log1p(4), 0, 1)
}

const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : null)

function normalize(json) {
  const current = json?.current
  if (!current) throw new Error('Weather data was empty')

  const { label, group, thunder } = describeWeather(current.weather_code)

  // `precipitation` includes the water equivalent of snow, so it must not feed
  // the rain layer on its own: liquid rain comes from rain/showers, and snow is
  // measured from the snowfall figure. Freezing drizzle and freezing rain (WMO
  // 56/57/66/67) are reported as sleet rather than plain rain.
  const snowfall = Math.max(0, num(current.snowfall) || 0)
  const liquid = Math.max(0, num(current.rain) || 0, num(current.showers) || 0)
  const precipitation = Math.max(0, num(current.precipitation) || 0, liquid + snowfall)
  const freezing = [56, 57, 66, 67].includes(Number(current.weather_code))
  const snowing = snowfall > 0 || group === 'snow' || freezing
  const snowDepth = Math.max(0, num(current.snow_depth) || 0)

  return {
    code: num(current.weather_code),
    label,
    group,
    thunder,
    temperature: num(current.temperature_2m),
    apparent: num(current.apparent_temperature),
    humidity: num(current.relative_humidity_2m),
    // cloud cover is a percentage in the API; the sky works in 0..1
    cloudCover: clamp((num(current.cloud_cover) || 0) / 100, 0, 1),
    precip: +precipitation.toFixed(2),
    rainLevel: rainLevel(snowing ? liquid : precipitation),
    snowLevel: snowing ? Math.max(snowLevel(snowfall), group === 'snow' ? 0.3 : 0.18) : 0,
    snow: snowing,
    sleet: freezing || (snowing && liquid > 0),
    // depth of snow already lying on the ground, in metres
    snowDepth,
    windSpeed: num(current.wind_speed_10m),
    windDir: num(current.wind_direction_10m),
    isDay: current.is_day === 1,
    sunrise: json?.daily?.sunrise?.[0] || null,
    sunset: json?.daily?.sunset?.[0] || null,
    observedAt: current.time || null,
    timezone: json?.timezone || null,
    source: 'Open-Meteo',
    simulated: false,
  }
}

/** Explicit sky previews. These never pretend to be current weather. */
const PRESETS = {
  clear: { label: 'Clear sky', group: 'clear', cloudCover: 0.04, precip: 0 },
  partly: { label: 'Partly cloudy', group: 'partly', cloudCover: 0.44, precip: 0 },
  overcast: { label: 'Overcast', group: 'overcast', cloudCover: 0.96, precip: 0 },
  rain: { label: 'Rain', group: 'rain', cloudCover: 0.93, precip: 4.2 },
  storm: { label: 'Thunderstorm', group: 'storm', cloudCover: 1, precip: 6.5, thunder: true },
  fog: { label: 'Fog', group: 'fog', cloudCover: 0.9, precip: 0 },
  snow: { label: 'Light snow', group: 'snow', cloudCover: 0.86, precip: 0, snowfall: 0.7, snowDepth: 0.04 },
  'snow-heavy': {
    label: 'Heavy snow',
    group: 'snow',
    cloudCover: 1,
    precip: 0,
    snowfall: 3.4,
    snowDepth: 0.16,
  },
  sleet: {
    label: 'Sleet / mixed',
    group: 'sleet',
    cloudCover: 0.94,
    precip: 1.4,
    snowfall: 1.1,
    snowDepth: 0.05,
    sleet: true,
  },
}

export const SIMULATIONS = [
  'off',
  'clear',
  'partly',
  'overcast',
  'rain',
  'storm',
  'fog',
  'snow',
  'snow-heavy',
  'sleet',
]

export function simulationPreset(id) {
  const preset = PRESETS[id]
  if (!preset) return null
  return {
    ...preset,
    code: null,
    temperature: null,
    apparent: null,
    humidity: null,
    rainLevel: rainLevel(preset.precip),
    thunder: Boolean(preset.thunder),
    snowLevel: preset.snowfall ? Math.max(0.3, snowLevel(preset.snowfall)) : 0,
    snow: Boolean(preset.snowfall),
    sleet: Boolean(preset.sleet),
    snowDepth: preset.snowDepth || 0,
    windSpeed: 16,
    windDir: 235,
    isDay: null,
    sunrise: null,
    sunset: null,
    observedAt: null,
    timezone: null,
    source: 'Sky preview',
    simulated: true,
  }
}

export async function fetchWeather(location, signal) {
  const params = new URLSearchParams({
    latitude: String(location.lat),
    longitude: String(location.lon),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'rain',
      'showers',
      'snowfall',
      'snow_depth',
      'weather_code',
      'cloud_cover',
      'wind_speed_10m',
      'wind_direction_10m',
    ].join(','),
    daily: 'sunrise,sunset',
    timezone: 'auto',
    forecast_days: '1',
    wind_speed_unit: 'kmh',
  })

  const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
    signal,
    headers: { Accept: 'application/json' },
  })
  if (!response.ok) throw new Error(`Weather service returned ${response.status}`)
  return normalize(await response.json())
}

export async function geocode(query, signal) {
  const text = String(query || '').trim()
  if (!text) return []
  const params = new URLSearchParams({ name: text, count: '6', language: 'en', format: 'json' })
  const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${params}`, { signal })
  if (!response.ok) throw new Error(`Place search returned ${response.status}`)
  const json = await response.json()
  return (json.results || []).map((item) => ({
    id: `${item.latitude},${item.longitude}`,
    name: item.name,
    lat: +Number(item.latitude).toFixed(3),
    lon: +Number(item.longitude).toFixed(3),
    label: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
  }))
}

const keyOf = (location) => `${Number(location.lat).toFixed(2)},${Number(location.lon).toFixed(2)}`

export function loadCachedWeather(location) {
  if (!location) return null
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const cached = JSON.parse(raw)
    if (!cached || cached.key !== keyOf(location) || !cached.data) return null
    if (!Number.isFinite(cached.savedAt)) return null
    return cached
  } catch (error) {
    return null
  }
}

export function saveCachedWeather(location, data) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({ key: keyOf(location), savedAt: Date.now(), data })
    )
  } catch (error) {
    /* storage may be unavailable */
  }
}

/** Sun altitude is what decides "night" for the star field. */
export const degrees = (radians) => radians / RAD
