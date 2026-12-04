// Sky state for the hero: a full-bleed living sky that follows the real local
// clock. Sun height comes from actual solar geometry (declination + hour
// angle); the palette is keyed to the sun's altitude, so sunrise, golden hour,
// twilight and night slide into each other all year round. Sunrise/sunset use
// the visitor's location when the browser already allows it.

import { NIGHT_OWL_WINDOW } from '../data.js'

const CACHE_KEY = 'topper.geo.v1'
const DAY_MINUTES = 1440
const RAD = Math.PI / 180
const SYNODIC_MONTH = 29.530588853
const NEW_MOON_REFERENCE = Date.UTC(2000, 0, 6, 18, 14) // a known new moon

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

/* ---------------- location + solar geometry ---------------- */

function dayOfYear(date) {
  const start = new Date(date.getFullYear(), 0, 0)
  return Math.floor((date - start) / 86400000)
}

function timeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch (error) {
    return ''
  }
}

/** Coordinates cached from an earlier visit; dropped if the timezone changed. */
export function loadCoords() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const saved = JSON.parse(raw)
    if (typeof saved?.lat !== 'number' || typeof saved?.lon !== 'number') return null
    if (saved.tz !== timeZone()) return null
    return saved
  } catch (error) {
    return null
  }
}

export function saveCoords(lat, lon) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ lat, lon, tz: timeZone() }))
  } catch (error) {
    /* storage may be unavailable */
  }
}

/**
 * Where the sun is right now, in local clock minutes. Without a stored
 * location we fall back to the timezone's own meridian and a mid-northern
 * latitude, which keeps noon at 12:00 and still gives a seasonal day length.
 */
