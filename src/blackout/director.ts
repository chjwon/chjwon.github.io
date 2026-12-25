import { MathUtils, type PerspectiveCamera } from 'three'
import type { Chapter, Mission } from './mission'
import { openings } from './story'

// A camera cut at each change of speaker. Keep the last shot at the player's
// position so taking control never rotates the view away from the objective.
type Shot = [number, number, number, number, number, number, number, number]
const shots: Record<Chapter, Shot[]> = {
  1: [
    [7.8, 1.22, 23, 8.1, 2.6, -6, 2.7, 56],
    [-2.5, 1.5, 23.6, -1, 2.2, 19, 1.05, 49],
    [-6.75, 1.36, -33.9, -7.55, 1.02, -35, 0.22, 45],
    [7.1, 1.25, -21, 10, 2, -41, 1.8, 49],
    [0, 1.75, 28, 0, 2, -9, 2.1, 53],
  ],
  2: [
    [1.2, 1.32, 31, -0.4, 1.65, 20, 1, 58],
    [-5.7, 1.7, -18.7, -9, 1.58, -20, 0.46, 56],
  ],
  3: [
    [2.7, 1.31, 43, 0, 1.45, 36, 0.8, 49],
    [-3.3, 1.1, 29, 0, 1.78, 35, -0.85, 49],
  ],
  4: [
    [0.24, 1.52, 50.45, 2.52, 1.57, 46.38, 0.61, 54],
    [3.8, 1.1, 14, -7, 2.5, -15, 2, 53],
    [-4.3, 2.1, -16, 0, 4, -27, 1.25, 44],
  ],
}
export function direct(camera: PerspectiveCamera, chapter: Chapter, t: number, reduceMotion: boolean) {
  const beat = t * openings[chapter].length
  const shot = shots[chapter][Math.floor(beat)]
  if (!shot) return
  const [x, y, z, tx, ty, tz, push, lens] = shot
  const f = reduceMotion ? 0.4 : beat % 1
  camera.position.set(x, y, z - push * f)
  camera.lookAt(tx, ty, tz)
  camera.fov = lens - MathUtils.smoothstep(f, 0, 1) * 3
  if (chapter === 4 && beat < 1 && camera.aspect < 1.25) {
    camera.lookAt(2.85, 1.67, 47.52)
    camera.fov = Math.max(camera.fov, MathUtils.radToDeg(2 * Math.atan(1.62 / (3 * camera.aspect))))
  }
}

// Stay in the carrier's frame for the mechanical reveal, then cut to the
// intact side of the deck so the player can see the route that survives.
export function directCollapse(camera: PerspectiveCamera, m: Mission, reduceMotion: boolean) {
  const b = m.boss!
  const t = m.collapseAge
  if (t < 1.85) {
    const f = reduceMotion ? 1 : MathUtils.smoothstep(t, 0, 1.82)
    const x = -2 + 2.8 * f
    const z = 6.1 + 3.93 * f + Math.min(2.4, Math.max(0, 6.1 / camera.aspect - 3.9) * 2.1)
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw)
    camera.position.set(MathUtils.clamp(b.x + c * x + s * z, -7.7, 7.7), b.y - 0.7 - 0.65 * f, b.z - s * x + c * z)
    camera.lookAt(b.x + 0.55 * s, b.y - 0.22, b.z + 0.55 * c)
    camera.fov = Math.max(48, MathUtils.radToDeg(2 * Math.atan(5.5 / ((z - 1.5) * camera.aspect))))
  } else {
    const f = reduceMotion ? 0.5 : MathUtils.smoothstep(t, 1.85, 4.25)
    const shock = reduceMotion ? 0 : Math.exp(-4 * Math.abs(t - 2.65)) + 0.68 * Math.exp(-5 * Math.abs(t - 2.95))
    camera.position.set(
      -3.8 + 1.6 * f,
      5 - 1.8 * f + shock * 0.16 * Math.sin(t * 79),
      10 - f * 1.7 + Math.max(0, 8 / camera.aspect - 6),
    )
    camera.lookAt(2.8 - 2.2 * f, 3.4 - 2.52 * f, -0.6 - 2.6 * f)
    camera.rotateZ(0.019 * shock * Math.sin(t * 72))
    camera.fov = 58 + 4 * shock
  }
}
