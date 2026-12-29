import * as T from 'three'
import type { walker } from './evacuees'
import { solveAnkles } from './escort'

const { clamp, lerp, smoothstep: ease } = T.MathUtils
type Walker = ReturnType<typeof walker>

export const route = [
  { x: -0.94, z: 0.08, lane: 0.28, post: -1.62, end: 23.82, delay: 0.49, speed: 4.57, turn: -1 },
  { x: 0, z: -0.24, lane: 1.07, post: 1.66, end: 23.95, delay: 0.87, speed: 4.34, turn: 1 },
  { x: 0.94, z: 0.16, lane: 1.91, post: 1.17, end: 28.31, delay: 0, speed: 4.83, turn: 1 },
]
const slope = 0.59 / 1.63
export const ramp = (z: number) => 0.59 * clamp((-z - 28.4) / 1.63, 0, 1)

function roundHinge(distance: number) {
  const span = 0.24
  return Math.max(0, span - Math.abs(distance)) ** 2 / (4 * span)
}

// Store footprints in ramp coordinates. The front foot can already be
// climbing while the rear foot still carries weight on the concourse.
export function passengerLane(i: number, z: number) {
  return lerp((i - 1) * 0.43, i === 2 ? -0.265 : 0.055, ease(-z, 24, 27.64))
}

export function runnerLane(i: number, z: number) {
  const r = route[i]
  const d = r.z - z
  return lerp(lerp(r.x, r.lane, ease(d, 3, 12)), r.post, ease(d, 16, 23))
}

export const aisle = () => 0.368
// Integrate the slope into a matched stop. The medic's path reaches
// passenger speed before they link arms, then brakes on the top landing.
export function aidTravel(t: number) {
  const push = 0.22
  return sprint(Math.max(0, t - 4.96), 1.71, 3.11, push)
}

// Integrate a short push-off and braking step on each end of the sprint.
export function sprint(t: number, speed: number, end: number, step = 0.35) {
  const remaining = Math.max(0, end / speed + step - t)
  if (t < step) return (speed * t * t) / (2 * step)
  if (remaining < step) return end - (speed * remaining * remaining) / (2 * step)
  return speed * (t - step / 2)
}

function gradeAt({ z, yaw }: Step, scale: number, heel: number, toe: number) {
  const dir = scale * Math.cos(yaw)
  return Math.atan((ramp(z + dir * toe) - ramp(z + dir * heel)) / (scale * (toe - heel)))
}

type Step = {
  x: number
  z: number
  yaw: number
  land: number
  leave: number
  heel: number
  toe: number
  lift: number
}

function plant(x: number, z: number, yaw: number, land: number, leave: number, heel = 0, toe = 0, lift = 0.077): Step {
  return { x, z, yaw, land, leave, heel, toe, lift }
}

