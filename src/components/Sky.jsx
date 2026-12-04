import { useEffect, useMemo, useRef, useState } from 'react'
import { getSky } from '../utils/sky.js'
import { appNow } from '../utils/clock.js'
import Rain from './Rain.jsx'
import Snow from './Snow.jsx'
import Campfire from './Campfire.jsx'
import { themeConditions, themeDate } from '../utils/themes.js'
import { useThemePreview } from '../hooks/useThemePreview.js'

/** Fixed set of stars: same sky every reload, no re-shuffle on each tick. */
function makeStars(count = 92) {
  let seed = 23
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  return Array.from({ length: count }, (_, index) => {
    const bright = random() > 0.86
    return {
      id: index,
      left: `${(random() * 100).toFixed(2)}%`,
      top: `${(random() * 84).toFixed(2)}%`,
      size: +(bright ? 1.7 + random() * 1.5 : 0.7 + random() * 1.1).toFixed(2),
      opacity: +(bright ? 0.9 : 0.34 + random() * 0.5).toFixed(2),
      delay: `${(random() * 7).toFixed(2)}s`,
      duration: `${(4 + random() * 5).toFixed(2)}s`,
      bright,
      // a few stars run warm, like Betelgeuse or Arcturus
      warm: random() > 0.82,
    }
  })
}

/**
 * Star dust along the Milky Way: a diagonal river of faint suns, densest near
 * the middle of the band, drawn from a fixed seed so the sky never reshuffles.
 */
function makeGalaxyStars(count = 46) {
  let seed = 917
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }

  return Array.from({ length: count }, (_, index) => {
    const along = random()
    return {
      id: index,
      left: `${(along * 118 - 9).toFixed(2)}%`,
      // the band climbs from the lower left towards the upper right
      top: `${(86 - along * 62 + (random() - 0.5) * 2 * 13).toFixed(2)}%`,
      size: +(0.5 + random() * 0.9).toFixed(2),
      opacity: +(0.18 + random() * 0.62).toFixed(2),
      delay: `${(random() * 6).toFixed(2)}s`,
      duration: `${(3 + random() * 4).toFixed(2)}s`,
    }
  })
}

/**
 * Hero banner background: a full-bleed sky whose sun, moon, light, clouds,
 * rain and stars come from the real local time, the real positions of the sun
 * and moon, and the actual local weather when it is available. Each layer is
 * driven by the state computed in src/utils/sky.js, so scenes blend into one
 * another instead of switching images.
 */
