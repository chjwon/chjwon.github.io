import { MathUtils, type PerspectiveCamera } from 'three'
import type { Chapter } from './mission'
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
}
