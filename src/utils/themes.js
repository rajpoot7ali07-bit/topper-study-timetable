// Hero atmosphere theme library.
//
// A theme is a decorative scene, not a weather reading. It supplies the values
// the existing sky engine already understands — cloud cover, rain, snow, storm
// and wind — plus the sun altitude it should be painted at. Sky.jsx then asks
// the real solar geometry for the clock minute that gives that altitude at the
// visitor's latitude, so a golden-sunset theme is painted at the real sunset
// angle for that place and season instead of a hardcoded palette.
//
// Automatic mode never touches any of this: it keeps the live weather and the
// real local clock. A manual theme overrides the visuals until the visitor
// returns to live weather.

import { getSky, minuteForAltitude } from './sky.js'

export const THEME_CATEGORIES = [
  { id: 'clouds', name: 'Clouds', icon: '☁️' },
  { id: 'rain', name: 'Rain', icon: '🌧️' },
  { id: 'snow', name: 'Snow', icon: '❄️' },
  { id: 'storm', name: 'Thunderstorms', icon: '⛈️' },
  { id: 'wind', name: 'Wind', icon: '🌬️' },
  { id: 'clear', name: 'Clear sky', icon: '☀️' },
  { id: 'night', name: 'Night sky', icon: '🌙' },
  { id: 'campfire', name: 'Campfire', icon: '🔥' },
]

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

/**
 * `altitude` is the sun height the scene is painted at, in degrees. Negative
 * values are night. `morning` picks the pre-noon crossing of that altitude for
 * sunrise scenes; everything else searches the afternoon and evening.
 */
const theme = (id, name, category, altitude, extra = {}) => ({
  id,
  name,
  category,
  altitude,
  morning: false,
  cloud: 0.4,
  rain: 0,
  snow: 0,
  storm: 0,
  wind: 14,
  windDir: 250,
  galaxy: 0,
  campfire: null,
  glass: false,
  forceMoon: false,
  note: '',
  ...extra,
})

