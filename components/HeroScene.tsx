'use client'

import { useEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import styles from './Home.module.css'
import { createRibbonRenderer } from './ribbonRenderer'

export default function HeroScene() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [playing, setPlaying] = useState(false)
  const setMotion = useRef<(enabled: boolean) => void>(() => {})

  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const home = canvas.closest('section')
    let scene = createRibbonRenderer(canvas)
    if (!scene) return

    let frame = 0
    let elapsed = 0
    let last = 0
    let visible = false
    let motion = false
    let targetX = 0, targetY = 0
    let yaw = 0, pitch = 0
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw)
      if (now - last < 1000 / 30) return
      const dt = Math.min(0.08, (now - last) / 1000)
      last = now
      elapsed += dt
      const ease = 1 - Math.exp(-dt * 6)
      yaw += (targetX + 0.22 * Math.sin(elapsed * 0.37) - yaw) * ease
      pitch += (targetY + 0.12 * Math.sin(elapsed * 0.53) - pitch) * ease
      scene?.draw(yaw, pitch)
    }

    const resize = new ResizeObserver(() => {
      const size = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio))
      canvas.width = canvas.height = size
      scene?.draw(yaw, pitch)
    })
    resize.observe(canvas)

    const updateLoop = () => {
      cancelAnimationFrame(frame)
      if (motion && visible) frame = requestAnimationFrame(draw)
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      updateLoop()
    })
    observer.observe(canvas)

    setMotion.current = (enabled) => {
      motion = enabled
      setPlaying(enabled)
      updateLoop()
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const followPreference = () => setMotion.current(!reduced.matches)
    followPreference()
    reduced.addEventListener('change', followPreference)

    const move = (event: PointerEvent) => {
      if (!visible || !motion) return
      const { left, top, width, height } = canvas.getBoundingClientRect()
      const clamp = (v: number) => Math.max(-1, Math.min(1, v))
      targetX = clamp(2 * (event.clientX - left) / width - 1) * 0.52
      targetY = clamp(2 * (event.clientY - top) / height - 1) * 0.32
    }
    const reset = () => { targetX = targetY = 0 }
    home?.addEventListener('pointermove', move)
    home?.addEventListener('pointerleave', reset)
    home?.addEventListener('pointercancel', reset)

    const lost = (event: Event) => event.preventDefault()
    const restore = () => {
      scene = createRibbonRenderer(canvas)
      scene?.draw(yaw, pitch)
    }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restore)

    return () => {
      cancelAnimationFrame(frame)
      reduced.removeEventListener('change', followPreference)
      resize.disconnect()
      observer.disconnect()
      home?.removeEventListener('pointermove', move)
      home?.removeEventListener('pointerleave', reset)
      home?.removeEventListener('pointercancel', reset)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restore)
      scene?.dispose()
    }
  }, [])

  return (
    <div className={styles.art}>
      <canvas aria-hidden="true" ref={ref} />
      <button
        type="button"
        className={styles.motion}
        aria-label={playing ? 'Pause 3D animation' : 'Play 3D animation'}
        onClick={() => setMotion.current(!playing)}
      >
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
    </div>
  )
}
