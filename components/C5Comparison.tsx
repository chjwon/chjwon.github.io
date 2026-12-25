'use client'

import { useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown } from 'lucide-react'
import data from '../data/c5-comparison.json'
import styles from './ProteinMedicine.module.css'

// Two experimental references shown independently of the pH and playback controls.
function Overlay() {
  const [angle, setAngle] = useState({ yaw: .4, pitch: -.16 })
  const [index, setIndex] = useState(data.ids.indexOf(70))
  const drag = useRef([0,0])
  const name = data.names[index]+data.ids[index]
  const project = ([x,y,z]: number[]) => {
    const { yaw, pitch } = angle
    const depth = z*Math.cos(yaw)-x*Math.sin(yaw)
    return {
      x: 180 + 6*(x*Math.cos(yaw)+z*Math.sin(yaw)),
      y: 143 - 6*(y*Math.cos(pitch)-depth*Math.sin(pitch)),
      z: depth*Math.cos(pitch)+y*Math.sin(pitch),
    }
  }
  const traces = [
    { points: data.bound.map(project), color: 'var(--compare-bound)' },
    { points: data.free.map(project), color: 'var(--compare-free)' },
  ]
  const segments = traces.flatMap(({ points, color }) => points.flatMap((p,i) => {
    if (!i || data.ids[i] !== data.ids[i-1]+1) return []
    const q = points[i-1]
    return [{ p, q, color, depth: (p.z+q.z)/2, key: color+i }]
  })).sort((a,b) => a.depth-b.depth)
  return (
    <div className={styles.overlay}>
      <svg viewBox="0 0 360 286" role="img" tabIndex={0}
        aria-label="Aligned C5 backbone traces. Drag or use arrow keys to rotate."
        onPointerDown={e => {
          drag.current = [e.clientX, e.clientY]
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
          const dx = e.clientX-drag.current[0], dy = e.clientY-drag.current[1]
          setAngle(a => ({ yaw: a.yaw+dx*.012, pitch: a.pitch+dy*.012 }))
          drag.current = [e.clientX,e.clientY]
        }}
        onKeyDown={e => {
          if (!e.key.startsWith('Arrow')) return
          e.preventDefault()
          const dx = Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')
          const dy = Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')
          setAngle(a => ({ yaw: a.yaw+dx*.1, pitch: a.pitch+dy*.1 }))
        }}>
        {segments.map(({p,q,color,depth,key}) => <line key={key} x1={p.x} x2={q.x} y1={p.y} y2={q.y}
          stroke={color} strokeWidth={2.3+depth*.035} strokeLinecap="round" opacity={.73+depth*.012} />)}
        {traces.map(({points,color},i) => <circle key={color} cx={points[index].x} cy={points[index].y}
          r={i ? 3.3 : 7.5} stroke={color} strokeWidth={2.5} fill="none" />)}
      </svg>
      <div>
        <h4>How much does the C5 backbone differ?</h4>
        <p>The two MG1 domains overlap closely. The root mean square deviation across {data.ids.length} matched Cα atoms is <b>{data.rmsd.toFixed(2)} Å</b>. Drag to rotate both traces.</p>
        <div className={styles.references}>
          <a href="https://www.rcsb.org/structure/5B71" target="_blank" rel="noopener noreferrer">With Fab · 5B71 <ArrowUpRight size={13}/></a>
          <a href="https://www.rcsb.org/structure/9T6J" target="_blank" rel="noopener noreferrer">Without Fab · 9T6J <ArrowUpRight size={13}/></a>
        </div>
        <div className={styles.selection}><label htmlFor="c5-site">{name}</label>
          <span>Cα separation · {data.distance[index].toFixed(2)} Å</span></div>
        <input id="c5-site" type="range" aria-label="Compare C5 positions" min={0} max={data.ids.length-1}
          value={index} onChange={e => setIndex(e.currentTarget.valueAsNumber)}
          aria-valuetext={name+', '+data.distance[index].toFixed(2)+' angstroms apart'} />
        <p className={styles.note}>These crystals were measured under different conditions. Differences cannot be attributed to pH alone. Only shared positions are shown, with gaps where coordinates are missing.</p>
      </div>
    </div>
  )
}

export default function C5Comparison() {
  const [open, setOpen] = useState(false)
  return (
    <details className={styles.sources} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>Compare C5 structures with and without Fab <ChevronDown size={15}/></summary>
      {open && <Overlay />}
    </details>
  )
}
