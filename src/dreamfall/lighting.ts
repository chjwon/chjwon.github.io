import * as T from 'three'
import { daylight } from './city'
import { checkpoints, faces, splitControls, type Fixture, type Path, type Space, type State } from './puzzle'

// Keep the key fixed in the city when gravity turns. The cool bounce light
// keeps the underside of a deck readable when it becomes the floor.
export function streetLights(scene: T.Scene) {
  const sky = new T.HemisphereLight()
  const key = new T.DirectionalLight()
  const rim = new T.DirectionalLight(0xc4e6ff, 1.08)
  rim.position.set(-6, -3, 4)
  scene.add(sky, key, rim)
  return (level: number, layer: number) => {
    const dawn = daylight(level)
    sky.color.setHex(layer === 1 ? 0xffecd1 : 0xc2d8f3)
    sky.groundColor.setHex(layer ? 0x83909f : 0x778aab)
    sky.intensity = layer ? 1.65 : 0.92 + 0.46 * dawn
    key.color.setHex(0xffcf98).lerp(new T.Color(0xfff3da), dawn)
    if (level === 16 || layer === 2) key.color.setHex(0xc5e5ff)
    key.intensity = 2.6 + dawn
    key.position.set(3.4 * Math.sin(2 * level) + 1.9, 1.1 + dawn, -5)
  }
}

// A single small light map per span, baked in metres. Avoid a shadow map and
// a separate point light/material variant per mark on mobile GPUs.
export function deckLight(p: State, path: Path, layout: Space) {
  const { start, end, face } = path
  const height = end - start
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = Math.ceil(height * 16)
  const c = canvas.getContext('2d')!
  c.fillStyle = '#050a12'
  c.fillRect(0, 0, canvas.width, canvas.height)
  // BoxGeometry maps the far (+s) edge of its top to the top texel.
  c.setTransform(16, 0, 0, -canvas.height / height, 64, (canvas.height * end) / height)
  const dawn = daylight(p.level)
  const index = faces.indexOf(face)
  const side = index === 1 || index === 2 ? -1 : 1
  const moon = p.level === 16
  const light = moon ? '#87bffa' : '#ffc683'
  // Patches of low, raking light broken by the uprights of the skyline.
  const sun = c.createLinearGradient(-4 * side, 0, 4 * side, 0)
  sun.addColorStop(0, '#00000000')
  sun.addColorStop(0.78, light)
  sun.addColorStop(1, '#00000000')
  c.save()
  c.transform(1, side * (0.48 + dawn * 0.36), 0, 1, 0, 0)
  c.globalAlpha = p.layer ? 0.16 : moon ? 0.53 : 0.41 + dawn * 0.2
  c.fillStyle = sun
  const shift = (p.level * 1.7 + index * 2.3) % 12
  for (let s = 12 * Math.floor((start - 9) / 12) + shift; s < end + 5; s += 12) {
    c.fillRect(-4, s, 8, 2.15)
    c.fillRect(-4, s + 2.38, 8, 0.53)
    c.fillRect(-4, s + 3.48, 8, 0.16)
  }
  c.restore()
  function pool(x: number, s: number, w: number, d: number, color: string) {
    c.save()
    c.globalCompositeOperation = 'lighter'
    c.translate(x, s)
    c.scale(w, d)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, color)
    g.addColorStop(0.38, color + '70')
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  for (const e of layout.edges) if (e.face === face) pool(e.dir * 3.45, e.s, 2.5, 2.8, '#6d7676')
  for (const [i, m] of checkpoints(p).entries()) {
    if (m.face !== face || m.s < start || m.s > end || p.marks & (1 << i)) continue
    pool(0, m.s, 4.9, 2.3, '#c77e20')
    for (const sign of [-1, 1]) pool(3.55 * sign, m.s, 1.3, 2.2, '#ec9833')
  }
  for (const f of layout.fixtures) {
    if (f.face !== face || f.s < start || f.s > end) continue
    const { x, inset } = stationPlacement(p, f)
    if (f.type === 'wheel') {
      pool(x, f.s + inset, 2.2, 2.7, '#059ebf')
      if (splitControls(p)) pool(-x, f.s + inset, 2.2, 2.7, '#059ebf')
    } else pool(x, f.s + inset, 2.1, 2.4, '#855a38')
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// Fixtures are mounted just beyond the point at which the player uses them.
// A single wheel on the left wall sits low enough to see from the floor.
export function stationPlacement(p: State, f: Fixture) {
  if (p.stage === 10 && f.type === 'card') return { x: 0, inset: 2.45 }
  if (f.type === 'stamp') return { x: -0.5, inset: 2.7 }
  if (f.type === 'fixed') return { x: 2.3, inset: 0.7 }
  const right = f.type === 'wheel' && f.face === 'L' && !splitControls(p)
  return { x: right ? 2.05 : -2.05, inset: 0.7 }
}
