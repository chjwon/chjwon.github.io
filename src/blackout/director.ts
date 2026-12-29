import { MathUtils, type PerspectiveCamera } from 'three'
import { collapseHits, stepImpacts, type Chapter, type Mission } from './mission'
import { arrival, northLane } from './crossing'
import { openings, windowBeat, crossingSeconds } from './story'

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
    [-4.67, 1.63, -18.64, -8.85, 1.61, -20, 0.47, 53],
  ],
  3: [
    [-3, 2.3, 19, 0, 2, 0, 1.25, 47],
    [-0.15, 1.569, 1.45, -0.11, 1.546, 0.04, 0, 31],
    [-4.39, 1.43, 3.43, -2.76, 1.35, 1.39, 0.31, 41],
    [3, 2.3, -15.45, 0, 2.3, -24, 1.2, 51],
  ],
  4: [
    [5.56, 1.38, 43.32, 2.23, 1.85, 34, 1.43, 54],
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
  if (!shot) return 0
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
    // Follow the service hatch down to the catch, then pull back to
    // frame the turning patrol. On a phone centre the patrol earlier.
    const wide = MathUtils.smoothstep(camera.aspect, 0.45, 1.35)
    const handoff = reduceMotion ? 1 : MathUtils.smoothstep(f, 0.302, 0.638)
    const track = reduceMotion ? 1 : MathUtils.smoothstep(f, 0.305, 0.55 + 0.088 * wide)
    const falling = MathUtils.smoothstep(elapsed, 0.04, 0.58)
    camera.position.x += (1 - handoff) * (-1.62 + 0.64 * f)
    camera.position.y += (1 - handoff) * (1.11 - 0.54 * falling)
    camera.position.z -= (1 - handoff) * (3.02 + 0.65 * wide)
    const frame = MathUtils.lerp(1, lock, wide)
    camera.lookAt(
      MathUtils.lerp(-3.26 - 0.22 * falling, -2.37 + 1.37 * frame, track),
      MathUtils.lerp(4.08 - 0.85 * falling, 2.66 - 0.41 * frame, track),
      MathUtils.lerp(17.56, 17.55 + 1.45 * frame, track),
    )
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
  if (chapter === 3 && beat < 1) {
    // Rack down from the suspended clock to the three captives. Preserve
    // breathing room below the scanner for the subtitle on narrow screens.
    const move = reduceMotion ? 1 : MathUtils.smoothstep(f, 0.023, 0.91)
    const tilt = reduceMotion ? 1 : MathUtils.smoothstep(f, 0.115, 0.78)
    const portrait = 1 - MathUtils.smoothstep(camera.aspect, 0.58, 1.33)
    camera.position.set(-2.14 + 0.91 * move, 4.47 - 2.43 * move, 8.33 + 3.1 * move)
    const y = 5.45 - 3.21 * tilt
    camera.lookAt(0, y, 0)
    camera.fov = 26 + 15 * move + portrait * (17 + 4 * move)
    return Math.hypot(camera.position.x, camera.position.y - y, camera.position.z)
  }
  if (chapter === 3 && beat >= 1 && beat < 2) {
    // The captain raises the exit key just as Yunji mentions it. A
    // portrait frame starts inside the barrier, clear of its warning sign.
    const wide = MathUtils.smoothstep(camera.aspect, 0.92, 1.56)
    const reveal = MathUtils.smoothstep(f, 0.02, 0.54)
    const pass = MathUtils.smoothstep(f, 0.64, 0.97)
    const span = wide * (1 - reveal)
    camera.position.set(
      x + 0.36 * span + 0.31 * (1 - reveal) - 0.15 * pass,
      y + 0.09 * span - 0.139 * (1 - reveal),
      z + 1.77 * span + 0.27 * (1 - reveal),
    )
    const hand = tx * (1 - span) - 0.1 * pass
    camera.lookAt(hand, ty - 0.106 * (1 - reveal) - 0.12 * pass, tz)
    camera.fov = Math.max(lens + 2 * span + 3 * pass, Math.min(65, (24 + 2 * pass) / camera.aspect))
    return Math.hypot(camera.position.x - hand, camera.position.z - 0.16 * reveal)
  }
  if (chapter === 4 && beat >= 1 && beat < 2) {
    // Rise out of the headlight beam and come in alongside the driver's
    // seat as Minjae speaks. Keep focus on the windscreen, not the rear bay.
    const glide = MathUtils.smoothstep(f, 0.02, 0.97)
    const target = -0.16 - 0.3 * glide
    camera.position.set(-3.28 + 1.99 * glide, 1.08 + 0.77 * glide, 28.58 + 1.43 * glide)
    camera.lookAt(target, 1.74 + 0.16 * glide, 32.85)
    camera.fov = Math.max(49 - 13 * glide, Math.min(66, 32 / camera.aspect))
    return Math.hypot(camera.position.x - target, camera.position.z - 32.85)
  }
  if (chapter === 5 && beat < 1 && camera.aspect < 1.25) {
    camera.lookAt(2.85, 1.67, 47.52)
    camera.fov = Math.max(camera.fov, MathUtils.radToDeg(2 * Math.atan(1.62 / (3 * camera.aspect))))
  }
  // Keep the cast, console and rescue equipment sharp. The final shot
  // always returns full depth to the playable camera.
  return chapter !== 1 && lens < 57
    ? Math.hypot(camera.position.x - tx, camera.position.y - ty, camera.position.z - tz)
    : 0
}

