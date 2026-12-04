import { useEffect, useRef } from 'react'

const DPR_CAP = 2

/**
 * Rain on a small canvas: real falling streaks that follow the reported
 * intensity and wind, never glowing white lines. The loop stops when the tab is
 * hidden, and with motion off it paints one still frame — the rain is still
 * there, it just doesn't move.
 */
export default function Rain({ intensity = 0, wind = 0, direction = 240, motion = true }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || intensity <= 0.01) return undefined

    const host = canvas.parentElement
    const ctx = canvas.getContext('2d')
    if (!ctx || !host) return undefined

    const dpr = Math.min(DPR_CAP, window.devicePixelRatio || 1)
    // Wind from a direction: the streaks lean with its cross-component.
    const slope = Math.cos(((direction ?? 240) * Math.PI) / 180) * 0.32
    let width = 0
    let height = 0
    let drops = []
    let frame = 0
    let last = 0
    let visible = !document.hidden

    const build = () => {
      const count = Math.round(
        Math.min(420, Math.max(34, ((width * height) / 9500) * (0.3 + intensity * 1.6)))
      )
      drops = Array.from({ length: count }, () => {
        const depth = Math.random()
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          len: 6 + depth * 10 + intensity * 12,
          speed: 320 + depth * 480 + (wind || 0) * 2.5,
          alpha: 0.1 + depth * 0.26 * (0.6 + intensity * 0.8),
          fall: 0.7 + depth * 0.9,
          width: depth > 0.82 ? 1.25 : 0.85,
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
      if (!motion) draw(0)
    }

    const draw = (dt) => {
      ctx.clearRect(0, 0, width, height)
      for (const drop of drops) {
        if (dt > 0) {
          drop.y += drop.speed * drop.fall * dt
          drop.x += drop.speed * slope * 0.55 * dt
          if (drop.y > height + 40) {
            drop.y = -30 - Math.random() * height * 0.35
            drop.x = Math.random() * (width + 80) - 40
          }
          if (drop.x > width + 50) drop.x = -40
          if (drop.x < -50) drop.x = width + 40
        }
        ctx.strokeStyle = `rgba(202, 216, 233, ${drop.alpha.toFixed(3)})`
        ctx.lineWidth = drop.width
        ctx.beginPath()
        ctx.moveTo(drop.x, drop.y)
        ctx.lineTo(drop.x + slope * drop.len, drop.y - drop.len)
        ctx.stroke()
      }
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
  }, [intensity, wind, direction, motion])

  if (intensity <= 0.01) return null
  return <canvas ref={ref} className="sky__rain" aria-hidden="true" />
}