export const THEMES = [
  /* ---------------- clouds ---------------- */
  theme('fluffy-clouds', 'Natural fluffy clouds', 'clouds', 32, {
    cloud: 0.34,
    wind: 16,
    note: 'Cumulus drifting through an open blue afternoon.',
  }),
  theme('soft-cloudy', 'Soft cloudy sky', 'clouds', 26, {
    cloud: 0.55,
    wind: 12,
    note: 'A pale, even cloud layer with soft light.',
  }),
  theme('overcast-sky', 'Overcast sky', 'clouds', 22, {
    cloud: 0.95,
    wind: 18,
    note: 'A closed grey ceiling and flat, quiet light.',
  }),
  theme('dramatic-storm-clouds', 'Dramatic storm clouds', 'clouds', 16, {
    cloud: 0.98,
    rain: 0.18,
    storm: 0.55,
    wind: 34,
    note: 'Towering dark bases with a little distant thunder.',
  }),
  theme('sunset-clouds', 'Sunset clouds', 'clouds', 1.6, {
    cloud: 0.5,
    wind: 14,
    note: 'Low sun catching the underside of the cloud bank.',
  }),
  theme('sunrise-clouds', 'Sunrise clouds', 'clouds', 1.6, {
    morning: true,
    cloud: 0.46,
    wind: 10,
    note: 'First light on a soft, thin morning cloud deck.',
  }),
  theme('night-clouds', 'Night clouds', 'clouds', -18, {
    cloud: 0.6,
    wind: 16,
    note: 'Clouds drifting across a dark, starless sky.',
  }),
  theme('moonlit-clouds', 'Moonlit clouds', 'clouds', -20, {
    cloud: 0.3,
    wind: 8,
    forceMoon: true,
    note: 'Moonlight silvering the edges of passing cloud.',
  }),

  /* ---------------- rain ---------------- */
  theme('light-rain', 'Light rain', 'rain', 26, {
    cloud: 0.8,
    rain: 0.22,
    wind: 12,
    note: 'A fine drizzle that barely dims the day.',
  }),
  theme('moderate-rain', 'Moderate rain', 'rain', 24, {
    cloud: 0.92,
    rain: 0.5,
    wind: 18,
    note: 'Steady rain with a properly grey sky.',
  }),
  theme('heavy-rain', 'Heavy rain', 'rain', 20, {
    cloud: 0.99,
    rain: 0.9,
    wind: 28,
    note: 'A full downpour, close and loud against the glass.',
  }),
  theme('rain-showers', 'Rain showers', 'rain', 30, {
    cloud: 0.68,
    rain: 0.4,
    wind: 32,
    note: 'Passing showers with brighter sky between them.',
  }),
  theme('rainy-afternoon', 'Rainy afternoon', 'rain', 24, {
    cloud: 0.86,
    rain: 0.35,
    wind: 16,
    note: 'Soft afternoon rain and low, even light.',
  }),
  theme('rainy-evening', 'Rainy evening', 'rain', 2, {
    cloud: 0.9,
    rain: 0.48,
    wind: 18,
    note: 'Warm dusk light dissolving into rain.',
  }),
  theme('rainy-night', 'Rainy night', 'rain', -18, {
    cloud: 0.94,
    rain: 0.42,
    wind: 20,
    note: 'Dark, wet air with rain caught in the streetlight.',
  }),
  theme('rain-on-window', 'Rain on window', 'rain', 3, {
    cloud: 0.9,
    rain: 0.55,
    wind: 14,
    glass: true,
    note: 'Rain beading on glass, with the view softened behind it.',
  }),

  /* ---------------- snow ---------------- */
  theme('light-snow', 'Light snowfall', 'snow', 8, {
    cloud: 0.82,
    snow: 0.2,
    wind: 10,
    note: 'Sparse flakes drifting down through cold air.',
  }),
  theme('moderate-snow', 'Moderate snowfall', 'snow', 10, {
    cloud: 0.9,
    snow: 0.48,
    wind: 14,
    note: 'A steady fall with a pale, snow-lit sky.',
  }),
  theme('heavy-snow', 'Heavy snowfall', 'snow', 4, {
    cloud: 1,
    snow: 0.85,
    wind: 18,
    note: 'Thick flakes and a white veil over everything.',
  }),
  theme('snow-showers', 'Snow showers', 'snow', 12, {
    cloud: 0.7,
    snow: 0.35,
    wind: 26,
    note: 'Quick, wind-blown showers between brighter gaps.',
  }),
  theme('snowy-winter-day', 'Snowy winter day', 'snow', 14, {
    cloud: 0.76,
    snow: 0.1,
    snowDepth: 0.12,
    wind: 8,
    note: 'Snow lying on the ground with a few lazy flurries.',
  }),
  theme('snowy-evening', 'Snowy evening', 'snow', 1.5, {
    cloud: 0.82,
    snow: 0.3,
    snowDepth: 0.1,
    wind: 10,
    note: 'Blue dusk, snow on the ridge, flakes in the light.',
  }),
  theme('snowy-night', 'Snowy night', 'snow', -16, {
    cloud: 0.85,
    snow: 0.28,
    snowDepth: 0.1,
    wind: 12,
    note: 'Quiet night snow under a deep blue sky.',
  }),
  theme('snowstorm', 'Snowstorm', 'snow', 6, {
    cloud: 1,
    snow: 1,
    wind: 55,
    note: 'Driving snow and almost no horizon left.',
  }),

  /* ---------------- thunderstorms ---------------- */
  theme('thunderstorm', 'Thunderstorm', 'storm', 20, {
    cloud: 0.96,
    rain: 0.55,
    storm: 0.65,
    wind: 26,
    note: 'Dark cloud bases, steady rain and rolling thunder.',
  }),
  theme('distant-thunderstorm', 'Distant thunderstorm', 'storm', 18, {
    cloud: 0.8,
    rain: 0.18,
    storm: 0.5,
    wind: 24,
    note: 'A storm on the horizon with soft, far-off thunder.',
  }),
  theme('dark-storm-clouds', 'Dark storm clouds', 'storm', 16, {
    cloud: 1,
    rain: 0.7,
    wind: 30,
    note: 'Heavy black cloud bases without any lightning.',
  }),
  theme('heavy-thunderstorm', 'Heavy thunderstorm', 'storm', 18, {
    cloud: 1,
    rain: 0.8,
    storm: 0.85,
    wind: 34,
    note: 'Torrential rain, strong gusts and regular thunder.',
  }),
  theme('lightning-storm', 'Lightning storm', 'storm', -14, {
    cloud: 1,
    rain: 0.25,
    storm: 1,
    wind: 30,
    note: 'A night storm lit by occasional, distant flashes.',
  }),
  theme('rain-with-lightning', 'Rain with lightning', 'storm', 4, {
    cloud: 0.97,
    rain: 0.7,
    storm: 0.8,
    wind: 36,
    note: 'Warm evening rain with lightning inside the cloud.',
  }),
  theme('dramatic-storm', 'Dramatic storm atmosphere', 'storm', 2, {
    cloud: 1,
    rain: 0.5,
    storm: 0.7,
    wind: 44,
    note: 'A low, bruised sky and hard wind-driven rain.',
  }),

  /* ---------------- wind ---------------- */
  theme('gentle-breeze', 'Gentle breeze', 'wind', 30, {
    cloud: 0.28,
    wind: 12,
    note: 'Small clouds moving slowly through a clear sky.',
  }),
  theme('windy-cloudy-sky', 'Wind-driven clouds', 'wind', 22, {
    cloud: 0.6,
    wind: 46,
    note: 'Broken cloud crossing fast under a stiff wind.',
  }),
  theme('strong-wind', 'Strong wind', 'wind', 18, {
    cloud: 0.7,
    wind: 70,
    note: 'Clouds torn along by a hard, steady gale.',
  }),
  theme('wind-driven-rain', 'Wind-driven rain', 'wind', 16, {
    cloud: 0.92,
    rain: 0.55,
    wind: 62,
    windDir: 200,
    note: 'Rain travelling almost sideways in the gusts.',
  }),
  theme('wind-driven-snow', 'Wind-driven snowfall', 'wind', 6, {
    cloud: 0.95,
    snow: 0.6,
    wind: 58,
    note: 'Fine snow lifted and carried across the card.',
  }),
  theme('drifting-clouds', 'Atmospheric drifting clouds', 'wind', 4, {
    cloud: 0.45,
    wind: 34,
    note: 'Long evening cloud drifting through low light.',
  }),

  /* ---------------- clear sky ---------------- */
  theme('clear-day', 'Clear blue sky', 'clear', 40, {
    cloud: 0.02,
    note: 'Open blue and hard, clean sunlight.',
  }),
  theme('golden-sunrise', 'Golden sunrise', 'clear', 1.2, {
    morning: true,
    cloud: 0.05,
    note: 'A clear sunrise at the real sunrise angle.',
  }),
  theme('golden-sunset', 'Golden sunset', 'clear', 1.2, {
    cloud: 0.07,
    note: 'A clear sunset with warm light along the ridge.',
  }),
  theme('blue-hour', 'Blue-hour sky', 'clear', -5, {
    cloud: 0.12,
    note: 'The brief cool light just after the sun has gone.',
  }),

  /* ---------------- night sky ---------------- */
  theme('clear-starry-night', 'Starry night', 'night', -28, {
    cloud: 0.04,
    note: 'A clean, dark sky with the full star field.',
  }),
  theme('moonlit-night', 'Moonlit night', 'night', -24, {
    cloud: 0.07,
    forceMoon: true,
    note: 'A bright moon and cool light across the ridge.',
  }),
  theme('deep-midnight', 'Deep midnight sky', 'night', -48, {
    cloud: 0.02,
    note: 'The darkest sky of the night, with no glow left.',
  }),
  theme('galaxy-night', 'Galaxy / Milky Way', 'night', -36, {
    cloud: 0.02,
    galaxy: 0.95,
    note: 'A long-exposure Milky Way above the ridge.',
  }),

  /* ---------------- campfire ---------------- */
  theme('cozy-campfire', 'Fire on Woods — Cozy campfire', 'campfire', -22, {
    cloud: 0.18,
    wind: 6,
    campfire: { variant: 'cozy' },
    note: 'A small fire, wooden logs and quiet night air.',
  }),
  theme('forest-campfire', 'Forest campfire', 'campfire', -28, {
    cloud: 0.1,
    wind: 5,
    campfire: { variant: 'forest' },
    note: 'Deep pine woods and a single warm clearing.',
  }),
  theme('rainy-campfire', 'Rainy campfire', 'campfire', -18, {
    cloud: 0.86,
    rain: 0.38,
    wind: 9,
    campfire: { variant: 'rain' },
    note: 'Rain hissing just beyond the edge of the firelight.',
  }),
  theme('winter-campfire', 'Snowy campfire', 'campfire', -26, {
    cloud: 0.3,
    snowDepth: 0.14,
    wind: 4,
    campfire: { variant: 'winter' },
    note: 'Cold, still air and snow on the ground around the fire.',
  }),
  theme('snowy-forest-campfire', 'Snowy forest campfire', 'campfire', -20, {
    cloud: 0.8,
    snow: 0.35,
    snowDepth: 0.12,
    wind: 7,
    campfire: { variant: 'snowy' },
    note: 'Gentle snowfall drifting through warm firelight.',
  }),
]

