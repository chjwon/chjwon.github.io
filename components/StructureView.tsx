'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Focus, Minus, Plus, RotateCcw } from 'lucide-react'
import { type Camera, loadComplex, projectLabels, renderComplex } from './crovalimabRenderer'
import styles from './ProteinMedicine.module.css'

const initial = { yaw: 0, pitch: 0, zoom: 1, focus: 0, release: 0 }

export default function StructureView({ release }: { release: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ReturnType<typeof renderComplex> | null>(null)
  const centers = useRef<Float32Array | null>(null)
  const [labels, setLabels] = useState<ReturnType<typeof projectLabels> | null>(null)
  const pose = useRef<Camera>({ ...initial })
  const drag = useRef({ x: 0, y: 0 })
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [close, setClose] = useState(false)
  const [zoom, setZoom] = useState(1)

  function draw() {
    view.current?.draw(pose.current)
    setLabels(view.current && centers.current && pose.current.focus > .96
      ? projectLabels(centers.current, pose.current) : null)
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
    const controller = new AbortController()
    let mesh: Awaited<ReturnType<typeof loadComplex>> | undefined
    function prepare() {
      if (!mesh || !node || controller.signal.aborted) return
      try {
        centers.current = mesh.centers
        view.current = renderComplex(node, mesh.parts)
        draw()
        setStatus('ready')
      } catch { setStatus('error') }
    }
    loadComplex(controller.signal).then(data => { mesh = data; prepare() }).catch(() => {
      if (!controller.signal.aborted) setStatus('error')
    })
    function lost(event: Event) {
      event.preventDefault()
      view.current = null
      setLabels(null)
      setStatus('loading')
    }
    node.addEventListener('webglcontextlost', lost)
    node.addEventListener('webglcontextrestored', prepare)
    return () => {
      controller.abort()
      node.removeEventListener('webglcontextlost', lost)
      node.removeEventListener('webglcontextrestored', prepare)
      view.current?.dispose()
      view.current = null
    }
  }, [attempt])

  useEffect(() => {
    pose.current.release = release
    draw()
  }, [release])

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
        <canvas ref={canvas} width={1440} height={900} role="img" tabIndex={0}
          aria-label={'Crovalimab Fab and C5 MG1, PDB 5B71. ' + (close ? 'Contact residues. ' : '') +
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
        {status !== 'ready' && (
          <div className={styles.wait} role="status">
            {status === 'loading' ? 'Loading 5B71…' : (
              <button type="button" onClick={() => { setStatus('loading'); setAttempt(n => n + 1) }}>Retry 5B71</button>
            )}
          </div>
        )}
      </div>
      <div className={styles.legend}>
        <span style={{'--key':'var(--heavy)'} as React.CSSProperties}>Fab heavy</span>
        <span style={{'--key':'var(--light-chain)'} as React.CSSProperties}>Fab light</span>
        <span style={{'--key':'var(--c5)'} as React.CSSProperties}>C5 · MG1</span>
      </div>
      <div className={styles.credit}>
        <a href="https://www.rcsb.org/structure/5B71" target="_blank" rel="noopener noreferrer">
          PDB 5B71 <ArrowUpRight size={13}/>
        </a>
        <span>X-ray · 2.11 Å</span>
        <span className={styles.hint}>Drag to rotate</span>
      </div>
      {close && <p className={styles.detail}>Pink highlights three C5 histidines at the interface. At lower pH, these groups are more likely to carry a positive charge.</p>}
    </div>
  )
}
