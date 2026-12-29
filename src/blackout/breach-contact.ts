import * as T from 'three'
import type { BreachPod, Point } from './mission'

// podTrace extends the three discharge leads over the last 645 mm at
// 4.3/s. Each weld starts at its own lead's position on the coach skin.
const seat = 1 / 4.3
const count = 39
const filings = Array.from({ length: count }, (_, i) => {
  const delay = (i * 7 % 19) * 0.004
  const angle = (i % 3) * Math.PI * 2 / 3 + (seat + delay) * 1.4
  const fan = angle + Math.sin(i * 37.1) * 1.39
  const speed = 2.1 + (i * 13 % 17) * 0.33
  return {
    delay, life: 0.11 + (i * 9 % 16) * 0.012,
    y: 0.42 * Math.cos(angle), z: 0.42 * Math.sin(angle),
    vx: 0.55 + (i * 3 % 11) * 0.28,
    vy: speed * Math.cos(fan), vz: speed * Math.sin(fan),
    width: i % 4 ? 0.006 : 0.012,
  }
})

// A single strip batch on the housing's existing material. The relay
// clock drives both drag and cooling, including after a seek or slow frame.
export function breachContact(material: T.MeshStandardMaterial, channels: number) {
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(count * 12), 3).setUsage(T.DynamicDrawUsage)
  const color = new T.BufferAttribute(new Float32Array(count * 4 * channels).fill(1), channels).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  const indices: number[] = []
  for (let i = 0; i < count * 4; i += 4) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geometry.setIndex(indices)
  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'BreachWeld'
  mesh.visible = mesh.frustumCulled = false
  const flight = new T.Vector3(), tip = new T.Vector3(), width = new T.Vector3()
  function update(p: BreachPod, eye: Point, calm: boolean) {
    const time = p.age - p.flight - seat
    mesh.visible = false
    if (calm || p.aim !== 'bus' || time < 0 || time > 0.37) return
    let v = 0
    const side = Math.sign(p.x)
    for (const f of filings) {
      const t = time - f.delay
      if (t <= 0 || t >= f.life) continue
      const drag = Math.exp(-3.8 * t)
      const travel = (1 - drag) / 3.8
      tip.set(side * (1.33 + f.vx * travel), p.y + f.y + f.vy * travel - 4.9 * t * t, p.z + f.z + f.vz * travel)
      flight.set(side * f.vx * drag, f.vy * drag - 9.8 * t, f.vz * drag)
      const heat = 1 - t / f.life
      width.subVectors(tip, eye).cross(flight).setLength(f.width * (0.45 + heat))
      flight.multiplyScalar(Math.min(t, 0.036))
      position.setXYZ(v, tip.x, tip.y, tip.z)
      tip.addScaledVector(flight, -0.18)
      position.setXYZ(v + 1, tip.x - width.x, tip.y - width.y, tip.z - width.z)
      position.setXYZ(v + 2, tip.x + width.x, tip.y + width.y, tip.z + width.z)
      tip.addScaledVector(flight, -0.82)
      position.setXYZ(v + 3, tip.x, tip.y, tip.z)
      // Negative blue is reserved for hot metal. The Blender asset's
      // unsigned vertex colours cannot accidentally select this path.
      color.setXYZ(v, heat, 1, -1)
      color.setXYZ(v + 1, heat, 0.72, -1)
      color.setXYZ(v + 2, heat, 0.72, -1)
      color.setXYZ(v + 3, heat, 0, -1)
      v += 4
    }
    geometry.setDrawRange(0, v / 4 * 6)
    mesh.visible = v > 0
    position.needsUpdate = color.needsUpdate = mesh.visible
  }
  return { mesh, update }
}