export function solarGeometry(date = new Date(), coords = null) {
  const lat = typeof coords?.lat === 'number' ? coords.lat : 25
  const lon = typeof coords?.lon === 'number' ? coords.lon : -date.getTimezoneOffset() / 4
  const minutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60

  // Axial tilt for the day, then the sun's angle above the horizon.
  const declination = -23.44 * Math.cos((2 * Math.PI * (dayOfYear(date) + 10)) / 365)
  const solarMinutes = minutes + date.getTimezoneOffset() + lon * 4
  const hourAngle = (solarMinutes / 4 - 180) * RAD
  const sinLat = Math.sin(lat * RAD)
  const cosLat = Math.cos(lat * RAD)
  const sinDecl = Math.sin(declination * RAD)
  const cosDecl = Math.cos(declination * RAD)
  const sinAltitude = sinLat * sinDecl + cosLat * cosDecl * Math.cos(hourAngle)
  const altitude = Math.asin(clamp(sinAltitude, -1, 1)) / RAD
  // Compass bearing of the sun (0 = north, 90 = east), from the same hour angle.
  const azimuth =
    (((Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * sinLat - Math.tan(declination * RAD) * cosLat) / RAD + 180) % 360) + 360) % 360

  const noon =
    (((720 - date.getTimezoneOffset() - lon * 4) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES
  const cosHour = (Math.sin(-0.833 * RAD) - sinLat * sinDecl) / (cosLat * cosDecl)

  let sunrise
  let sunset
  let polar = null
  if (cosHour <= -1) {
    sunrise = 0
    sunset = DAY_MINUTES
    polar = 'day'
  } else if (cosHour >= 1) {
    sunrise = noon
    sunset = noon
    polar = 'night'
  } else {
    const half = (Math.acos(clamp(cosHour, -1, 1)) / RAD) * 4
    sunrise = (noon - half + DAY_MINUTES) % DAY_MINUTES
    sunset = (noon + half) % DAY_MINUTES
  }

  return {
    minutes,
    lat,
    lon,
    declination,
    altitude,
    azimuth,
    sunrise,
    sunset,
    noon,
    polar,
    maxAltitude: 90 - Math.abs(lat - declination),
  }
}

/** Local clock minutes of sunrise and sunset, for callers that want them. */
export function solarTimes(date = new Date(), coords = null) {
  const geo = solarGeometry(date, coords)
  return {
    sunrise: geo.sunrise,
    sunset: geo.sunset,
    sunriseAltitude: -0.833,
    source: coords ? 'location' : 'clock',
  }
}

/**
 * The clock minute whose real sun altitude is closest to `target`, for the
 * decorative theme scenes. A theme asks for an altitude (a golden low sun, a
 * deep midnight) rather than a fixed hour, so it is painted at the correct
 * angle for the visitor's latitude and season. `morning` restricts the search
 * to before solar noon, which is what separates sunrise from sunset themes.
 * Where a season never reaches the target — polar day or night — the closest
 * minute of the day is used, so the palette stays the brightest or darkest the
 * place actually has.
 */
export function minuteForAltitude(date = new Date(), coords = null, target = 30, morning = false) {
  const noon = solarGeometry(date, coords).noon
  let best = noon
  let bestGap = Infinity

  const probe = new Date(date)
  const test = (minute) => {
    probe.setHours(0, 0, 0, 0)
    probe.setMinutes(minute)
    const gap = Math.abs(solarGeometry(probe, coords).altitude - target)
    if (gap < bestGap) {
      bestGap = gap
      best = minute
    }
  }

  if (morning) {
    for (let minute = 0; minute <= noon; minute += 5) test(minute)
  } else {
    for (let minute = Math.ceil(noon); minute < 1440; minute += 5) test(minute)
  }
  for (let offset = -5; offset <= 5; offset += 1) {
    const minute = best + offset
    if (minute >= 0 && minute < 1440) test(minute)
  }

  return ((best % 1440) + 1440) % 1440
}

/* ---------------- moon ---------------- */

const PHASE_NAMES = [
  [0.02, 'New moon'],
  [0.23, 'Waxing crescent'],
  [0.27, 'First quarter'],
  [0.48, 'Waxing gibbous'],
  [0.52, 'Full moon'],
  [0.73, 'Waning gibbous'],
  [0.77, 'Last quarter'],
  [0.98, 'Waning crescent'],
]

function phaseName(phase) {
  for (const [end, name] of PHASE_NAMES) if (phase < end) return name
  return 'New moon'
}

/** Synodic phase, illuminated fraction and whether the lit limb is growing. */
export function moonPhase(date = new Date()) {
  const days = (date.getTime() - NEW_MOON_REFERENCE) / 86400000
  const phase = (((days / SYNODIC_MONTH) % 1) + 1) % 1
  const illum = (1 - Math.cos(2 * Math.PI * phase)) / 2
  return {
    phase,
    illum,
    waxing: phase < 0.5,
    name: phaseName(phase),
  }
}

/**
 * Where the moon actually is, from a truncated Meeus lunar theory: mean
 * longitude, anomaly and latitude, then equatorial coordinates and the local
 * hour angle. Good to a fraction of a degree — enough to know whether the moon
 * is above the horizon and where it sits in the sky, so the hero never forces a
 * moon that has already set.
 */
export function moonPosition(date = new Date(), coords = null) {
  const days = date.getTime() / 86400000 + 2440587.5 - 2451545.0
  const L = 218.316 + 13.176396 * days
  const M = (134.963 + 13.064993 * days) * RAD
  const F = (93.272 + 13.22935 * days) * RAD
  const lambda = (L + 6.289 * Math.sin(M)) * RAD
  const beta = 5.128 * Math.sin(F) * RAD
  const eps = (23.439 - 0.0000004 * days) * RAD

  const ra = Math.atan2(
    Math.sin(lambda) * Math.cos(eps) - Math.tan(beta) * Math.sin(eps),
    Math.cos(lambda)
  )
  const dec = Math.asin(
    clamp(Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lambda), -1, 1)
  )

  const gmst = (((280.46061837 + 360.98564736629 * days) % 360) + 360) % 360
  const lat = typeof coords?.lat === 'number' ? coords.lat : 25
  const lon = typeof coords?.lon === 'number' ? coords.lon : -date.getTimezoneOffset() / 4
  const hourAngle = (gmst + lon) * RAD - ra

  const sinLat = Math.sin(lat * RAD)
  const cosLat = Math.cos(lat * RAD)
  const sinAltitude = sinLat * Math.sin(dec) + cosLat * Math.cos(dec) * Math.cos(hourAngle)
  const altitude = Math.asin(clamp(sinAltitude, -1, 1)) / RAD
  const azimuth =
    (((Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * sinLat - Math.tan(dec) * cosLat
    ) /
      RAD +
      180) %
      360) +
      360) %
    360

  return { altitude, azimuth, ra: ra / RAD, dec: dec / RAD }
}

