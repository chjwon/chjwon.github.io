import * as T from 'three'
import type { WeaponState } from './weapon'

// The knife and fist share a transform. +Y runs from the pommel to the tip.
// Phase, grip centre (mm), pitch, wrist twist, roll (radians), off-hand tuck.
type Key = [number, number, number, number, number, number, number, number]
const guard: Key = [0, 169, -117, -317, -0.59, 0.02, 0.51, 0]
const lowGuard: Key = [1, 15, -154, -314, -0.59, -0.17, 1.15, 0.68]
const rest: Key = [...guard]
rest[0] = 1

// The hand leads the cut, then the wrist rolls through it. At phase 0.36
// the cutting edge (or the point of the thrust) passes through the reticle.
const attacks: Key[][] = [
  [
    guard,
    [0.14, 229, -78, -292, -0.47, -0.07, 0.27, 0.19],
    [0.23, 203, -58, -358, -0.51, -0.15, 0.1, 0.51],
    [0.36, 78, -111, -459, -0.78, -0.22, 0.6, 0.93],
    [0.49, -64, -119, -442, -0.6, -0.23, 1.28, 1],
    [0.64, -91, -128, -379, -0.47, -0.34, 1.55, 1],
    [0.8, -50, -161, -340, -0.54, -0.24, 1.43, 0.91],
    lowGuard,
  ],
  [
    guard,
    [0.16, -57, -162, -355, -0.59, -0.09, 1.36, 0.9],
    [0.25, -28, -129, -414, -0.73, 0.0, 1.22, 0.93],
    [0.36, 89, -90, -447, -0.85, 0.03, 0.78, 0.79],
    [0.5, 202, -58, -378, -0.66, 0.04, 0.02, 0.48],
    [0.61, 232, -66, -327, -0.53, -0.18, -0.18, 0.34],
    [0.8, 185, -125, -287, -0.61, -0.11, 0.23, 0.06],
    rest,
  ],
  [
    guard,
    [0.13, 203, -144, -281, -0.77, -0.05, 0.66, 0.32],
    [0.23, 149, -113, -384, -0.94, -0.13, 0.74, 0.71],
    [0.36, 93, -90, -547, -1.04, -0.48, 0.84, 0.96],
    [0.42, 87, -89, -561, -1.065, -0.63, 0.81, 1],
    [0.55, 101, -96, -491, -1.05, -0.48, 0.71, 0.92],
    [0.76, 163, -147, -305, -0.75, 0.15, 0.59, 0.32],
    [0.89, 177, -124, -296, -0.55, 0.06, 0.48, 0.07],
    rest,
  ],
]

// Cubic Hermite interpolation on uneven keys keeps velocity continuous
// through impact. Stop each channel only where its direction reverses.
function sample(keys: Key[], t: number, from: Key, out: Key) {
  let i = 1
  while (i < keys.length - 1 && t > keys[i][0]) i++
  const a = i === 1 ? from : keys[i - 1]
  const b = keys[i]
  const prev = i <= 2 ? from : keys[i - 2]
  const next = keys[i + 1] ?? b
  const span = b[0] - a[0]
  const u = (t - a[0]) / span
  const ease = u * u * (3 - 2 * u)
  for (let k = 1; k < out.length; k++) {
    const d = b[k] - a[k]
    const start = d * (a[k] - prev[k]) > 0 ? (b[k] - prev[k]) / (b[0] - prev[0]) : 0
    const end = d * (next[k] - b[k]) > 0 ? (next[k] - a[k]) / (next[0] - a[0]) : 0
    out[k] = a[k] + d * ease + span * u * (1 - u) * ((1 - u) * start - u * end)
  }
}

const { lerp, smoothstep } = T.MathUtils

export function createKnifeMotion(left: T.Group, right: T.Group) {
  const pose: Key = [...guard]
  const from: Key = [...guard]
  let lastPhase = 0,
    lastStrike = -1,
    recovery = 0

  return (s: WeaponState, walk: number, raise: number, settle: number) => {
    const t = s.slash
    // End the forehand across the body. A connected backhand starts there,
    // while releasing the trigger eases back to guard on its own clock.
    if (raise >= 0.99) recovery = 0
    if (!t && !lastPhase) recovery = Math.max(0, recovery - s.dt / 0.21)
    if (!t || !lastPhase || t < lastPhase || s.strike !== lastStrike) {
      const carry = smoothstep(recovery, 0, 1)
      for (let i = 1; i < from.length; i++) from[i] = lerp(guard[i], lowGuard[i], carry)
    }
    // Only a real collision briefly checks the wrist in the follow-through.
    const recoil = s.kick * (smoothstep(t, 0.36, 0.44) - smoothstep(t, 0.55, 0.8))
    sample(attacks[s.strike], t - 0.09 * recoil, from, pose)
    if (t) recovery = s.strike === 0 ? 1 : 0
    lastPhase = t
    lastStrike = s.strike

    const [, x, y, z, pitch, twist, roll, tuck] = pose
    const narrow = Math.min(1, s.aspect / 1.45)
    const throwArc = Math.sin(Math.PI * s.grenade)
    const impact = smoothstep(t, 0.23, 0.36) - smoothstep(t, 0.37, 0.55)
    const free = 1 - impact
    // Bring a wide guard inboard in portrait, with room to reach out as
    // the arm extends. Match blade azimuth and elevation to that reach.
    const width = lerp(narrow, 1, 0.35 * smoothstep(-z, 320, 560))
    const side = Math.sin(roll) * width
    const up = Math.cos(roll) + (1 - width) * 0.54 * smoothstep(roll, 0.82, 1.49)
    const tilt = width === 1 ? pitch : -Math.acos(Math.min(1, Math.cos(pitch) * Math.hypot(side, up)))
    const angle = width === 1 ? roll : Math.atan2(side, up)
    const breath = Math.sin(s.time * 2)
    const drift = Math.sin(walk) * s.move
    const bob = Math.cos(2 * walk) * s.move
    const run = s.sprint * free
    right.position.set(
      (x + (8 * drift - 10 * s.swayX) * free - 32 * run) * width,
      y +
        (-32 * (1 - narrow) - 7 * bob + 3 * breath + 4 * s.crouch - 8 * s.swayY) * free -
        52 * run -
        220 * throwArc -
        299 * raise +
        8 * settle +
        23 * recoil,
      z + 11 * run + 11 * drift * free + 60 * recoil,
    )
    right.rotation.set(
      tilt - 0.12 * run + 0.024 * breath * free - 0.47 * raise + 0.27 * recoil,
      twist - 0.05 * s.swayX * free,
      angle + (0.04 * drift - 0.04 * s.swayX) * free + 0.6 * run * narrow - 0.79 * raise,
      'ZXY',
    )
    left.position.set(
      (-164 + 8 * drift - 62 * tuck) * narrow,
      -149 - 38 * (1 - narrow) - 3 * breath - 6 * bob - 31 * run - 65 * tuck - 202 * raise + 65 * throwArc,
      -321 - 4 * drift + 83 * tuck - 61 * throwArc,
    )
    left.rotation.set(
      0.61 + 0.04 * breath - 0.32 * tuck - 0.98 * throwArc,
      -0.63 + 0.04 * drift + 0.34 * tuck,
      -0.98 - 0.04 * breath + 0.43 * tuck,
      'YXZ',
    )
    return impact
  }
}
