'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Minus, Plus, RotateCcw } from 'lucide-react'
import { type complexAt, points, site } from './pitTopology'
import styles from './PitPlayground.module.css'

type Camera = { yaw: number; pitch: number; zoom: number }
type Scene = {
  epsilon: number
  complex: ReturnType<typeof complexAt>
  cycle: number[][]
}
const initial = { yaw: 0, pitch: 0, zoom: 1 }
const width = 640, height = 380

// Pick an initial viewing direction that separates overlapping Cα positions.
// Orthographic projection keeps every sphere at the same physical scale.
function rotate([x,y,z]: number[], yaw: number, pitch: number) {
  const u = x*Math.cos(yaw) + z*Math.sin(yaw)
  const v = z*Math.cos(yaw) - x*Math.sin(yaw)
  return [u, y*Math.cos(pitch)-v*Math.sin(pitch), y*Math.sin(pitch)+v*Math.cos(pitch)]
}
const oriented = points.map(({ xyz }) => {
  const [x,y,z] = rotate(xyz, 2.8, .88)
  const c = Math.cos(2.08), s = Math.sin(2.08)
  return [x*c+y*s, -x*s+y*c, z]
})
const center = [0,1,2].map(i => {
  const values = oriented.map(p => p[i])
  return (Math.max(...values)+Math.min(...values))/2
})
const cloud = oriented.map(p => p.map((v,i) => v-center[i]))

function project({ yaw, pitch, zoom }: Camera) {
  const rotated = cloud.map(p => rotate(p, yaw, pitch))
  const scale = zoom*Math.min(17.5, 263/Math.max(...rotated.map(p => Math.abs(p[0]))),
    151/Math.max(...rotated.map(p => Math.abs(p[1]))))
  return {
    scale,
    sites: rotated.map(([u,v,z],i) => ({ x: width/2+scale*u, y: height/2-scale*v, z, i })),
  }
}