/* ---------------- palettes by solar altitude ---------------- */

const stop = (at, overrides) => ({
  top: '#04070f',
  mid: '#071026',
  low: '#0d1b36',
  horizon: '#122445',
  glow: '#9fb8ee',
  cloudA: '#93a6cc',
  cloudB: '#4a5a7c',
  stars: 0,
  clouds: 0.4,
  haze: 0.4,
  light: 0.6,
  rays: 0,
  ...overrides,
  at,
})

// A clear night, shared by both directions of the day.
const NIGHT = {
  top: '#02040c',
  mid: '#050b1a',
  low: '#081428',
  horizon: '#0b1a33',
  glow: '#9fb8ee',
  cloudA: '#93a6cc',
  cloudB: '#4a5a7c',
  stars: 1,
  clouds: 0.1,
  haze: 0.22,
  light: 0.1,
  rays: 0,
}

// Morning: cool blue overhead, peach and gold gathering at the horizon.
const DAWN = [
  stop(-90, NIGHT),
  stop(-24, {
    top: '#030711',
    mid: '#060e22',
    low: '#0a1830',
    horizon: '#10213c',
    glow: '#a6bdf0',
    stars: 0.95,
    clouds: 0.1,
    haze: 0.24,
    light: 0.14,
  }),
  stop(-13, {
    top: '#050c1e',
    mid: '#0e1a38',
    low: '#33294e',
    horizon: '#4a3b5e',
    glow: '#d8b4c4',
    stars: 0.7,
    clouds: 0.18,
    haze: 0.34,
    light: 0.2,
    cloudA: '#a8b4d6',
    cloudB: '#565f86',
  }),
  stop(-7, {
    top: '#081227',
    mid: '#182445',
    low: '#6b4048',
    horizon: '#b8664c',
    glow: '#ffb08a',
    stars: 0.3,
    clouds: 0.34,
    haze: 0.46,
    light: 0.3,
    rays: 0.05,
    cloudA: '#e8b9a6',
    cloudB: '#6a4a63',
  }),
  stop(-3, {
    top: '#0f1c38',
    mid: '#3b3350',
    low: '#a1584c',
    horizon: '#e08a52',
    glow: '#ffab74',
    stars: 0.08,
    clouds: 0.46,
    haze: 0.6,
    light: 0.42,
    rays: 0.16,
    cloudA: '#ffc9a8',
    cloudB: '#7d4f5e',
  }),
  stop(0, {
    top: '#16294a',
    mid: '#4a3b54',
    low: '#c07a52',
    horizon: '#f0a458',
    glow: '#ffc084',
    stars: 0,
    clouds: 0.5,
    haze: 0.64,
    light: 0.56,
    rays: 0.2,
    cloudA: '#ffd8b2',
    cloudB: '#8b5a5f',
  }),
  stop(5, {
    top: '#1d3f68',
    mid: '#4f5c80',
    low: '#c08a68',
    horizon: '#f3b173',
    glow: '#ffcf98',
    clouds: 0.52,
    haze: 0.56,
    light: 0.68,
    rays: 0.13,
    cloudA: '#ffe2c2',
    cloudB: '#8f6a72',
  }),
  stop(12, {
    top: '#1e5490',
    mid: '#417cb4',
    low: '#8ab6d4',
    horizon: '#b9d6e4',
    glow: '#ffe6bd',
    clouds: 0.52,
    haze: 0.46,
    light: 0.82,
    rays: 0.05,
    cloudA: '#fff2de',
    cloudB: '#9aa4ac',
  }),
  stop(20, {
    top: '#1b58a0',
    mid: '#3d80c2',
    low: '#83b9da',
    horizon: '#b0d2e5',
    glow: '#fff3d5',
    clouds: 0.56,
    haze: 0.4,
    light: 0.92,
    cloudA: '#ffffff',
    cloudB: '#aec1cb',
  }),
  stop(34, {
    top: '#1a5599',
    mid: '#3a7dbe',
    low: '#7fb7d9',
    horizon: '#acd0e4',
    glow: '#fff9e6',
    clouds: 0.6,
    haze: 0.34,
    light: 1,
    cloudA: '#ffffff',
    cloudB: '#b6c9d4',
  }),
  stop(90, {
    top: '#1a559c',
    mid: '#387cbd',
    low: '#7db6d8',
    horizon: '#aacfe3',
    glow: '#fffcf0',
    clouds: 0.55,
    haze: 0.3,
    light: 1,
    cloudA: '#ffffff',
    cloudB: '#b9ccd8',
  }),
]

