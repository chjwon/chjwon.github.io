import { MathUtils, type PerspectiveCamera } from 'three'
import type { Chapter, Mission } from './mission'
import { openings } from './story'

// A camera cut at each change of speaker. Keep the last shot at the player's
// position so taking control never rotates the view away from the objective.
type Shot = [number, number, number, number, number, number, number, number]
const shots: Record<Chapter, Shot[]> = {
  1: [
    [7.8, 1.22, 23, 8.1, 2.6, -6, 2.7, 56],
    [-2.5, 1.33, 24.25, -1, 2.25, 19, 2.03, 58],
    [-6.81, 1.26, -33.95, -7.55, 1.008, -35, 0.117, 36],
    [7.1, 1.25, -21, 10, 2, -41, 1.8, 49],
    [0, 1.75, 28, 0, 2, -9, 2.1, 53],
    [-4.9, 1.34, 16.2, -6.8, 1.3, 13, 0.85, 48],
  ],
  2: [
    [1.2, 1.32, 31, -0.4, 1.65, 20, 1, 58],
    [-5.7, 1.7, -18.7, -9, 1.58, -20, 0.46, 56],
  ],
  3: [
    [-3, 2.3, 19, 0, 2, 0, 1.25, 47],
    [0.12, 1.74, 4.3, 0, 1.33, 0, 0.22, 35],
    [-4.8, 1.57, 3.82, -3, 1.3, 1.5, 0.32, 46],
    [3, 2.3, -15.45, 0, 2.3, -24, 1.2, 51],
  ],
  4: [
    [2.7, 1.31, 43, 0, 1.45, 36, 0.8, 49],
    [-3.3, 1.1, 29, 0, 1.78, 35, -0.85, 49],
    [4.87, 1.26, 26.6, 4, 0.87, 25, 0.21, 46],
    [3.7, 2.8, 28, 8, 3.25, 17, 1.75, 48],
  ],
  5: [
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
  if (chapter === 1 && beat >= 1 && beat < 2) {
    // Track the last live tube. The drone turns to face the camera as
    // the emergency bank comes back and the lens pushes in on its optic.
    const lock = MathUtils.smoothstep(f, 0.23, 0.89)
    const elapsed = (f - 0.237) * 4.4
    const jolt = elapsed < 0 ? 0 : Math.sin(elapsed * 49) * Math.exp(-elapsed * 6)
    camera.position.x += 0.68 * lock
    camera.position.y += 0.28 * lock + 0.042 * jolt
    // Cut to a short telephoto shot as the aperture opens. Bring the
    // gimbal to the centre without driving the wings off a narrow screen.
    const close = reduceMotion ? 0 : MathUtils.smoothstep(f, 0.59, 0.96)
    camera.position.z -= close * 1.13
    camera.position.y += close * 0.36
    camera.position.x += close * 0.31
    camera.lookAt(-2.37 + 1.37 * lock, 2.66 - 0.41 * lock, 17.55 + 1.45 * lock)
    camera.rotateZ(0.016 * jolt)
    camera.fov = Math.max(
      lens - 13 * lock - 7 * close,
      Math.min(84, MathUtils.radToDeg(2 * Math.atan(1.04 / (camera.aspect * (camera.position.z - 19))))),
    )
  }
  if (chapter === 1 && beat >= 2 && beat < 3) {
    const glide = MathUtils.smoothstep(f, 0, 1)
    camera.position.x -= 0.35 * glide
    camera.position.y -= 0.1 * glide
    camera.lookAt(tx, ty, tz)
    camera.fov = Math.max(36 - 4 * glide, Math.min(68, 22 / camera.aspect))
  }
  if (chapter === 3 && beat >= 1 && beat < 2) {
    // Keep all three hostages in the scanner shot on a portrait phone.
    camera.fov = Math.max(camera.fov, MathUtils.radToDeg(2 * Math.atan(1.65 / (camera.position.z * camera.aspect))))
  }
  if (chapter === 5 && beat < 1 && camera.aspect < 1.25) {
    camera.lookAt(2.85, 1.67, 47.52)
    camera.fov = Math.max(camera.fov, MathUtils.radToDeg(2 * Math.atan(1.62 / (3 * camera.aspect))))
  }
}

// Each exchange has two shots. Keep the actual patients, bus and doors
// from the completed level in frame, with the simulation clock stopped.
const departures: Record<Chapter, Shot[]> = {
  1: [
    [6.3, 1.43, -26, 10.3, 1.98, -39, 0.96, 60],
    [7.25, 1.31, -19, 10.5, 2, 5, -1.7, 54],
  ],
  2: [
    [-1.86, 1.55, -40.5, 1.2, 1.38, -38.65, -0.56, 44],
    [-0.45, 1.53, -35.7, 0.38, 1.94, -42, 1.18, 53],
  ],
  3: [
    [-3.35, 1.57, -18.52, 0, 1.76, -25, 1.17, 56],
    [-2.22, 1.34, -25.5, 0.21, 1.43, -29.84, 0.69, 53],
  ],
  4: [
    [3.4, 1.66, -37.14, 0.12, 1.95, -43.66, 0.85, 44],
    [-3.51, 1.12, -51.66, 0.28, 1.47, -44, -0.86, 49],
  ],
  5: [
    [-1.65, 1.38, -32, 0.52, 1.65, -41, 2.9, 58],
    [-3.2, 3.16, -38.8, 0.57, 2.2, -47, 1.3, 52],
  ],
}
export function directDeparture(camera: PerspectiveCamera, chapter: Chapter, t: number, reduceMotion: boolean) {
  const beat = t * 2
  const [x, y, z, tx, ty, tz, push, lens] = departures[chapter][Math.min(1, Math.floor(beat))]
  const f = reduceMotion ? 0.4 : MathUtils.smoothstep(beat % 1, 0, 1)
  camera.position.set(x, y, z - push * f)
  camera.lookAt(tx, ty, tz)
  camera.fov = lens - f * 3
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
  } else if (t >= 3.03) {
    const f = reduceMotion ? 0.5 : MathUtils.smoothstep(t, 3.03, 4.25)
    camera.position.set(-2 + 1.8 * f, 5.9, -6 - 1.3 * f)
    camera.lookAt(7, 2.9, -17)
    camera.fov = 53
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