// The root follows the scripted route, but each planted footprint stays
// fixed in the world until that shoe rolls off the ground. The clocks are
// absolute, so pausing, a slow model load or a cinematic seek needs no reset.
export function gait(person: Walker, index: number, staff: boolean) {
  const { mesh, hips, limbs, stride } = person
  const scale = mesh.scale.x
  const r = route[index]
  const face = index === 0 ? 1.09 - 2 * Math.PI : index === 1 ? 5.26 : 5.24
  function stance(side: number, x: number, z: number, yaw: number, land: number, leave: number, offset = side * 0.064) {
    const sx = Math.sin(yaw),
      cz = Math.cos(yaw)
    return plant(
      x + scale * (side * 0.097 * cz + offset * sx),
      z + scale * (offset * cz - side * 0.097 * sx),
      yaw + side * 0.04,
      land,
      leave,
    )
  }

  function run(i: number) {
    const side = limbs[i].side
    const first = side === r.turn
    const start = (1 - index) * 0.19
    const forward = r.turn * Math.PI
    const list = [stance(side, r.x, r.z, start, -1, first ? 0 : 0.171)]
    // Open towards the exit, then drive off the other boot. Do not let
    // the root's half turn drag both planted heels in a semicircle.
    if (first) {
      list.push(
        plant(
          r.x + side * 0.149 * scale,
          r.z + 0.079 * scale,
          lerp(start, forward, 0.53),
          0.205,
          0.299,
          0,
          0.21,
          0.195,
        ),
      )
    }
    const count = Math.round((r.end - 1.68) / (stride * 0.5))
    list[0].lift = first ? 0.076 : 0.163
    const end = 0.57 + r.end / r.speed
    const half = (stride * 0.149) / r.speed
    for (let k = first ? 1 : 0; k <= count; k += 2) {
      const d = lerp(0.33, r.end - 1.35, k / count)
      const t = 0.395 + d / r.speed
      const z = r.z - d
      const yaw = forward - Math.atan((runnerLane(index, z - 0.1) - runnerLane(index, z + 0.1)) * 5)
      const foot = stance(side, runnerLane(index, z), z, yaw, k ? t - half : 0.362, t + half, 0)
      foot.toe = 0.48
      foot.heel = k ? 0.119 : 0
      foot.lift = 0.22
      list.push(foot)
    }
    const braking = (count % 2 === 0) === first
    if (braking) {
      const foot = stance(side, r.post, r.z - r.end + 0.595, lerp(forward, face, 0.33), end - 0.354, end - 0.173, 0)
      foot.x -= side * 0.039
      foot.heel = 0.17
      foot.toe = 0.344
      foot.lift = 0.192
      list.push(foot)
    }
    list.push(stance(side, r.post, r.z - r.end, face, end + (braking ? 0.091 : -0.126), Infinity))
    return list
  }

  function assist(i: number) {
    const side = limbs[i].side
    const z = r.z - r.end
    const at = (fraction: number, land: number, leave: number) =>
      stance(side, lerp(r.post, aisle(), fraction), z, lerp(face, 3.177, fraction), land, leave)
    // Each supporting shoe stays still while the other opens the next
    // quarter turn. Roll off the last turn directly into the ascent.
    const list = i
      ? [at(0, -1, 3.8), at(0.28, 4.076, 4.386), at(0.84, 4.632, 4.94)]
      : [at(0, -1, 4.08), at(0.57, 4.38, 4.64), at(1, 4.92, 5.17)]
    // Leave the toe on the concourse until the pivot has finished.
    list[1].z += side * 0.064 + (i ? 0 : 0.03)
    list[1].x += side * 0.017
    if (i) list[2].x = aisle() - 0.101
    for (let k = 1 - i; k < 4; k += 2) {
      const t = 5.34 + k * 0.39
      const step = stance(side, aisle(), z - aidTravel(t), 3.177, t - 0.204, t + 0.206, 0)
      step.heel = 0.102
      step.toe = 0.59
      step.lift = 0.125
      list.push(step)
    }
    // Shorten the last step as the medic brakes on the landing.
    list.push(stance(side, aisle(), z - 3.11, 3.177, i ? 6.695 : 7.035, Infinity, i ? -0.019 : -0.058))
    return list
  }

  function march(i: number, step: number) {
    const side = limbs[i].side
    const d = (step - i * 0.5) * stride
    const z = -21.61 + index * 1.13 - d - 0.246 * stride
    const yaw = Math.PI - Math.atan((passengerLane(index, z - 0.1) - passengerLane(index, z + 0.1)) * 5)
    const foot = stance(side, passengerLane(index, z), z, yaw, d, d + 0.529 * stride, 0)
    const elder = index === 1
    foot.heel = elder ? 0.12 : 0.19
    foot.toe = z < -28 && z > -30.45 ? 0.54 : elder ? 0.29 : 0.41
    foot.lift = elder ? 0.087 : 0.118
    return foot
  }

  // Weight travels over the planted leg, then lowers through double
  // support. The carriers share a walking path but have different strides.
  // Use absolute phase here so the first step and a restored shot match.
  function carryWeight(t: number, boarding: boolean) {
    const wave = Math.cos((boarding ? (t - 5.34) / 0.78 : t / stride - 0.264) * 2 * Math.PI)
    const walk = boarding ? ease(t, 4.86, 5.21) - ease(t, 6.76, 7.19) : 1
    const turn = boarding ? ease(t, 3.81, 4.2) : 1
    const guard = boarding || !index ? 0 : index === 1 ? 0.018 + 0.0065 * (1 + wave) : 0.0155 * (1 + wave)
    const height = boarding ? 0.759 : index ? 0.773 : 0.766
    const drop = height - guard - (boarding ? 0.027 : 0.021) * (1 - 2 * wave * wave)
    hips.position.y = person.sole + lerp(0.812, drop, walk)
    hips.position.x = (boarding ? 0.019 : -0.024) * wave * walk
    if (boarding) hips.position.y -= 0.03 * (turn - ease(t, 4.79, 5.13))
    else person.body.rotation.z += 0.03 * wave

    // Keep the soles on the rigid deck. Average its height over 48 cm
    // of travel for the pelvis, easing into and out of the grade.
    const z = mesh.position.z
    const climb = turn * ease(-z, 28.04, 28.62) * (1 - ease(-z, 29.95, 30.35))
    hips.position.y += (roundHinge(z + 28.4) - roundHinge(z + 30.03)) * slope / scale - 0.061 * climb
  }

  // Passenger footsteps repeat every stride. Cache just the current
  // pair per side, including on a seek backwards through the boarding shot.
  const crossings = limbs.map(() => ({ step: NaN, pair: [] as Step[] }))
  const running = staff ? [run(0), run(1)] : []
  const climbing = staff && index === 2 ? [assist(0), assist(1)] : []
  const targets = limbs.map(() => ({ x: 0, y: 0, z: 0, pitch: 0, yaw: 0 }))
  // Distance drives patients. For responders use elapsed seconds since
  // their individual release, including the initial pivot before motion.
  return (clock: number, departure = 0) => {
    const boarding = climbing.length > 0 && departure >= 3.76
    const t = boarding ? departure : clock
    if (staff && !boarding && t > 0.19) {
      const end = 0.57 + r.end / r.speed
      const compression = 0.067 + 0.021 * Math.cos(((t - 0.395 - 0.33 / r.speed) * 4 * Math.PI * r.speed) / stride)
      const bend = ease(t, 0.19, 0.39) * (1 - ease(t, end - 0.2, end + 0.17))
      hips.position.y = lerp(hips.position.y, person.sole + 0.812 - compression, bend)
    }
    const ascending = boarding || !staff
    if (ascending) carryWeight(t, boarding)
    const yaw = mesh.rotation.y,
      sy = Math.sin(yaw),
      cy = Math.cos(yaw)
    const sole = person.sole
    const boot = sole > 0.07
    const heel = boot ? -0.079 : -0.064
    const toe = boot ? 0.186 : 0.179
    for (let i = 0; i < 2; i++) {
      let a: Step, b: Step
      if (staff) {
        const steps = (boarding ? climbing : running)[i]
        let j = 0
        while (j + 1 < steps.length && steps[j + 1].land <= t) j++
        a = steps[j]
        b = steps[j + 1] ?? a
      } else {
        const k = Math.floor(t / stride + 0.5 * i)
        const cache = crossings[i]
        if (k !== cache.step) {
          cache.step = k
          cache.pair[0] = march(i, k)
          cache.pair[1] = march(i, k + 1)
        }
        a = cache.pair[0]
        b = cache.pair[1]
      }
      let f = 0,
        lift = 0,
        roll = 0,
        open = 0
      if (t <= a.leave) {
        const u = (t - a.land) / (a.leave - a.land)
        roll = -a.heel * (1 - ease(u, 0, 0.31)) + a.toe * ease(u, 0.51, 1)
      } else {
        const u = clamp((t - a.leave) / (b.land - a.leave), 0, 1)
        f = ease(u, 0, 1)
        const arc = Math.sin(Math.PI * u)
        open = 0.106 * limbs[i].side * arc * arc * ease(Math.abs(a.yaw - b.yaw), 0.35, 1.31)
        lift = a.lift * arc ** (ascending ? 1.6 : 1.32)
        roll = a.toe * (1 - ease(u, 0.14, 0.92)) - b.heel * ease(u, 0.58, 0.9) + 0.19 * arc * arc
      }
      const heading = lerp(a.yaw, b.yaw, f)
      const sn = Math.sin(heading),
        cs = Math.cos(heading)
      const x = lerp(a.x, b.x, f) + cs * open,
        z = lerp(a.z, b.z, f) - sn * open
      // Rock about the heel on arrival and the ball on push-off, not
      // about the ankle. Account for the ramp lip under either end.
      const start = gradeAt(a, scale, heel, toe)
      const grade = f ? lerp(start, gradeAt(b, scale, heel, toe), f) : start
      const pitch = roll - grade
      const si = Math.sin(pitch),
        co = Math.cos(pitch)
      const width = Math.abs(sn) * (boot ? 0.065 : 0.049)
      const flat = Math.cos(grade)
      let shift = (roll < 0 ? heel : toe) * (flat - co)
      // As the sole bridges the upper lip, rock on the lip itself.
      // At heel/toe contact carry that pivot forward without sliding.
      if (cs < -0.1 && z < -29.8 && z > -30.16) {
        const crest = ((-30.03 - z) / scale + width - cs * sole * Math.sin(grade)) / (cs * flat)
        if (crest > heel && crest < toe) {
          const edge = Math.cos(clamp(pitch, Math.atan(cs * slope), 0))
          const pivot = crest * (flat - edge) + (pitch > 0 ? toe : heel) * (edge - co)
          shift = lerp(pivot, shift, ease(lift, 0, 0.041))
        }
      }
      shift += sole * (si + Math.sin(grade))
      const dx = (x - mesh.position.x) / scale + sn * shift
      const dz = (z - mesh.position.z) / scale + cs * shift
      const ground = z + scale * (cs * (shift - sole * si) - width)
      const dzFoot = scale * cs * co
      const at = (q: number) => ramp(ground + dzFoot * q) / scale + q * si
      let y = Math.max(at(heel), at(toe))
      if (!boot) {
        // The civilian welt extends past its rubber contact patch.
        y = Math.max(y, at(0.193) - 0.0049 * co, at(-0.071) - 0.0049 * co)
      }
      if (Math.abs(dzFoot) > 0.01) {
        const crest = (-30.03 - ground) / dzFoot
        if (crest > heel && crest < toe) y = Math.max(y, at(crest))
      }
      // Swing between the footprints. A free ankle should not inherit
      // the sharp change of incline directly underneath it.
      if (ascending && f) {
        const interpolated = lerp(ramp(a.z), ramp(b.z), f) / scale
        const swing = interpolated + (roll > 0 ? toe : heel) * Math.sin(roll)
        const travel = ease(lift, 0, 0.053)
        y = lerp(y, Math.max(y - 0.66 * lift, swing), travel)
      }
      const p = targets[i],
        root = limbs[i].thigh.position.x
      p.x = dx * cy - dz * sy - hips.position.x - root * Math.cos(hips.rotation.y)
      p.z = dz * cy + dx * sy + root * Math.sin(hips.rotation.y)
      p.y = y + sole * co + lift - mesh.position.y / scale
      // Only a running stride needs to pull in an airborne ankle at
      // full extension. During the climb this would jerk the pelvis.
      if (lift > 0 && !ascending) {
        const reach = Math.hypot(p.x, p.z)
        const drop = Math.min(0.788, hips.position.y - p.y)
        const limit = Math.sqrt(Math.max(0, 0.814 ** 2 - drop ** 2))
        if (reach > limit && p.z > 0) {
          const pull = lerp(1, limit / reach, ease(lift, 0, 0.019))
          p.x *= pull
          p.z *= pull
        } else if (p.z < 0) {
          p.y = Math.max(p.y, hips.position.y - Math.sqrt(Math.max(0, 0.821 ** 2 - reach ** 2)))
        }
      }
      p.pitch = pitch
      p.yaw = heading - yaw
    }
    solveAnkles(person, targets)
  }
}