export default function Sky({
  ambient = true,
  nightWindow = null,
  settings = {},
  conditions = null,
  coords = null,
  theme = null,
}) {
  const root = useRef(null)
  const preview = useThemePreview()
  // A previewed theme paints the same layers as an applied one.
  const active = preview || theme
  const [now, setNow] = useState(() => appNow())
  const [systemReduced, setSystemReduced] = useState(false)
  const [strikes, setStrikes] = useState(0)
  const stars = useMemo(() => makeStars(), [])
  const dust = useMemo(() => makeGalaxyStars(), [])

  const sunMoon = settings.sunMoon !== false
  const galaxyOn = settings.galaxy !== false
  const galaxyTheme = Boolean(settings.galaxyTheme)
  const motion = ambient && !settings.reducedMotion && !systemReduced
  const cloudMotion = settings.cloudMotion !== false && motion
  const rainSetting = Number.isFinite(settings.rainIntensity) ? settings.rainIntensity : 1
  const lightningSetting = Number.isFinite(settings.lightning) ? settings.lightning : 1
  const fadeLevel = Number.isFinite(settings.transition) ? settings.transition : 0.6

  useEffect(() => {
    const tick = () => setNow(appNow())
    tick()
    const id = setInterval(tick, 30000)
    const onVisible = () => {
      if (!document.hidden) tick()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setSystemReduced(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])

  // A manual theme is a decorative scene: it brings its own conditions and is
  // pinned to the sun altitude it was designed for. With no theme, the live
  // weather reading reaches the engine untouched.
  const sceneConditions = useMemo(
    () => (active ? themeConditions(active) : conditions),
    [active, conditions]
  )
  const sceneNow = useMemo(
    () => (active ? themeDate(now, coords, active) : now),
    [now, coords, active]
  )

  const sky = useMemo(
    () =>
      getSky(sceneNow, coords, nightWindow, {
        conditions: sceneConditions,
        sunMoon: sunMoon && !active?.campfire,
        galaxy: galaxyOn,
        galaxyTheme: galaxyTheme || Boolean(active?.galaxy),
      }),
    [sceneNow, coords, nightWindow, sceneConditions, sunMoon, galaxyOn, galaxyTheme, active]
  )

  useEffect(() => {
    const element = document.documentElement
    element.dataset.sky = sky.scene
    element.dataset.phase = sky.phase
    element.dataset.skyCondition = sky.conditionGroup || 'clear'
    element.dataset.skyMotion = motion ? 'on' : 'off'
    element.dataset.skySim = conditions?.simulated ? 'true' : 'false'
    if (sky.minutes >= 22 * 60 || sky.minutes < 5 * 60) element.dataset.dim = 'true'
    else delete element.dataset.dim
  }, [sky, motion, conditions])

  // Occasional, irregular lightning, only while the weather service reports a
  // thunderstorm. Frequency scales gently with the user's intensity setting.
  const stormOn = Boolean(sceneConditions?.thunder) && sky.storm > 0.04
  useEffect(() => {
    if (!stormOn || !motion || lightningSetting <= 0.02) return undefined
    let timer = 0
    const arm = () => {
      const wait = (6500 + Math.random() * 13500) / Math.max(0.35, lightningSetting)
      timer = setTimeout(() => {
        setStrikes((count) => count + 1)
        arm()
      }, wait)
    }
    arm()
    return () => clearTimeout(timer)
  }, [stormOn, motion, lightningSetting])

  // Gentle parallax: the sky drifts a little slower than the page.
  useEffect(() => {
    const node = root.current
    if (!node) return undefined
    if (!motion) {
      node.style.setProperty('--par', '0px')
      return undefined
    }

    let frame = 0
    const update = () => {
      frame = 0
      node.style.setProperty('--par', `${Math.min(window.scrollY, 420) * 0.06}px`)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [motion])

  const { palette: p, sun, moon } = sky
  const moonLit = sky.kind === 'moon'
  const body = sky.body
  const rain = sceneConditions ? Math.min(1, sky.rain * rainSetting) : 0

  // Wind from the report sets the drift speed of the cloud layers; calm air
  // lets them crawl, a stiff breeze moves them along.
  const windSpeed = Number.isFinite(sceneConditions?.windSpeed) ? sceneConditions.windSpeed : null
  const windScale = windSpeed === null ? 1 : Math.min(2.4, Math.max(0.4, windSpeed / 16))
  // Wind is reported as the direction it blows *from*: a wind out of the east
  // carries the banks the other way across the card.
  const windDir = sceneConditions?.windDir
  const cloudDrift = Number.isFinite(windDir) && Math.sin((windDir * Math.PI) / 180) > 0 ? 'left' : 'right'
  const windNear = Math.round(190 / windScale)
  const windFar = Math.round(320 / windScale)
  const overcast = Math.max(
    sky.storm,
    sceneConditions ? Math.max(0, (sceneConditions.cloudCover ?? 0) - 0.62) / 0.38 : 0
  )

  // Decorative themes may ask for a moon even when the real one is below the
  // horizon; that only ever happens in manual mode, where the card is labelled
  // as a theme rather than as live sky.
  const themeFade = active ? `${Math.max(0.02, 0.12 + fadeLevel * 2.4).toFixed(2)}s` : '3.2s'
  const moonOverride = Boolean(active?.forceMoon) && sky.kind !== 'moon'
  const moonX = moonOverride && !moon.up ? 78 : moon.x
  const moonY = moonOverride && !moon.up ? 24 : moon.y
  const moonOpacity = active?.forceMoon
    ? Math.max(0.6, moonOverride ? 0.82 : moon.opacity)
    : moon.opacity
  const bodyX = moonOverride ? moonX : body.x
  const bodyY = moonOverride ? moonY : body.y

  return (
    <>
      <div
        ref={root}
        className={`hero-sky sky--${sky.phase}`}
        data-scene={sky.scene}
        data-body={sky.kind}
        data-snow={sky.snow > 0.02 ? 'on' : 'off'}
        data-snow-cover={sky.snowCover > 0.15 ? 'on' : 'off'}
        data-theme={active?.id || 'auto'}
        data-campfire={active?.campfire ? active.campfire.variant : undefined}
        aria-hidden="true"
        style={{
          '--sky-0': p.top,
          '--sky-1': p.mid,
          '--sky-2': p.low,
          '--sky-3': p.horizon,
          '--sky-4': p.horizon,
          '--glow': p.glowRgb,
          '--sun-x': `${sun.x}%`,
          '--sun-y': `${sun.y}%`,
          '--sun-rgb': sky.sunTint,
          '--sun-op': sun.opacity,
          '--moon-x': `${moonX}%`,
          '--moon-y': `${moonY}%`,
          '--moon-op': moonOpacity,
          // a late-night galaxy sky gives the moon a little more presence
          '--moon-scale': (1 + 0.1 * sky.galaxy).toFixed(3),
          '--moon-shift': `${moon.shift}%`,
          '--moon-shadow': moon.shadow,
          '--body-x': `${bodyX}%`,
          '--body-y': `${bodyY}%`,
          '--body-rgb': moonLit || moonOverride ? '198 216 255' : p.glowRgb,
          // no body above the horizon means no light source on the card
          '--body-light':
            sky.kind === 'none' && !moonOverride
              ? 0
              : moonLit || moonOverride
                ? (0.12 + 0.42 * moonOpacity).toFixed(3)
                : (0.45 * (0.35 + 0.65 * sky.clarity)).toFixed(3),
          '--sun-scale': sun.scale,
          '--sun-glow': sun.glow,
          '--stars': p.stars,
          // the galaxy band only lights up when the sky and the plan allow it,
          // or at the strength a decorative night theme asks for
          '--galaxy': active?.galaxy ? Math.max(sky.galaxy, active.galaxy) : sky.galaxy,
          '--clouds': sky.cloudOpacity,
          '--cloud-a': p.cloudA,
          '--cloud-b': p.cloudB,
          '--cloud-bright': sky.cloudBright,
          '--overcast': overcast,
          '--deck': sky.deck,
          '--deck-a': sky.deckColors?.top || p.top,
          '--deck-b': sky.deckColors?.mid || p.mid,
          '--deck-c': sky.deckColors?.low || p.low,
          '--fog-rgb': sky.fogRgb,
          '--storm': sky.storm,
          '--fog': sky.fog,
          '--rain': rain,
          '--snow': sky.snow,
          '--snow-veil': sky.snowVeil,
          '--snow-cover': sky.snowCover,
          '--bolt': lightningSetting,
          '--wind-near': `${windNear}s`,
          '--wind-far': `${windFar}s`,
          '--warm': sky.warm,
          '--rays': p.rays,
          '--haze-a': (p.haze * 0.55).toFixed(3),
          '--haze-b': (p.haze * 0.26).toFixed(3),
          '--scrim-a': sky.scrim,
          '--scrim-b': (sky.scrim * 0.66).toFixed(3),
          '--scrim-c': (sky.scrim * 0.5).toFixed(3),
          '--ridge': sky.ridge,
          '--theme-fade': themeFade,
        }}
      >
        <div className="sky__air" />
        <div className="sky__light" />
        <div className="sky__horizon" />
        <div className="sky__deck" />

        <div className="sky__stars">
          {stars.map((star) => (
            <i
              key={star.id}
              className={[star.bright ? 'is-bright' : '', star.warm ? 'is-warm' : ''].join(' ').trim() || undefined}
              style={{
                left: star.left,
                top: star.top,
                width: `${star.size}px`,
                height: `${star.size}px`,
                opacity: star.opacity,
                animationDelay: star.delay,
                animationDuration: star.duration,
              }}
            />
          ))}
        </div>

        {/* The galaxy: a real wide-field Milky Way photograph filling the card,
            with a defocused copy behind it for atmospheric depth and a haze
            where moonlight catches the dust. */}
        <div className="sky__galaxy">
          <span className="sky__galaxy-deep" />
          <span className="sky__galaxy-photo" />
          <span className="sky__galaxy-halo" />
          <div className="sky__galaxy-stars">
            {dust.map((star) => (
              <i
                key={star.id}
                style={{
                  left: star.left,
                  top: star.top,
                  width: `${star.size}px`,
                  height: `${star.size}px`,
                  opacity: star.opacity,
                  animationDelay: star.delay,
                  animationDuration: star.duration,
                }}
              />
            ))}
          </div>
        </div>

        {/* Sun, moon and their rays sit behind the clouds: a passing cloud
            covers the sun instead of sliding underneath it. */}
        <div className="sky__rays" />

        <div className="sky__sun">
          <img src="/textures/sun.jpg" alt="" width="1024" height="1024" decoding="async" />
        </div>

        <div className="sky__moon">
          <span className="sky__moon-glow" />
          <span className="sky__moon-disc">
            <img src="/textures/moon.jpg" alt="" width="1024" height="1024" decoding="async" />
            <span className="sky__moon-shade" />
            <span className="sky__moon-earthshine" />
          </span>
        </div>

        {/* Two photographic cloud banks plus a dense veil that only appears as
            the reported cover approaches overcast or a storm. Three closer
            crops of the same photograph drift across the card like clouds
            passing overhead. */}
        <div
          className={`sky__clouds sky__clouds--${sky.conditionGroup || 'clear'}${
            cloudMotion ? '' : ' is-still'
          }`}
          data-wind={cloudDrift}
        >
          <span className="sky__cloud sky__cloud--low" />
          <span className="sky__cloud sky__cloud--high" />
          <span className="sky__cloud sky__cloud--veil" />
          <span className="sky__cloud sky__cloud--pass sky__cloud--pass-a" />
          <span className="sky__cloud sky__cloud--pass sky__cloud--pass-b" />
          <span className="sky__cloud sky__cloud--pass sky__cloud--pass-c" />
        </div>

        {/* Storm cloud ceiling: dense, dark cloud bases, only in a reported
            thunderstorm. */}
        <div className="sky__storm" />

        {/* Fog / mist: soft horizontal veils that also dim the stars. */}
        <div className="sky__fog" />

        {/* Rain: canvas streaks, density and speed from the reported
            precipitation and wind. */}
        <Rain
          intensity={rain}
          wind={windSpeed ?? 0}
          direction={windDir ?? 240}
          motion={motion}
        />

        <div className="sky__wet" />

        {/* Falling snow, and the soft white veil that heavy snow puts between
            the viewer and the landscape. */}
        <div className="sky__snow-veil" />
        <Snow
          intensity={sky.snow}
          wind={windSpeed ?? 0}
          direction={windDir ?? 240}
          motion={motion}
        />

        {stormOn && motion && strikes > 0 && (
          <span className="sky__flash" key={strikes} style={{ animationDelay: '0s' }} />
        )}

        <svg
          className="sky__ridge"
          viewBox="0 0 1200 60"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            className="ridge-far"
            d="M0 60V40c70-6 110-16 170-14s92 10 150 8 96-14 160-16 112 10 168 12 90-6 142-4 100 10 152 6 106-12 158-10 100 8 100 8v30z"
          />
          <path
            className="ridge-near"
            d="M0 60V46c80-4 128-12 190-10s104 12 168 8 110-16 172-14 112 12 174 12 106-10 166-8 94 8 150 6 106-10 180-6v26z"
          />
        </svg>

        <div className="sky__scrim" />

        {/* Rain beading on glass for the window theme. */}
        {active?.glass && <div className="sky__glass" />}

        {/* Fire on Woods: a contained campfire in the lower corner, never a
            full-screen overlay. */}
        {active?.campfire && (
          <Campfire variant={active.campfire.variant} motion={motion} />
        )}
      </div>
    </>
  )
}
