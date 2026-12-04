import { useEffect, useRef } from 'react'

const DPR_CAP = 1.75
const TAU = Math.PI * 2

/**
 * Pine silhouettes for the woodland behind the fire. Deterministic, so the
 * forest is the same shape every visit, and layered in two depths so the trees
 * read as a treeline rather than one flat wall.
 */
const PINES = (() => {
  let seed = 71
  const random = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  return Array.from({ length: 30 }, (_, index) => ({
    id: index,
    left: +(3 + random() * 94).toFixed(2),
    height: +(34 + random() * 56).toFixed(1),
    width: +(2.4 + random() * 3.4).toFixed(2),
    far: index % 3 === 0,
    lean: +((random() - 0.5) * 2).toFixed(2),
  }))
})()

// One shared tree shape: three stacked tiers on a short trunk.
const PINE_CLIP =
  'polygon(50% 0%, 61% 30%, 55% 30%, 70% 56%, 62% 56%, 81% 88%, 55% 88%, 55% 100%, 45% 100%, 45% 88%, 19% 88%, 38% 56%, 30% 56%, 45% 30%, 39% 30%)'

const VARIANT_WIND = { cozy: 1, forest: 0.55, rain: 1.5, winter: 0.7, snowy: 1.8 }

/**
 * Fire on Woods: a contained campfire scene inside the hero. Logs and stones
 * are CSS, the flame, embers and smoke are one small canvas so the flicker is
 * organic instead of a looping video. It sits in the lower corner of the banner
 * and never covers the dashboard.
 */