// Evening: the same heights, but the low sun burns orange, rose and violet.
const DUSK = [
  stop(-90, NIGHT),
  stop(-24, {
    top: '#030711',
    mid: '#070e21',
    low: '#0b1831',
    horizon: '#11203c',
    glow: '#a9bff2',
    stars: 0.96,
    clouds: 0.1,
    haze: 0.24,
    light: 0.12,
  }),
  stop(-13, {
    top: '#070d20',
    mid: '#171a3c',
    low: '#3d2a4c',
    horizon: '#6e4257',
    glow: '#e0a6c8',
    stars: 0.72,
    clouds: 0.17,
    haze: 0.36,
    light: 0.24,
    cloudA: '#bdabd8',
    cloudB: '#5a5474',
  }),
  stop(-7, {
    top: '#0b1430',
    mid: '#3a2a48',
    low: '#8a4749',
    horizon: '#c86450',
    glow: '#ff9678',
    stars: 0.28,
    clouds: 0.3,
    haze: 0.55,
    light: 0.34,
    rays: 0.14,
    cloudA: '#efb49c',
    cloudB: '#70465c',
  }),
  stop(-3, {
    top: '#151c40',
    mid: '#4b3250',
    low: '#c25c48',
    horizon: '#ef8048',
    glow: '#ff9a66',
    stars: 0.09,
    clouds: 0.46,
    haze: 0.62,
    light: 0.44,
    rays: 0.26,
    cloudA: '#ffc6a0',
    cloudB: '#824957',
  }),
  stop(0, {
    top: '#1d2a4d',
    mid: '#583754',
    low: '#c8634a',
    horizon: '#ef7d4b',
    glow: '#ffa05f',
    clouds: 0.52,
    haze: 0.64,
    light: 0.5,
    rays: 0.28,
    cloudA: '#ffd0a6',
    cloudB: '#87495b',
  }),
  stop(5, {
    top: '#243257',
    mid: '#6c4058',
    low: '#cd7352',
    horizon: '#f69a5f',
    glow: '#ffb57a',
    clouds: 0.54,
    haze: 0.58,
    light: 0.62,
    rays: 0.2,
    cloudA: '#ffddbc',
    cloudB: '#8f5a69',
  }),
  stop(12, {
    top: '#2b4b78',
    mid: '#6d8299',
    low: '#d3b49c',
    horizon: '#f5d3a8',
    glow: '#ffdcae',
    clouds: 0.52,
    haze: 0.5,
    light: 0.76,
    rays: 0.08,
    cloudA: '#fff1e0',
    cloudB: '#a08c98',
  }),
  // Above the warm band both halves of the day converge on the same sky.
  ...DAWN.slice(-3),
]

const NUMERIC = ['stars', 'clouds', 'haze', 'light', 'rays']
const COLORS = ['top', 'mid', 'low', 'horizon', 'glow', 'cloudA', 'cloudB']