export const THEME_IDS = THEMES.map((item) => item.id)

const BY_ID = new Map(THEMES.map((item) => [item.id, item]))

export function themeById(id) {
  return BY_ID.get(id) || null
}

/** The applied manual theme, or null when the hero is following live weather. */
export function resolveTheme(sky = {}) {
  if (sky?.themeMode !== 'manual') return null
  return themeById(sky.themeId)
}

/**
 * The theme as normalized conditions — the same shape weather.js returns, so
 * every existing layer (rain, snow, lightning, wind, cloud, ridge snow) works
 * without knowing where the values came from.
 */
export function themeConditions(scene) {
  if (!scene) return null
  const snowing = (scene.snow || 0) > 0
  const raining = (scene.rain || 0) > 0
  const group =
    (scene.storm || 0) >= 0.3
      ? 'storm'
      : snowing && raining
        ? 'sleet'
        : snowing
          ? 'snow'
          : raining
            ? 'rain'
            : (scene.cloud || 0) >= 0.9
              ? 'overcast'
              : (scene.cloud || 0) >= 0.42
                ? 'partly'
                : 'clear'

  return {
    code: null,
    label: scene.name,
    group,
    thunder: (scene.storm || 0) >= 0.3,
    temperature: null,
    apparent: null,
    humidity: null,
    cloudCover: clamp(scene.cloud ?? 0, 0, 1),
    precip: +((scene.rain || 0) * 9).toFixed(2),
    rainLevel: clamp(scene.rain || 0, 0, 1),
    snowLevel: clamp(scene.snow || 0, 0, 1),
    snow: snowing,
    sleet: snowing && raining,
    snowDepth: scene.snowDepth ?? (snowing ? 0.03 + (scene.snow || 0) * 0.09 : 0),
    windSpeed: scene.wind ?? 12,
    windDir: scene.windDir ?? 250,
    isDay: null,
    sunrise: null,
    sunset: null,
    observedAt: null,
    timezone: null,
    source: 'Theme',
    simulated: false,
    theme: true,
  }
}

/**
 * The clock time the theme is painted at: the minute whose real sun altitude is
 * closest to the scene's target. The palette, sun position and moon phase then
 * come from the same astronomy as live mode, just pinned to that moment.
 */
export function themeDate(now, coords, scene) {
  if (!scene) return now
  const minute = minuteForAltitude(now, coords, scene.altitude, scene.morning)
  const at = new Date(now)
  at.setHours(0, 0, 0, 0)
  at.setMinutes(Math.round(minute) % 1440)
  return at
}

/** Small colour sample for the selector thumbnails. */
export function themePreview(scene) {
  if (!scene) return null
  const at = themeDate(new Date(), null, scene)
  const sky = getSky(at, null, null, { conditions: themeConditions(scene), sunMoon: false })
  return {
    top: sky.palette.top,
    mid: sky.palette.mid,
    low: sky.palette.low,
    horizon: sky.palette.horizon,
    glow: sky.palette.glow,
    stars: sky.palette.stars,
    clouds: sky.cloudOpacity,
  }
}