export default function Campfire({ variant = 'cozy', motion = true }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const host = canvas.parentElement
    const ctx = canvas.getContext('2d')
    if (!ctx || !host) return undefined

    const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1)
    const wind = VARIANT_WIND[variant] ?? 1

    // One pre-rendered flame tongue, drawn additively at many positions: the
    // flicker stays organic without building a gradient every frame.
    const flameSprite = document.createElement('canvas')
    flameSprite.width = 96
    flameSprite.height = 192
    const spriteContext = flameSprite.getContext('2d')
    if (spriteContext) {
      const glow = spriteContext.createRadialGradient(48, 128, 2, 48, 118, 96)
      glow.addColorStop(0, 'rgba(255, 246, 214, 0.95)')
      glow.addColorStop(0.24, 'rgba(255, 206, 120, 0.8)')
      glow.addColorStop(0.52, 'rgba(255, 150, 56, 0.42)')
      glow.addColorStop(0.78, 'rgba(238, 96, 26, 0.16)')
      glow.addColorStop(1, 'rgba(214, 70, 16, 0)')
      spriteContext.fillStyle = glow
      spriteContext.beginPath()
      spriteContext.ellipse(48, 118, 40, 74, 0, 0, TAU)
      spriteContext.fill()
    }
    let width = 0
    let height = 0
    let frame = 0
    let last = 0
    let elapsed = 0
    let visible = !document.hidden

    const flames = Array.from({ length: 20 }, () => ({
      x: 0.5 + (Math.random() - 0.5) * 0.46,
      life: Math.random() * 0.85,
      speed: 0.6 + Math.random() * 0.8,
      size: 0.07 + Math.random() * 0.1,
      sway: Math.random() * TAU,
    }))

    const embers = Array.from({ length: 30 }, () => ({
      x: 0.5 + (Math.random() - 0.5) * 0.5,
      y: 0.9 - Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.05,
      vy: 0.12 + Math.random() * 0.26,
      size: 0.6 + Math.random() * 1.5,
      life: Math.random() * 2,
      max: 1.2 + Math.random() * 1.8,
    }))

    const smoke = Array.from({ length: 8 }, () => ({
      x: 0.5 + (Math.random() - 0.5) * 0.28,
      y: 0.86 - Math.random() * 0.2,
      vx: 0.012 + Math.random() * 0.02,
      vy: 0.028 + Math.random() * 0.032,
      size: 0.08 + Math.random() * 0.1,
      life: Math.random() * 5,
      max: 4.5 + Math.random() * 3,
    }))

    const resize = () => {
      const rect = host.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!motion) draw(0)
    }

    const draw = (dt) => {
      ctx.clearRect(0, 0, width, height)
      if (dt > 0) {
        elapsed += dt
        for (const flame of flames) {
          flame.life += dt * flame.speed
          if (flame.life > 1) {
            flame.life = 0
            flame.x = 0.5 + (Math.random() - 0.5) * 0.4
            flame.speed = 0.6 + Math.random() * 0.8
            flame.size = 0.07 + Math.random() * 0.1
            flame.sway = Math.random() * TAU
          }
        }
        for (const ember of embers) {
          ember.life += dt
          ember.x += ember.vx * dt
          ember.y -= ember.vy * dt * 0.55
          if (ember.life > ember.max || ember.y < -0.05) {
            ember.life = 0
            ember.x = 0.5 + (Math.random() - 0.5) * 0.34
            ember.y = 0.9
            ember.vx = (Math.random() - 0.5) * 0.06 + wind * 0.012
            ember.vy = 0.16 + Math.random() * 0.3
            ember.size = 0.6 + Math.random() * 1.5
            ember.max = 1.2 + Math.random() * 1.8
          }
        }
        for (const puff of smoke) {
          puff.life += dt
          puff.x += puff.vx * dt * wind
          puff.y -= puff.vy * dt
          if (puff.life > puff.max) {
            puff.life = 0
            puff.x = 0.5 + (Math.random() - 0.5) * 0.24
            puff.y = 0.86
            puff.size = 0.08 + Math.random() * 0.1
          }
        }
      }

      // Slow smoke, wide and barely visible: it should be felt, not watched.
      ctx.globalCompositeOperation = 'source-over'
      for (const puff of smoke) {
        const progress = Math.min(1, puff.life / puff.max)
        const alpha = Math.sin(progress * Math.PI) * 0.07
        if (alpha <= 0.002) continue
        const x = puff.x * width
        const y = puff.y * height
        const radius = puff.size * width * (0.7 + progress * 1.7)
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
        gradient.addColorStop(0, `rgba(126, 132, 146, ${alpha})`)
        gradient.addColorStop(0.55, `rgba(96, 106, 122, ${alpha * 0.6})`)
        gradient.addColorStop(1, 'rgba(80, 90, 108, 0)')
        ctx.fillStyle = gradient
        ctx.beginPath()
        ctx.arc(x, y, radius, 0, TAU)
        ctx.fill()
      }

      // The flame itself: overlapping soft tongues, brightest at the base.
      const flicker = 0.86 + 0.1 * Math.sin(elapsed * 7.3) + 0.04 * Math.sin(elapsed * 17.1)
      ctx.globalCompositeOperation = 'lighter'
      for (const flame of flames) {
        const rise = flame.life
        const x =
          (flame.x + Math.sin(elapsed * 2.1 + flame.sway) * 0.05 * rise + wind * 0.004 * rise) *
          width
        const y = (0.93 - rise * (0.54 + flame.size * 2.2)) * height
        const box = flame.size * width * (1 - rise * 0.5)
        const alpha = Math.max(0, (1 - rise) * 0.62) * flicker
        if (alpha <= 0.004) continue
        ctx.globalAlpha = Math.min(0.92, alpha)
        ctx.drawImage(flameSprite, x - box * 0.9, y - box * 2.55, box * 1.8, box * 3.1)
      }
      ctx.globalAlpha = 1

      // Embers: tiny, warm, and gone before they reach the trees.
      for (const ember of embers) {
        const progress = Math.min(1, ember.life / ember.max)
        const alpha = (1 - progress) * (0.55 + 0.45 * Math.sin(elapsed * 9 + ember.x * 20))
        if (alpha <= 0.02) continue
        const x = ember.x * width
        const y = ember.y * height
        const radius = ember.size * (width / 260)
        ctx.fillStyle = `rgba(255, ${Math.round(170 + 60 * (1 - progress))}, 120, ${alpha.toFixed(3)})`
        ctx.beginPath()
        ctx.arc(x, y, Math.max(0.5, radius), 0, TAU)
        ctx.fill()
      }

      ctx.globalCompositeOperation = 'source-over'
    }

    const tick = (time) => {
      frame = requestAnimationFrame(tick)
      if (!visible) {
        last = time
        return
      }
      if (!last) last = time
      const dt = Math.min(0.05, (time - last) / 1000)
      last = time
      draw(dt)
    }

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null
    observer?.observe(host)
    resize()

    if (motion) frame = requestAnimationFrame(tick)

    const onVisibility = () => {
      visible = !document.hidden
      last = 0
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      if (frame) cancelAnimationFrame(frame)
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      ctx.clearRect(0, 0, width, height)
    }
  }, [variant, motion])

  return (
    <div className={`campfire campfire--${variant}`} aria-hidden="true">
      <div className="campfire__forest">
        <div className="campfire__trees campfire__trees--far">
          {PINES.filter((pine) => pine.far).map((pine) => (
            <span
              key={pine.id}
              className="campfire__tree"
              style={{
                left: `${pine.left}%`,
                height: `${(pine.height * 0.8).toFixed(1)}%`,
                width: `${(pine.width * 0.9).toFixed(2)}%`,
                clipPath: PINE_CLIP,
                transform: `rotate(${pine.lean}deg)`,
              }}
            />
          ))}
        </div>
        <div className="campfire__trees campfire__trees--near">
          {PINES.filter((pine) => !pine.far).map((pine) => (
            <span
              key={pine.id}
              className="campfire__tree"
              style={{
                left: `${pine.left}%`,
                height: `${pine.height}%`,
                width: `${pine.width}%`,
                clipPath: PINE_CLIP,
                transform: `rotate(${pine.lean}deg)`,
              }}
            />
          ))}
        </div>
      </div>

      <div className="campfire__glow" />

      <div className="campfire__stage">
        <div className="campfire__halo" />
        <div className="campfire__logs">
          <span className="campfire__stone campfire__stone--a" />
          <span className="campfire__stone campfire__stone--b" />
          <span className="campfire__stone campfire__stone--c" />
          <span className="campfire__stone campfire__stone--d" />
          <span className="campfire__stone campfire__stone--e" />
          <span className="campfire__log campfire__log--a" />
          <span className="campfire__log campfire__log--b" />
          <span className="campfire__log campfire__log--c" />
        </div>
        <canvas ref={canvasRef} className="campfire__flame" />
      </div>
    </div>
  )
}