function paint(canvas: HTMLCanvasElement, { complex, epsilon, cycle }: Scene,
  camera: Camera, spheres: boolean, hovered: number | null) {
  const ctx = canvas.getContext('2d')!
  const light = document.documentElement.dataset.theme !== 'dark'
  const { sites, scale } = project(camera)
  const selected = new Set(cycle.flat())
  const ordered = [...sites].sort((a,b) => a.z-b.z)
  const blue = light ? '#215eac' : '#80baff'
  const red = light ? '#c03640' : '#ff8076'
  const { edges, triangles } = complex
  ctx.setTransform(2,0,0,2,0,0)
  ctx.clearRect(0,0,width,height)
  ctx.lineCap = 'round'
  const circle = (x: number, y: number, radius: number) => {
    ctx.beginPath()
    ctx.arc(x,y,radius,0,2*Math.PI)
  }
  if (spheres && epsilon > 0) {
    const radius = scale*epsilon/2
    ctx.strokeStyle = blue
    ctx.lineWidth = .9
    for (const { x,y } of ordered) {
      const shade = ctx.createRadialGradient(x,y,0,x,y,radius)
      shade.addColorStop(0,blue+'04')
      shade.addColorStop(.8,blue+'0a')
      shade.addColorStop(1,blue+'21')
      circle(x,y,radius)
      ctx.globalAlpha = Math.min(1,6/epsilon)
      ctx.fillStyle = shade
      ctx.fill()
      ctx.globalAlpha *= .29
      ctx.stroke()
    }
  }
  // The same complex is used at every zoom. Fade dense overlapping faces.
  ctx.fillStyle = blue
  ctx.globalAlpha = Math.min(.14, 19/Math.max(1,triangles.length))
  for (const [a,b,c] of triangles) {
    ctx.beginPath()
    ctx.moveTo(sites[a].x,sites[a].y)
    ctx.lineTo(sites[b].x,sites[b].y)
    ctx.lineTo(sites[c].x,sites[c].y)
    ctx.fill()
  }
  function line(a: number,b: number) {
    ctx.beginPath()
    ctx.moveTo(sites[a].x,sites[a].y)
    ctx.lineTo(sites[b].x,sites[b].y)
    ctx.stroke()
  }
  ctx.lineWidth = 1.65
  ctx.strokeStyle = blue
  for (const [a,b] of edges) {
    ctx.globalAlpha = Math.min(.72,100/edges.length) * (.83+(sites[a].z+sites[b].z)/55)
    line(a,b)
  }
  // Draw a single representative above the complex so it stays traceable.
  ctx.globalAlpha = 1
  ctx.strokeStyle = red
  ctx.lineWidth = 3.8
  for (const [a,b] of cycle) line(a,b)
  for (const { x,y,z,i } of ordered) {
    const color = selected.has(i) ? red : blue
    const r = (selected.has(i) ? 7.3 : 6.2) * Math.sqrt(camera.zoom)
    ctx.globalAlpha = Math.min(1, .89+z/70)
    const shade = ctx.createRadialGradient(x-r*.32,y-r*.42,0,x,y,r)
    shade.addColorStop(0,light ? '#f6fbff' : '#ffffff')
    shade.addColorStop(.58,color)
    shade.addColorStop(1,selected.has(i) ? '#912434' : '#194684')
    circle(x,y,r)
    ctx.fillStyle = shade
    ctx.fill()
    ctx.strokeStyle = light ? '#ffffff' : '#10161e'
    ctx.lineWidth = 1.2
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  if (hovered != null) {
    const {x,y} = sites[hovered]
    const u = Math.min(width-40,Math.max(40,x)), v = y < 50 ? y+29 : y-29
    circle(x,y,12)
    ctx.strokeStyle = light ? '#14191e' : '#fff'
    ctx.stroke()
    ctx.fillStyle = light ? '#21252b' : '#edf2f8'
    ctx.beginPath()
    ctx.roundRect(u-34,v-14,68,28,5)
    ctx.fill()
    ctx.fillStyle = light ? '#ffffff' : '#10161e'
    ctx.font = '500 15px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(site(hovered),u,v+5)
  }
}

export default function PitCloud({ complex, epsilon, cycle }: Scene) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [camera, setCamera] = useState(initial)
  const [spheres, setSpheres] = useState(true)
  const [hover, setHover] = useState<number | null>(null)
  const drag = useRef({ x: 0, y: 0 })

  useEffect(() => {
    const canvas = ref.current!
    const draw = () => paint(canvas,{ complex, epsilon, cycle },camera,spheres,hover)
    draw()
    const observer = new MutationObserver(draw)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [complex, epsilon, cycle, camera, spheres, hover])

  function pick(e: React.PointerEvent<HTMLCanvasElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX-rect.left)*width/rect.width
    const y = (e.clientY-rect.top)*height/rect.height
    const dist = (p: {x:number;y:number}) => Math.hypot(p.x-x,p.y-y)
    const nearest = project(camera).sites.sort((a,b) => dist(a)-dist(b))[0]
    setHover(dist(nearest)<18 ? nearest.i : null)
  }

  return (
    <div className={styles.stage}>
      <div className={styles.tools}>
        <a href="https://www.rcsb.org/structure/1CRN" target="_blank" rel="noopener noreferrer">Crambin · 1CRN <ArrowUpRight size={13}/></a>
        <button type="button" aria-pressed={spheres} title="Show spheres of radius ε/2" onClick={() => setSpheres(!spheres)}>Spheres</button>
        <button type="button" aria-label="Zoom out" disabled={camera.zoom <= .75} onClick={() => setCamera({...camera,zoom:camera.zoom-.25})}><Minus size={16}/></button>
        <button type="button" aria-label="Zoom in" disabled={camera.zoom >= 2} onClick={() => setCamera({...camera,zoom:camera.zoom+.25})}><Plus size={16}/></button>
        <button type="button" aria-label="Reset view" onClick={() => setCamera(initial)}><RotateCcw size={15}/></button>
      </div>
      <canvas ref={ref} width={width*2} height={height*2} role="img" tabIndex={0}
        aria-label="Crambin Cα cloud. Drag or use arrow keys to rotate. Press Home to reset."
        onPointerDown={e => {
          drag.current = { x:e.clientX, y:e.clientY }
          e.currentTarget.setPointerCapture(e.pointerId)
          pick(e)
        }}
        onPointerMove={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return pick(e)
          setHover(null)
          const k = Math.PI/e.currentTarget.clientWidth
          const dy = (e.clientY-drag.current.y)*k, dx = (e.clientX-drag.current.x)*k
          setCamera(c => ({ ...c, yaw: c.yaw+dx, pitch: c.pitch+dy }))
          drag.current = { x:e.clientX, y:e.clientY }
        }}
        onPointerLeave={() => setHover(null)}
        onDoubleClick={() => setCamera(initial)}
        onKeyDown={e => {
          if (e.key === 'Home') { e.preventDefault(); setCamera(initial); return }
          if (!e.key.startsWith('Arrow')) return
          e.preventDefault()
          const dx = Number(e.key === 'ArrowRight')-Number(e.key === 'ArrowLeft')
          const dy = Number(e.key === 'ArrowDown')-Number(e.key === 'ArrowUp')
          setCamera(c => ({ ...c, yaw:c.yaw+.12*dx, pitch:c.pitch+.12*dy }))
        }}/>
      <div className={styles.stats}>
        <span><b>{points.length}</b> Cα sites</span>
        <span><b>{complex.edges.length}</b> edges</span>
        <span><b>{complex.triangles.length.toLocaleString('en-US')}</b> triangles</span>
        <span className={styles.hint}>Drag to rotate</span>
      </div>
    </div>
  )
}