// Follow the umbrella up to his face without cutting away as he answers.
// Narrow screens centre him earlier so the exchange reads in portrait.
export function directReunion(camera: PerspectiveCamera, t: number, reduced: boolean) {
  const ease = MathUtils.smoothstep
  const push = reduced ? 0.68 : ease(t, 0.04, 0.91)
  const pan = reduced ? 0.76 : ease(t, 0.18, 0.72)
  const glance = reduced ? 0.23 : ease(t, 0.098, 0.321) - ease(t, 0.366, 0.594)
  const wide = ease(camera.aspect, 0.49, 1.28)
  const z = -20.28 + 0.27 * (1 - pan) * wide - 0.19 * glance + 0.07 * (1 - wide) * pan
  const y = 1.237 + 0.158 * pan - 0.206 * glance
  camera.position.set(-6.31 - 1.14 * push, 1.323 + 0.115 * pan, -20.81 + 0.723 * push)
  camera.lookAt(-8.43, y, z)
  camera.fov = Math.max(37 - 11.2 * push, Math.min(67, (29 - 6 * push) / camera.aspect))
  return Math.hypot(camera.position.x + 8.43 - glance * 0.24, camera.position.y - y, camera.position.z - z)
}

// Each exchange has two shots. Keep the actual patients, bus and doors
// from the completed level in frame, with the simulation clock stopped.
const departures: Record<Exclude<Chapter, 5>, Shot[]> = {
  1: [
    [6.3, 1.43, -26, 10.3, 1.98, -39, 0.96, 60],
    [7.25, 1.31, -19, 10.5, 2, 5, -1.7, 54],
  ],
  2: [
    [1.81, 1.38, -39.87, 1.15, 1.335, -38.98, -0.22, 41],
    [3.29, 1.38, -36.28, 1.2, 1.58, -40.16, 0.36, 49],
  ],
  3: [
    [-3.35, 1.57, -18.52, 0, 1.76, -25, 1.17, 56],
    [-2.22, 1.34, -25.5, 0.21, 1.43, -29.84, 0.69, 53],
  ],
  4: [
    [3.4, 1.66, -37.14, 0.12, 1.95, -43.66, 0.85, 44],
    [-3.51, 1.12, -51.66, 0.28, 1.47, -44, -0.86, 49],
  ],
}
export function directDeparture(
  camera: PerspectiveCamera,
  chapter: Chapter,
  t: number,
  reduceMotion: boolean,
  closeReady = false,
) {
  // Keep the camera on the glass as Seojin starts to answer. The
  // reverse shot lands on the promise to cross, after both hands part.
  const beat = chapter === 4 && closeReady ? windowBeat(t) : t * 2
  const f = reduceMotion ? 0.4 : MathUtils.smoothstep(beat % 1, 0, 1)
  if (chapter === 5) {
    const south = beat < 1
    // A single cut on the passing tail of 07. The second camera clears
    // the lowered barrier and sees the receiving team on the kerb side.
    if (south) {
      camera.position.set(reduceMotion ? -0.76 : -1.58 - 0.52 * f, 1.51 + 0.08 * f, -53.98 - 0.69 * f)
      camera.lookAt(northLane, 1.75, reduceMotion ? -47.2 : arrival(t * 8) - 1.55)
      camera.fov = Math.max(34 + 12 * f, Math.min(79, 38 / camera.aspect))
    } else {
      camera.position.set(
        6.62 - 1.14 * f,
        2.15 - 0.82 * f,
        -50.42 - 2.83 * f + 1.67 * (1 - MathUtils.smoothstep(camera.aspect, 0.44, 1.18)),
      )
      camera.lookAt(4.29 + 0.25 * f, 1.79, -57.36 - 0.84 * f)
      camera.fov = Math.max(52 - f * 4, Math.min(87, 68 / camera.aspect))
    }
    return 0
  }
  const [x, y, z, tx, ty, tz, push, lens] = departures[chapter][Math.min(1, Math.floor(beat))]
  camera.position.set(x, y, z - push * f)
  camera.lookAt(tx, ty, tz)
  camera.fov = lens - f * 3
  if (chapter === 3 && beat >= 1 && closeReady && !reduceMotion) {
    const seconds = t * crossingSeconds
    const narrow = 1 - MathUtils.smoothstep(camera.aspect, 0.52, 1.27)
    // Follow the yellow umbrella to the threshold. The cut is on the
    // glove reaching the rail, as the passenger takes the first step.
    if (seconds < 5.25) {
      const rise = MathUtils.smoothstep(seconds, 4, 5.45)
      camera.position.set(-2.18 + 0.87 * rise, 0.76 + 0.49 * rise, -25.98 - 0.72 * rise)
      camera.lookAt(0.06 + 0.12 * narrow, 1.37 + 0.21 * rise, -29.73 - 0.69 * rise)
      camera.fov = Math.max(53 - 6 * rise, Math.min(86, 40 / camera.aspect))
      return 3.56
    }
    // Back up the aisle ahead of the pair. Stay beside the father,
    // out of the sweep of his umbrella. Smooth the pitch over both
    // hinges so the lens doesn't inherit individual steps.
    if (seconds < 6.89) {
      const z = -19.35 - seconds * 1.71
      const height = 0.59 * MathUtils.smoothstep(-z, 28.11, 30.34)
      const push = MathUtils.smoothstep(seconds, 5.22, 6.77)
      camera.position.set(0.58 - 0.11 * push, 1.18 + 0.426 * push + height, z - 1.25 + 0.19 * push)
      camera.lookAt(0.113 - 0.017 * narrow, 1.37 + 0.142 * push + height, z - 0.077)
      camera.fov = Math.max(55 - 7 * push, Math.min(101, 47 / camera.aspect))
      return 1.23 - push * 0.19
    }
  }
  // Land back on the coach number. Hold this wide shot throughout
  // the climb for reduced motion and while the cast is still loading.
  if (chapter === 3 && beat >= 1) {
    camera.position.x += 1.61 * f
    camera.position.y += 0.23 * f
    camera.lookAt(0.14 - 0.19 * f, 1.32 + 0.37 * f, -29.48 - 1.92 * f)
    camera.fov = Math.max(54 - 6 * f, Math.min(84, 41 / camera.aspect))
  }
  if (chapter === 3 && beat < 1) camera.fov = Math.max(camera.fov, Math.min(85, 37 / camera.aspect))
  if (chapter === 2) {
    camera.fov = Math.max(camera.fov, Math.min(76, 43 / camera.aspect))
    return Math.hypot(camera.position.x - tx, camera.position.y - ty, camera.position.z - tz)
  }
  if (chapter === 4 && beat < 1 && closeReady) {
    // Look through the fourth bay as he finds her light. The bus stops
    // at -44 m. Stay on the passenger side of the glass for the close-up.
    const slide = reduceMotion ? 0.72 : MathUtils.smoothstep(beat, 0, 0.753)
    camera.position.set(2.765 - 0.68 * f, 1.797 + 0.147 * f, -41.75 - 0.86 * slide - 0.05 * f)
    camera.lookAt(0.944, 1.854 + 0.083 * f, -42.717 + 0.116 * slide)
    camera.fov = Math.max(30 - 5.4 * f, Math.min(82, 32 / camera.aspect))
    // Settle on the touching palms, then return to his eyes for the reply.
    const focus = reduceMotion ? 0 : MathUtils.smoothstep(t * crossingSeconds, 3.01, 3.61) -
      MathUtils.smoothstep(t * crossingSeconds, 3.83, 4.38)
    return Math.hypot(camera.position.x - 0.995 - 0.31 * focus, camera.position.z + 42.74 - 0.21 * focus)
  }
  return 0
}

