import { useEffect, useRef } from 'react'

const DPR_CAP = 2

/**
 * Soft, round flake sprites: a bright core fading through a wide, almost
 * transparent halo. Drawing pre-rendered sprites keeps hundreds of flakes cheap
 * and stops them from looking like hard white dots.
 */
function makeSprites() {
  return [1.1, 1.7, 2.4, 3.3].map((radius) => {
    const size = Math.ceil(radius * 6)
    const sprite = document.createElement('canvas')
    sprite.width = size
    sprite.height = size
    const ctx = sprite.getContext('2d')
    const centre = size / 2
    const gradient = ctx.createRadialGradient(centre, centre, 0, centre, centre, centre)
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)')
    gradient.addColorStop(0.35, 'rgba(250, 252, 255, 0.72)')
    gradient.addColorStop(0.7, 'rgba(236, 243, 252, 0.22)')
    gradient.addColorStop(1, 'rgba(232, 240, 250, 0)')
    ctx.fillStyle = gradient
    ctx.beginPath()
    ctx.arc(centre, centre, centre, 0, Math.PI * 2)
    ctx.fill()
    return { sprite, radius }
  })
}

/**
 * Snow on a small canvas: flakes of different sizes fall at different speeds,
 * drift with the reported wind and sway a little on the way down. Density
 * follows the reported snowfall rate, so light flurries stay sparse and a heavy
 * fall fills the card. With motion off it paints one still frame — the snow is
 * still there, it just doesn't move.
 */
export default function Snow({ intensity = 0, wind = 0, direction = 240, motion = true }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || intensity <= 0.01) return undefined

    const host = canvas.parentElement
    const ctx = canvas.getContext('2d')
    if (!ctx || !host) return undefined

    const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1)
    const sprites = makeSprites()
    // Wind from a direction: a wind out of the west pushes flakes to the right.
    const drift = Math.cos(((direction ?? 240) * Math.PI) / 180)
    const push = Math.min(1.6, 0.15 + Math.max(0, wind || 0) / 26)
    let width = 0
    let height = 0
    let flakes = []
    let frame = 0
    let last = 0
    let elapsed = 0
    let visible = !document.hidden

    const build = () => {
      const count = Math.round(
        Math.min(300, Math.max(18, ((width * height) / 2800) * (0.3 + intensity * 1.7)))
      )
      flakes = Array.from({ length: count }, () => {
        const depth = Math.random()
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          depth,
          radius: 0.9 + depth * 2.4 + intensity * 0.7,
          alpha: 0.34 + depth * 0.52 + intensity * 0.16,
          // big flakes near the viewer fall faster; small distant ones drift
          speed: 14 + depth * 42 + intensity * 8,
          sway: 5 + depth * 16,
          phase: Math.random() * Math.PI * 2,
          spin: 0.35 + Math.random() * 0.6,
        }
      })
    }

    const resize = () => {
      const rect = host.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      build()
      draw(0)
    }

    const draw = (dt) => {
      ctx.clearRect(0, 0, width, height)
      for (const flake of flakes) {
        if (dt > 0) {
          flake.y += flake.speed * dt
          flake.x +=
            drift * push * flake.speed * 0.5 * dt +
            Math.sin(elapsed * flake.spin + flake.phase) * flake.sway * dt
          if (flake.y > height + 8) {
            flake.y = -8 - Math.random() * 24
            flake.x = Math.random() * width
          }
          if (flake.x > width + 12) flake.x = -12
          if (flake.x < -12) flake.x = width + 12
        }

        const sprite = sprites[Math.min(sprites.length - 1, Math.round((flake.radius - 1) / 0.8))]
        const size = sprite.radius * 6
        ctx.globalAlpha = Math.min(0.95, flake.alpha)
        ctx.drawImage(sprite.sprite, flake.x - size / 2, flake.y - size / 2, size, size)
      }
      ctx.globalAlpha = 1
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
      elapsed += dt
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
  }, [intensity, wind, direction, motion])

  if (intensity <= 0.01) return null
  return <canvas ref={ref} className="sky__snow" aria-hidden="true" />
}
