'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Focus, Minus, Plus, RotateCcw } from 'lucide-react'
import { type Camera, projectLabels, renderComplex } from './crovalimabRenderer'
import { lastFrame, timeNs, type Trajectory } from './crovalimabTrajectory'
import styles from './ProteinMedicine.module.css'

const initial = { yaw: 0, pitch: 0, zoom: 1, focus: 0 }

type Props = {
  trajectory: Trajectory | null
  failed: boolean
  retry: () => void
  frame: number
  seek: (index: number) => void
  speed: number
  setSpeed: (speed: number) => void
}

export default function StructureView({ trajectory, failed, retry, frame, seek, speed, setSpeed }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof renderComplex> | null>(null)
  const coords = useRef<Float32Array | null>(null)
  const [labels, setLabels] = useState<ReturnType<typeof projectLabels> | null>(null)
  const pose = useRef<Camera>({ ...initial })
  const drag = useRef({ x: 0, y: 0 })
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [close, setClose] = useState(false)
  const [zoom, setZoom] = useState(1)

  function draw() {
    if (coords.current) view.current?.draw(pose.current, coords.current)
    setLabels(view.current && coords.current && pose.current.focus > .96
      ? projectLabels(coords.current, pose.current) : null)
  }
  function reset() {
    pose.current.yaw = pose.current.pitch = 0
    setZoom(1)
    draw()
  }
  function focus(next: boolean) {
    setClose(next)
    reset()
  }

  useEffect(() => {
    const node = canvas.current
    if (!node) return
    function prepare() {
      if (!node) return
      try {
        view.current = renderComplex(node)
        draw()
        setStatus('ready')
      } catch { setStatus('error') }
    }
    prepare()
    function lost(event: Event) {
      event.preventDefault()
      view.current = null
      setLabels(null)
      setStatus('loading')
    }
    node.addEventListener('webglcontextlost', lost)
    node.addEventListener('webglcontextrestored', prepare)
    return () => {
      node.removeEventListener('webglcontextlost', lost)
      node.removeEventListener('webglcontextrestored', prepare)
      view.current?.dispose()
      view.current = null
    }
  }, [attempt])

  const sample = trajectory && frame < trajectory.available ? trajectory.positions : null
  useLayoutEffect(() => {
    coords.current = sample?.(frame) ?? null
    draw()
  }, [sample, frame])

  useEffect(() => {
    const start = performance.now()
    const from = { ...pose.current }
    let id = 0
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420
    const tick = (now: number) => {
      const x = duration ? Math.max(0, Math.min(1, (now-start)/duration)) : 1
      const t = x*x*(3-2*x)
      pose.current.focus = from.focus + (Number(close)-from.focus)*t
      pose.current.zoom = from.zoom + (zoom-from.zoom)*t
      draw()
      if (x < 1) id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [close, zoom])

  const ready = !!sample && status === 'ready'
  const loading = trajectory && trajectory.available <= lastFrame
    ? 'Loading '+Math.floor(100*trajectory.available/(lastFrame+1))+'%' : null
  return (
    <div className={styles.stage}>
      <div className={styles.toolbar}>
        <div role="group" aria-label="Structure view" className={styles.segment}>
          <button type="button" aria-pressed={!close} onClick={() => focus(false)}>Overview</button>
          <button type="button" aria-pressed={close} onClick={() => focus(true)}><Focus size={14} /> Interface</button>
        </div>
        <div className={styles.tools}>
          <button type="button" title="Zoom out" aria-label="Zoom out" disabled={zoom <= .75}
            onClick={() => setZoom(z => z-.25)}><Minus size={16}/></button>
          <button type="button" title="Zoom in" aria-label="Zoom in" disabled={zoom >= 2}
            onClick={() => setZoom(z => z+.25)}><Plus size={16}/></button>
          <button type="button" aria-label="Reset view" title="Reset view" onClick={reset}><RotateCcw size={15}/></button>
        </div>
      </div>
      <div className={styles.scene}>
        <canvas ref={canvas} style={{ visibility: ready ? 'visible' : 'hidden' }} width={1440} height={900} role="img" tabIndex={0}
          aria-label={'Simulated crovalimab Fab and C5 MG1. ' + (close ? 'Contact residues. ' : '') +
            'Drag or use arrow keys to rotate. Double-click to reset.'}
          onPointerDown={e => {
            drag.current = { x: e.clientX, y: e.clientY }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={e => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            const scale = Math.PI / e.currentTarget.clientWidth
            pose.current.yaw += (e.clientX - drag.current.x) * scale
            pose.current.pitch += (e.clientY - drag.current.y) * scale
            drag.current = { x: e.clientX, y: e.clientY }
            draw()
          }}
          onKeyDown={e => {
            if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home'].includes(e.key)) return
            e.preventDefault()
            if (e.key === 'Home') reset()
            if (e.key === 'ArrowRight') pose.current.yaw += .12
            if (e.key === 'ArrowLeft') pose.current.yaw -= .12
            if (e.key === 'ArrowUp') pose.current.pitch -= .12
            if (e.key === 'ArrowDown') pose.current.pitch += .12
            draw()
          }}
          onDoubleClick={reset}
        />
        {labels && (
          <svg viewBox="0 0 640 400" className={styles.annotation} aria-hidden="true">
            {labels.map(({ x, y, label }, i) => {
              const right = x < 515
              const dx = right ? 543 : 97
              const dy = 200 + (i - (labels.length - 1)/2)*115
              return <g key={label}>
                <path d={`M${x} ${y} L${dx + (right ? -20 : 20)} ${dy} H${dx}`}
                  fill="none" stroke="currentColor" strokeWidth="1.3" opacity=".83" />
                <circle cx={x} cy={y} r={4} fill="currentColor" />
                <rect x={right ? dx : 9} y={dy-17} width="88" height="34" rx="5" />
                <text x={right ? dx+44 : 53} y={dy+6} textAnchor="middle">{label}</text>
              </g>
            })}
          </svg>
        )}
        {ready && loading && <span className={styles.progress}>{loading}</span>}
        {!ready && (
          <div className={styles.wait} role="status">
            {failed ? <button type="button" onClick={retry}>Retry trajectory</button>
              : status === 'error' ? <button type="button" onClick={() => setAttempt(n => n+1)}>Retry 3D view</button>
              : loading ?? 'Loading trajectory…'}
          </div>
        )}
      </div>
      <div className={styles.legend}>
        <span style={{'--key':'var(--heavy)'} as React.CSSProperties}>Fab heavy</span>
        <span style={{'--key':'var(--light-chain)'} as React.CSSProperties}>Fab light</span>
        <span style={{'--key':'var(--c5)'} as React.CSSProperties}>C5 · MG1</span>
      </div>
      <div className={styles.timeline}>
        <span>{timeNs(frame)} ns</span>
        <input type="range" min={0} max={lastFrame} step={1} value={frame} disabled={!trajectory}
          aria-label="Simulation time" aria-valuetext={timeNs(frame)+' nanoseconds'}
          onChange={e => seek(e.currentTarget.valueAsNumber)} />
        <select aria-label="Playback speed" value={speed} onChange={e => setSpeed(Number(e.currentTarget.value))}>
          {[.25, .5, 1, 2].map(value => <option key={value} value={value}>{value}×</option>)}
        </select>
      </div>
      {close && <p className={styles.detail}>Pink marks the rings of three C5 histidines. The labels follow their centers through the simulation.</p>}
    </div>
  )
}