// Stay in the carrier's frame for the mechanical reveal, then cut to the
// intact side of the deck so the player can see the route that survives.
export function directCollapse(camera: PerspectiveCamera, m: Mission, reduceMotion: boolean) {
  const b = m.boss!
  const t = m.collapseAge
  const ease = MathUtils.smoothstep
  const narrow = Math.max(0, 1 / camera.aspect - 0.8)
  // Each impact displaces the camera at contact, never before it. Fixed
  // camera beats remain in the same order with motion reduction enabled.
  const strike = (time: number) => {
    const elapsed = t - time
    return reduceMotion || elapsed < 0 ? 0 : Math.exp(-10 * elapsed) * Math.sin(54 * elapsed)
  }
  if (t < 1.85) {
    const f = reduceMotion ? 1 : ease(t, 0, 1.82)
    const x = -2.45 + 3.68 * f
    const z = 7.58 + 3.16 * f + Math.min(2.45, narrow * 3.6)
    const c = Math.cos(b.yaw),
      s = Math.sin(b.yaw)
    camera.position.set(MathUtils.clamp(b.x + c * x + s * z, -7.7, 7.7), b.y - 0.52 - 0.9 * f, b.z - s * x + c * z)
    camera.lookAt(b.x + 0.55 * s, b.y + 0.34 - 0.48 * f, b.z + 0.55 * c)
    // Preserve the tops of the extended launchers inside the letterbox.
    const clearance = MathUtils.radToDeg(2 * Math.atan(5.53 / ((z - 1.5) * camera.aspect)))
    camera.fov = Math.max(54.5 - 5.5 * f + 1.45 * strike(1.025), clearance)
    return z - 1.39
  }
  if (t < 3.03) {
    const f = reduceMotion ? 0.5 : ease(t, 1.85, 3.03)
    const shock = strike(collapseHits[0]) - 0.7 * strike(collapseHits[1])
    // Track the cut across the centre lane, from the near truss to the far one.
    camera.position.set(-4.6 + 1.36 * f, 4.44 - f * 0.88 + shock * 0.18, 10 - 0.85 * f + narrow * 9)
    camera.lookAt(3.85 - 4.3 * f, 3.32 - 1.52 * f, -0.4 - 3.3 * f)
    camera.rotateZ(0.021 * shock)
    camera.fov = 59 + 3 * shock + Math.min(16, 16 * narrow)
  } else {
    const f = reduceMotion ? 0.55 : ease(t, 3.03, 4.25)
    const settle = strike(stepImpacts[0]) + 0.91 * strike(stepImpacts[1]) + 0.78 * strike(stepImpacts[2])
    // Hold the first foothold in the open lower-right corner. A slight
    // advance reveals the shuttered eye beyond the last landing.
    camera.position.set(-3.48 + 2.15 * f, 5.24 + 0.8 * f + settle * 0.094, -5.2 - 0.83 * f + 3.4 * narrow)
    camera.lookAt(6.87 - 0.95 * f, 3.18 - 0.28 * f, -16.71 - 1.64 * f)
    camera.rotateZ(0.009 * settle)
    camera.fov = 54 - 4.2 * f + Math.min(38, 44 * narrow)
  }
  return 0
}