function rgbOf(hex) {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mixHex(a, b, t) {
  const from = rgbOf(a)
  const to = rgbOf(b)
  const value = from.map((channel, i) =>
    Math.round(channel + (to[i] - channel) * t)
      .toString(16)
      .padStart(2, '0')
  )
  return `#${value.join('')}`
}

function paletteAt(stops, altitude) {
  let index = 0
  while (index < stops.length - 2 && stops[index + 1].at <= altitude) index += 1
  const from = stops[index]
  const to = stops[index + 1]
  const t = clamp((altitude - from.at) / Math.max(0.001, to.at - from.at), 0, 1)

  const palette = {}
  for (const key of COLORS) palette[key] = mixHex(from[key], to[key], t)
  for (const key of NUMERIC) {
    palette[key] = +(from[key] + (to[key] - from[key]) * t).toFixed(3)
  }
  palette.glowRgb = rgbOf(palette.glow).join(' ')
  return palette
}

/* ---------------- weather shaping ----------------

   The palette above is the sky the place would have if it were clear. Real
   conditions then reshape it: cloud cover desaturates and greys the blue,
   precipitation darkens it further, a thunderstorm pushes it towards navy, and
   stars only survive where the clouds and rain actually leave a gap. */

/** How much of the night sky the weather lets through (0..1). */
export function skyClarity(conditions) {
  if (!conditions) return 1
  const cloud = clamp(conditions.cloudCover ?? 0, 0, 1)
  const wet = clamp(conditions.rainLevel ?? 0, 0, 1)
  const snow = clamp(conditions.snowLevel ?? 0, 0, 1)
  const fog = conditions.group === 'fog' ? 0.32 : 1
  return clamp(
    (1 - Math.pow(cloud, 1.3)) * (1 - 0.55 * wet) * (1 - 0.65 * snow) * fog,
    0,
    1
  )
}

function conditionShape(conditions, altitude) {
  const cloudCover = clamp(conditions.cloudCover ?? 0, 0, 1)
  const wet = clamp(conditions.rainLevel ?? 0, 0, 1)
  const snow = clamp(conditions.snowLevel ?? 0, 0, 1)
  const foggy = conditions.group === 'fog'
  const storm = conditions.thunder ? 1 : wet > 0.62 ? 0.45 : 0
  const night = altitude < -4
  const cover = clamp((cloudCover - 0.08) / 0.92, 0, 1)
  const heavy = clamp(wet * 0.55 + storm * 0.45 + snow * 0.4, 0, 1)
  // Grey the sky only once cover is genuinely high: a 40% cloudy day keeps its
  // blue, while an overcast deck closes it completely.
  const weight = clamp(
    Math.pow(cover, 1.6) * 0.9 + wet * 0.14 + snow * 0.2 + storm * 0.12 + (foggy ? 0.08 : 0),
    0,
    0.96
  )

  const target = night
    ? {
        top: mixHex('#04070f', '#02040a', heavy),
        mid: mixHex('#081020', '#04080f', heavy),
        low: '#0a121d',
        horizon: '#101823',
        glow: mixHex('#93a3ba', '#6b7a90', heavy),
        cloudA: mixHex('#6d7a89', '#4a5563', heavy),
        cloudB: mixHex('#37414f', '#202834', heavy),
      }
    : {
        top: mixHex('#71818f', '#3a4553', heavy),
        mid: mixHex('#7f8a96', '#4d5865', heavy),
        low: mixHex('#8d969e', '#616b76', heavy),
        horizon: mixHex('#9aa1a7', '#727b84', heavy),
        glow: mixHex('#e7ecef', '#9fabb8', heavy),
        cloudA: mixHex('#d2d7db', '#8b96a2', heavy),
        cloudB: mixHex('#7e8a96', '#3a4450', heavy),
      }

  // Snow does not just grey the sky, it makes it cold: a snowing or snowy day
  // shifts the palette towards blue-white, and a snowy night towards a dark
  // blue that still reads as winter rather than plain overcast.
  if (snow > 0) {
    const cold = night
      ? {
          top: '#050a14',
          mid: '#0a1220',
          low: '#111c2b',
          horizon: '#1a2838',
          glow: '#b9cbe0',
          cloudA: '#8494a6',
          cloudB: '#48566a',
        }
      : {
          top: '#7d8b9c',
          mid: '#8b98a8',
          low: '#9aa6b4',
          horizon: '#b3bec9',
          glow: '#eef4fa',
          cloudA: '#e2e9f1',
          cloudB: '#8e9bab',
        }
    for (const key of COLORS) target[key] = mixHex(target[key], cold[key], snow * 0.7)
  }

  return { cover, wet, snow, heavy, foggy, night, storm, weight, target }
}

/* ---------------- the scene ---------------- */

const LABELS = {
  sunrise: 'Sunrise',
  day: 'Daylight',
  sunset: 'Sunset',
  night: 'Night',
}

function phaseOf(altitude, arc, minutes, noon) {
  if (altitude < -10) return 'night'
  if (altitude < -0.8) return minutes >= noon ? 'dusk' : 'dawn'
  if (arc < 0.1) return 'dawn'
  if (arc < 0.34) return 'morning'
  if (arc < 0.62) return 'midday'
  if (arc < 0.88) return 'afternoon'
  return 'evening'
}

/**
 * What is in the sky now: the visible body, its real place in the banner
 * (percent of width and height), the sky palette, the lunar phase and the
 * weather-driven layers. `options.conditions` is a normalized reading from
 * src/utils/weather.js (or a labelled simulation); without it the sky is the
 * clear astronomical sky for the time and place.
 */
export function getSky(date = new Date(), coords = null, owlWindow = NIGHT_OWL_WINDOW, options = {}) {
  const {
    conditions = null,
    sunMoon = true,
    galaxy: galaxyEnabled = true,
    galaxyTheme = false,
  } = options

  const geo = solarGeometry(date, coords)
  const { minutes, sunrise, sunset, noon, altitude } = geo
  const daylight = Math.max(1, sunset - sunrise)
  const arc = clamp((minutes - sunrise) / daylight, 0, 1)
  const descending = minutes >= noon
  const palette = paletteAt(descending ? DUSK : DAWN, altitude)
  const moon = moonPhase(date)
  const lunar = moonPosition(date, coords)
  const weather = conditions ? conditionShape(conditions, altitude) : null
  const clarity = skyClarity(conditions)

  // Winter: density follows the reported snowfall rate, the veil is what heavy
  // snow does to visibility, and snow already lying on the ground keeps the
  // landscape white after the fall has stopped.
  const snowAmount = clamp(conditions?.snowLevel ?? 0, 0, 1)
  const snow = +snowAmount.toFixed(3)
  const snowVeil = +(Math.pow(snowAmount, 1.3) * 0.8).toFixed(3)
  const snowCover = +clamp((conditions?.snowDepth ?? 0) / 0.12, 0, 1).toFixed(3)

  // The disc is only in the sky while it is at or above the horizon: it fades
  // out over the last few degrees of sunset and is gone by the time civil
  // twilight ends, rather than hanging below the ridge as a glowing dot.
  let sunOpacity = clamp((altitude + 3) / 5, 0, 1)
  if (weather) {
    // A thick deck does not just dim the disc, it removes it: only a diffuse
    // bright patch is left, which is what the cloud layer draws.
    sunOpacity *= Math.pow(1 - weather.cover, 1.8) * (1 - 0.2 * weather.wet)
    if (weather.foggy) sunOpacity *= 0.45
  }

  // A moon below the horizon is simply not in the sky. Above it, the real
  // azimuth places it and its altitude lifts it; cloud cover then hides it the
  // way it would hide the real thing.
  const moonUp = lunar.altitude > 0.4 && altitude < -1
  let moonOpacity = moonUp
    ? clamp(lunar.altitude / 5, 0, 1) *
      (0.12 + 0.88 * moon.illum) *
      (1 - 0.9 * (weather?.cover ?? 0)) *
      (1 - 0.3 * (weather?.wet ?? 0))
    : 0

  if (!sunMoon) {
    sunOpacity = 0
    moonOpacity = 0
  }

  // Height within the arc, scaled to the highest this day's sun actually gets.
  // The disc travels the open right side of the banner so it never parks over
  // the heading, but the sweep is wide enough to read as a real transit.
  const lift = clamp(altitude / Math.max(8, geo.maxAltitude), 0, 1)
  const sun = {
    x: +(58 + arc * 32).toFixed(2),
    y: +(84 - Math.pow(lift, 0.9) * 52).toFixed(2),
    opacity: +sunOpacity.toFixed(2),
    // a low sun looks slightly larger and hazier through the atmosphere
    scale: +(1 + 0.08 * (1 - clamp(altitude / 25, 0, 1))).toFixed(3),
    glow: +((0.5 + 0.5 * clamp(altitude / 28, 0, 1)) * (1 - 0.75 * (weather?.cover ?? 0))).toFixed(3),
  }

  const moonX = 46 + (lunar.azimuth / 360) * 38
  const moonY = 84 - clamp(lunar.altitude / 55, 0, 1) * 52

  // Warm scattering near the horizon: strongest at sunrise and sunset, and
  // quickly swallowed once cloud cover builds.
  const warm = +(clamp((7 - altitude) / 14, 0, 1) * (1 - 0.85 * (weather?.cover ?? 0))).toFixed(
    3
  )

  // The galaxy is timed by the timetable's own night-owl rows (NIGHT_OWL_WINDOW
  // in data.js), never by a separate hardcoded schedule. It also needs a
  // genuinely dark, genuinely clear sky: heavy cloud, rain or a bright moon
  // take priority, because the real sky is what the hero is showing. The
  // decorative theme is the one exception, and the UI labels it as a theme.
  const planMinute = minutes < 6 * 60 ? minutes + DAY_MINUTES : minutes
  const night = owlWindow
  const dark = clamp((-altitude - 7) / 9, 0, 1)
  let galaxy = 0
  if (galaxyEnabled && dark > 0) {
    if (galaxyTheme) {
      galaxy = dark * (0.72 + 0.2 * clarity)
    } else {
      const clearEnough = clamp((clarity - 0.32) / 0.55, 0, 1)
      if (night) {
        const rise = clamp((planMinute - (night.deep - 20)) / 20, 0, 1)
        const fall = clamp((night.end - planMinute) / 25, 0, 1)
        const moonWash = moonUp ? 1 - 0.55 * moon.illum : 1
        galaxy = dark * Math.min(rise, fall) * clearEnough * moonWash
      }
      // Every night the moon leads the sky until 1 AM; from 1 AM the galaxy
      // takes over until dawn (`dark` fades it as the sky brightens). It rises
      // over the 20 minutes before 1 AM. Real cloud or rain still hide it; a
      // bright moon only dims it a little.
      const midnightRise = clamp((planMinute - (DAY_MINUTES + 60 - 20)) / 20, 0, 1)
      if (midnightRise > 0) {
        const moonWash = moonUp ? 1 - 0.2 * moon.illum : 1
        galaxy = Math.max(galaxy, dark * midnightRise * clearEnough * moonWash)
      }
    }
  }

  // Sky palette: real conditions tint the clear-sky palette rather than
  // replacing it, so the transition between scenes stays continuous.
  let cloudOpacity = +(palette.clouds * 1.55).toFixed(3)
  let storm = 0
  let rain = 0
  let fog = 0

  if (weather) {
    for (const key of COLORS) palette[key] = mixHex(palette[key], weather.target[key], weather.weight)
    palette.light = +(palette.light * (1 - 0.8 * weather.cover) * (1 - 0.3 * weather.wet)).toFixed(3)
    palette.haze = +clamp(
      palette.haze + 0.2 * weather.cover + 0.12 * weather.wet + (weather.foggy ? 0.1 : 0),
      0,
      1
    ).toFixed(3)
    palette.rays = +(palette.rays * (1 - weather.cover)).toFixed(3)

    cloudOpacity = +clamp(0.05 + 1.05 * weather.cover + 0.08 * weather.wet, 0, 1.05).toFixed(3)
    // Fog hides cloud detail instead of piling more shapes on top of it.
    if (weather.foggy) cloudOpacity = +(cloudOpacity * 0.45).toFixed(3)
    storm = +(weather.storm * (0.55 + 0.45 * weather.wet)).toFixed(3)
    rain = +clamp(weather.wet * (conditions.thunder ? 1.12 : 1), 0, 1).toFixed(3)
    fog = +(weather.foggy ? 0.55 + 0.35 * weather.cover : 0).toFixed(3)
  }

  // Moonlight and cloud both wash faint stars out.
  palette.stars = +(
    palette.stars *
    clarity *
    (moonUp ? 1 - 0.3 * moon.illum : 1)
  ).toFixed(3)
  palette.rays = +(palette.rays * 0.65).toFixed(3)

  const bodyKind = sunOpacity > 0.015 ? 'sun' : moonOpacity > 0.02 ? 'moon' : 'none'
  const body = bodyKind === 'moon' ? { x: moonX, y: moonY } : { x: sun.x, y: sun.y }
  const scene = altitude < -10 ? 'night' : arc < 0.13 ? 'sunrise' : arc > 0.9 ? 'sunset' : 'day'
  const scrim = +clamp(
    0.24 + 0.24 * clamp((altitude + 4) / 14, 0, 1) + (weather ? 0.1 * weather.cover : 0),
    0.24,
    0.72
  ).toFixed(3)
  const light = palette.light

  return {
    kind: bodyKind,
    scene,
    phase: phaseOf(altitude, arc, minutes, noon),
    label: LABELS[scene],
    minutes,
    sunrise,
    sunset,
    noon,
    altitude: +altitude.toFixed(1),
    sunAzimuth: +geo.azimuth.toFixed(1),
    source: coords ? 'location' : 'clock',
    sun,
    warm,
    galaxy: +galaxy.toFixed(3),
    moon: {
      x: +moonX.toFixed(2),
      y: +moonY.toFixed(2),
      opacity: +moonOpacity.toFixed(2),
      up: moonUp,
      altitude: +lunar.altitude.toFixed(1),
      azimuth: +lunar.azimuth.toFixed(1),
      illum: +moon.illum.toFixed(3),
      waxing: moon.waxing,
      name: moon.name,
      shift: +((moon.waxing ? -1 : 1) * moon.illum * 100).toFixed(1),
      shadow: moon.illum > 0.985 ? 0 : 0.94,
    },
    body,
    palette,
    // the disc's halo stays warm even while the sky around it is lavender
    sunTint: rgbOf(mixHex(palette.glow, '#ffd9a8', 0.55)).join(' '),
    scrim,
    ridge: +(0.55 + (1 - light) * 0.3).toFixed(2),
    // weather-driven layers
    cloudOpacity,
    // Cloud brightness is its own value, not a copy of how much light reaches
    // the ground: overcast bases are still brighter than the landscape below.
    cloudBright: +clamp(
      0.96 - 0.4 * storm - 0.2 * (weather?.wet ?? 0) - 0.16 * (weather?.cover ?? 0),
      0.26,
      0.98
    ).toFixed(3),
    storm,
    rain,
    fog,
    snow,
    snowVeil,
    snowCover,
    sleet: Boolean(conditions?.sleet),
    clarity,
    // A solid deck for high cover: a smooth grey ceiling laid over the blue,
    // so no clear-sky blue leaks between cloud shapes.
    deck: weather ? +clamp((weather.cover - 0.3) / 0.7, 0, 1).toFixed(3) : 0,
    deckColors: weather ? weather.target : null,
    fogRgb: rgbOf(mixHex(palette.glow, altitude < -4 ? '#8fa2bb' : '#e9eef3', 0.7)).join(' '),
    conditionGroup: conditions?.group || null,
    conditionLabel: conditions?.label || null,
    simulated: Boolean(conditions?.simulated),
    wind: { speed: conditions?.windSpeed ?? null, dir: conditions?.windDir ?? null },
  }
}
