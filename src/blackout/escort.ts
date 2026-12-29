import * as T from 'three'
import { evacuationRoute, distance } from './mission'
import type { walker } from './evacuees'

type Walker = ReturnType<typeof walker>
const { smoothstep, lerp, clamp } = T.MathUtils
const lengths = [0]
for (let i = 1; i < evacuationRoute.length; i++)
  lengths.push(lengths[i - 1] + distance(evacuationRoute[i - 1], evacuationRoute[i]))
const end = lengths[lengths.length - 1]
// Pose at the end of the shelter exchange. Blend each person's offset
// back into the single-file route before the first ambush.
const doorway = [
  [-8.44, -19.656, 2.32],
  [-8.61, -20.286, 1.46],
  [-9.84, -20.884, 1.76],
]

function onRoute(travel: number) {
  let k = 1
  while (k < lengths.length - 1 && lengths[k] < travel) k++
  const a = evacuationRoute[k - 1],
    b = evacuationRoute[k]
  const t = (travel - lengths[k - 1]) / (lengths[k] - lengths[k - 1])
  return new T.Vector2(lerp(a.x, b.x, t), lerp(a.z, b.z, t))
}

// Preserve the single-file lineup at both doors. In the concourse Yunji
// moves to Jeongho's free shoulder, leaving the umbrella on the outside.
// Round each corner before applying the lateral offset to prevent the
// outside walker from snapping across the other at the change of heading.
function path(index: number, d: number) {
  const pair = index < 2 ? smoothstep(d, 1.15, 4.15) - smoothstep(d, 22.42, end - 0.15) : 0
  const along = d - lerp(index * 1.08, 0.54, pair)
  const a = onRoute(along - 1.16),
    b = onRoute(along + 1.16)
  const forward = b.clone().sub(a).normalize()
  const p = onRoute(along)
  // Average positions over a 2.32 m window, including the turn
  // if it lies inside it. At most one corner falls inside this window.
  for (let i = 1; i < lengths.length - 1; i++) {
    const t = (lengths[i] - along + 1.16) / 2.32
    if (t <= 0 || t >= 1) continue
    const corner = evacuationRoute[i]
    p.set((a.x * t + b.x * (1 - t) + corner.x) * 0.5, (a.y * t + b.y * (1 - t) + corner.z) * 0.5)
    break
  }
  const side = index === 0 ? -pair : pair
  p.addScaledVector(forward, -0.048 * side)
  p.x += forward.y * 0.294 * side
  p.y -= forward.x * 0.294 * side
  return { x: p.x, z: p.y, yaw: Math.atan2(forward.x, forward.y), arc: 0 }
}

// The inside and outside walkers cover different distances on a turn.
// Parameterise footfalls by each person's own path length, independent
// of frame rate and of how often the player interrupts the escort.
function makeTrack(index: number) {
  const n = 512
  const [x, z, yaw] = doorway[index]
  const origin = path(index, 0)
  const track = Array.from({ length: n + 1 }, (_, i) => {
    const d = (i * end) / n
    const p = path(index, d)
    const leave = 1 - smoothstep(d, 0, 1.32 + index * 0.94)
    p.x += (x - origin.x) * leave
    p.z += (z - origin.z) * leave
    p.yaw += (yaw - origin.yaw) * leave
    return p
  })
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1],
      b = track[i]
    const turn = b.yaw - a.yaw
    b.yaw = a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn))
    b.arc = a.arc + Math.hypot(b.x - a.x, b.z - a.z)
  }
  return { track, n }
}

const limbAxis = new T.Vector3(0, -1, 0)
const spin = new T.Quaternion()
const ankle = new T.Euler()
const thighLength = 0.424,
  shinLength = 0.412

export function escortSteps(index: number, person: Walker) {
  const { track, n } = makeTrack(index)
  const { mesh, limbs, hips } = person
  const scale = mesh.scale.x
  const stride = person.stride
  const targets = limbs.map(() => ({ x: 0, z: 0, y: 0, yaw: 0, pitch: 0 }))
  // Only the airborne shoe may change its landing point. Store contacts
  // in world space, including when the body turns on a curved section.
  type Print = { x: number; z: number; yaw: number; arc: number }
  function print(side: number, arc: number): Print {
    let lo = 0,
      hi = n
    while (hi - lo > 1) {
      const k = (lo + hi) >> 1
      if (track[k].arc < arc) lo = k
      else hi = k
    }
    const a = track[lo],
      b = track[hi]
    const f = (arc - a.arc) / (b.arc - a.arc)
    const yaw = lerp(a.yaw, b.yaw, f)
    const offset = side * 0.104 * scale
    return {
      x: lerp(a.x, b.x, f) + Math.cos(yaw) * offset,
      z: lerp(a.z, b.z, f) - Math.sin(yaw) * offset,
      yaw: yaw + side * 0.069,
      arc,
    }
  }
  const half = stride / 2
  const stance = 0.034
  const prints = limbs.map(({ side }) => print(side, side * stance))
  let pelvis = Infinity
  let last = -1,
    centre = 0,
    previous = 0,
    moving = false,
    dt = 0,
    leading = 0,
    fresh = true,
    braking = 0
  let swing: {
    leg: number
    start: number
    end: number
    to: Print
    u: number
    height: number
    stop?: { at: number; to: Print; duration: number; t: number }
  } | undefined

  function sample(d: number, pose: boolean) {
    const t = clamp(d / end, 0, 1) * n
    const i = Math.min(n - 1, Math.floor(t))
    const a = track[i],
      b = track[i + 1]
    if (pose) {
      mesh.position.set(lerp(a.x, b.x, t - i), 0, lerp(a.z, b.z, t - i))
      mesh.rotation.y = lerp(a.yaw, b.yaw, t - i)
    }
    return lerp(a.arc, b.arc, t - i)
  }

  function place(d: number, seconds?: number, walking = true) {
    dt = seconds ?? 1 / 60
    // Ignore brief interruptions while the body is still coasting.
    braking = walking ? 0 : braking + dt
    moving = walking || braking < 0.14
    const reset = last < 0 || d < last || d - last > 0.35
    if (reset || seconds === undefined) centre = d
    else if (dt > 0) {
      // Follow a ramp in distance, then coast the final few centimetres
      // when the player stops. All three paths receive the same delay.
      const lag = 0.085
      const trail = (d - last) * lag / dt
      centre = d - trail + (centre - last + trail) * Math.exp(-dt / lag)
    }
    last = d
    const arc = sample(centre, true)
    if (reset) {
      swing = undefined
      fresh = true
      previous = arc
      pelvis = Infinity
      limbs.forEach(({ side }, i) => {
        prints[i] = print(side, arc + side * stance)
      })
    }
    return arc
  }

  function advance(start: number, arc: number) {
    if (fresh) {
      const near = prints.every(p => Math.abs(p.arc - start) < 0.095)
      leading = near ? Math.round(start / half + 0.53) % 2 : Number(prints[0].arc > prints[1].arc)
      fresh = false
    }
    const leg = leading
    leading = 1 - leg
    const lead = prints[leading].arc - start
    // Rejoin the arm swing gradually after a stop. Never extend the
    // stride beyond the reach of the planted leg.
    const beat = (Math.round((start / half + 1 - leg) * 0.5) * 2 + leg) * half
    const reach = clamp(0.52 * half + lead, half * 0.55, 1.02 * half)
    const length = Math.min(reach, Math.max(half * 0.87, beat - start))
    const end = start + length
    const to = print(limbs[leg].side, end + clamp(length + lead, 0.24 * half, 0.5 * half))
    const u = clamp((arc - start) / length, 0, 1)
    swing = { leg, start, end, to, u, height: clamp(length / half, 0.48, 1) }
  }

  function plant(arc: number) {
    const yaw = mesh.rotation.y
    const { walking, sole } = person
    if (!moving) {
      // Transfer from distance to time. Even if travel stops mid-step,
      // complete the swing before handing support to the other leg.
      fresh = true
      const rest = sample(last, false)
      if (!swing) {
        // Close the trailing leg with a separate small step. Never drag
        // the supporting sole sideways to reach the rest pose.
        const trailing = prints[0].arc < prints[1].arc ? 0 : 1
        const leg = prints[trailing].arc < rest - 0.044 ? trailing : 1 - trailing
        const span = Math.abs(prints[leg].arc - rest)
        if (span > 0.044) {
          const to = print(limbs[leg].side, rest + limbs[leg].side * stance)
          swing = {
            leg, to, u: 0, height: clamp(span * 1.65, 0.24, 0.6), start: arc, end: arc,
            stop: { at: 0, to, t: 0, duration: 0.138 + span * 0.23 },
          }
        }
      } else if (!swing.stop) {
        const { leg, u } = swing
        // Even a late stop must keep the arriving heel within reach of
        // the resting pelvis. Shorten the remaining arc while airborne.
        const close = rest + limbs[leg].side * stance
        const settle = lerp(close, rest + 0.5 * half, smoothstep(u, 0.36, 0.69))
        const to = u > 0.84 || settle >= swing.to.arc ? swing.to : print(limbs[leg].side, settle)
        const duration = clamp((swing.end - swing.start) / 1.31, 0.265, 0.345)
        swing.stop = { at: u, to, t: 0, duration: Math.max(0.075, (1 - u) * duration) }
      }
    } else if (!swing && arc > previous) advance(previous, arc)
    if (swing) {
      if (swing.stop) {
        const stop = swing.stop
        stop.t = Math.min(1, stop.t + dt / stop.duration)
        swing.u = lerp(stop.at, 1, stop.t)
      } else swing.u = clamp((arc - swing.start) / (swing.end - swing.start), 0, 1)
      if (swing.u >= 1) {
        prints[swing.leg] = swing.stop?.to ?? swing.to
        const next = swing.end
        swing = undefined
        if (moving && !fresh) advance(next, arc)
      }
    }
    previous = arc
    hips.position.x = swing ? -limbs[swing.leg].side * 0.026 * Math.sin(swing.u * Math.PI) * walking : 0

    for (let i = 0; i < 2; i++) {
      const leg = limbs[i]
      const a = prints[i]
      const free = swing?.leg === i ? swing : undefined
      const u = free?.u ?? 0
      const stop = free?.stop
      const travel = smoothstep(u, 0.066, 0.934)
      const f = stop ? smoothstep(stop.at, 0.066, 0.934) : travel
      const amount = free?.height ?? 0
      const air = clamp((u - 0.055) / 0.89, 0, 1)
      const lift = (index === 1 ? 0.06 : 0.081) * amount * Math.sin(Math.PI * air) ** 2
      const pitch = amount * (u < 0.58
        ? 0.28 * Math.sin(Math.PI * u / 0.58) ** 2
        : -0.14 * Math.sin(Math.PI * (1 - u) / 0.42) ** 2)
      const b = free?.to ?? a
      const park = stop && f < 1 ? (travel - f) / (1 - f) : 0
      const x = lerp(lerp(a.x, b.x, f), stop?.to.x ?? b.x, park)
      const z = lerp(lerp(a.z, b.z, f), stop?.to.z ?? b.z, park)
      const facing = lerp(lerp(a.yaw, b.yaw, f), stop?.to.yaw ?? b.yaw, park)
      // Rotate about the toe at push-off and the heel on landing. Apply
      // the same pivot to horizontal travel and to ankle clearance.
      const boot = sole > 0.09
      const pivot = pitch > 0 ? (boot ? 0.186 : 0.1782) : (boot ? -0.079 : -0.064)
      const roll = (pivot * (1 - Math.cos(pitch)) + sole * Math.sin(pitch)) * scale
      const dx = x - mesh.position.x + roll * Math.sin(facing)
      const dz = z - mesh.position.z + roll * Math.cos(facing)
      const target = targets[i]
      target.x =
        (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / scale -
        hips.position.x -
        leg.thigh.position.x * Math.cos(hips.rotation.y)
      target.z = (dz * Math.cos(yaw) + dx * Math.sin(yaw)) / scale + leg.thigh.position.x * Math.sin(hips.rotation.y)
      target.y = sole * Math.cos(pitch) + pivot * Math.sin(pitch) + lift
      target.pitch = pitch
      target.yaw = facing - yaw
    }
    // Keep the planted leg's compression on release until the weight
    // has transferred. An upright snap is most visible on a restart.
    hips.position.y = Math.min(hips.position.y, pelvis + dt * 0.74)
    solveAnkles(person, targets)
    pelvis = hips.position.y
  }
  return { place, plant }
}

type AnkleTarget = { x: number; y: number; z: number; pitch: number; yaw: number }
// Targets use the rig's unscaled frame. X and Z are measured from each
// posed hip socket, Y is the height of the ankle above the root.
export function solveAnkles(person: Walker, targets: AnkleTarget[]) {
  const { limbs, hips } = person
  for (const target of targets) {
    // Lower the pelvis into a long step instead of stretching a leg or
    // sliding a planted foot when the escort stops at a junction.
    const limit = Math.sqrt(Math.max(0, 0.829 ** 2 - target.x ** 2 - target.z ** 2))
    hips.position.y = Math.min(hips.position.y, target.y + limit)
  }
  for (let i = 0; i < 2; i++) {
    const { thigh, shin, foot } = limbs[i]
    const p = targets[i]
    const drop = hips.position.y - p.y
    const roll = Math.atan2(p.x, drop)
    const h = Math.hypot(drop, p.x)
    const knee = Math.acos(
      clamp((h * h + p.z * p.z - thighLength ** 2 - shinLength ** 2) / (2 * thighLength * shinLength), -1, 1),
    )
    const pitch =
      -Math.atan2(p.z, h) - Math.atan2(shinLength * Math.sin(knee), thighLength + shinLength * Math.cos(knee))
    thigh.rotation.set(pitch, -hips.rotation.y, roll, 'YZX')
    shin.rotation.x = knee
    foot.rotation.set(-pitch - knee, 0, -roll, 'XZY')
    foot.quaternion.multiply(spin.setFromEuler(ankle.set(p.pitch, p.yaw, 0, 'YXZ')))
  }
}

const glove = new T.Vector3(),
  elbow = new T.Vector3()
const upper = new T.Quaternion(),
  lower = new T.Quaternion()

const point = new T.Vector3()
const relative = new T.Quaternion(), twist = new T.Quaternion(), wrist = new T.Quaternion()
// The palm faces the coat and the fingertips curl over its front seam.
// Blender's open glove points down the sleeve. Turn it into the patient's
// shoulder frame, with the knuckles slightly lower than the wrist.
const gloveRest = new T.Quaternion(-0.5, -0.5, 0.5, 0.5)
  .multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.105))
// A clearance pose between arm swing and contact. The elbow travels
// around the shoulder instead of pulling the glove through the patient.
const raiseArm = new T.Quaternion(0.24, 0, 0.62, 0.748).normalize()
const foldArm = new T.Quaternion(-0.439, 0, 0.866, 0.239).normalize()

// Solve from the shoulder to the wrist for support, or to the middle
// of the glove for the earpiece. The pole is in the medic's chest frame.
function reach(person: Walker, weight: number, shoulder?: T.Bone) {
  if (!weight) return
  const { arm, forearm } = person.limbs[1]
  const a = -forearm.position.y,
    b = shoulder ? 0.257 : 0.303
  glove.copy(point).sub(arm.position)
  const len = clamp(glove.length(), 0.08, a + b - 0.001)
  const mid = (a * a + len * len - b * b) / (2 * len)
  glove.normalize()
  if (shoulder) elbow.set(0.82, -0.16, -1)
  else elbow.set(0.63, -0.98, -0.6)
  elbow.addScaledVector(glove, -elbow.dot(glove)).setLength(Math.sqrt(Math.max(0, a * a - mid * mid)))
  elbow.addScaledVector(glove, mid)
  glove.multiplyScalar(len).sub(elbow)
  upper.setFromUnitVectors(limbAxis, elbow.normalize())
  glove.normalize().applyQuaternion(twist.copy(upper).invert())
  lower.setFromUnitVectors(limbAxis, glove)
  if (shoulder) {
    person.body.getWorldQuaternion(twist).invert()
    shoulder.getWorldQuaternion(relative).premultiply(twist)
    // Carry axial rotation in the sleeve. Only residual flexion belongs
    // at the wrist, so the palm stays planted as the coat pitches.
    wrist.multiplyQuaternions(upper, lower).invert().multiply(relative).multiply(gloveRest)
    twist.set(0, wrist.y, 0, wrist.w).normalize()
    lower.multiply(twist)
    wrist.premultiply(twist.invert())
  }
  arm.quaternion.slerp(upper, weight)
  forearm.quaternion.slerp(lower, weight)
}

export function support(party: Walker[], distance: number, time: number, departure: number) {
  const [medic, father, passenger] = party
  // Keep the reunion pose through the cut. Release, pass through the
  // doorway in single file, then reach over again before the first turn.
  const lift = 1 - smoothstep(distance, 0.59, 1.38) + smoothstep(distance, 2.42, 3.53) - smoothstep(distance, 23.66, 24.47)
  const guide = 1 - smoothstep(distance, 0, 0.61) + smoothstep(distance, 3.56, 4.21) - smoothstep(distance, 22.26, 23.04)
  const { arm, forearm } = medic.limbs[1]
  // Look up the glove on the live rig. It may arrive during the walk.
  const palm = forearm.getObjectByName('CrewPalmB')
  palm?.quaternion.identity()
  if (lift) {
    arm.quaternion.slerp(raiseArm, lift)
    forearm.quaternion.slerp(foldArm, lift)
  }
  if (guide) {
    const check = guide * (0.36 + 0.25 * (1 - medic.walking) + 0.32 * Math.cos(time * 2.16))
    medic.head.rotation.y += 0.47 * check
    medic.head.rotation.x += 0.38 * check
    medic.body.rotation.y += 0.315 * guide
    medic.body.rotation.z -= 0.071 * guide
    father.body.rotation.z += 0.066 * guide
    father.head.rotation.z -= 0.037 * guide
    const shoulder = father.limbs[0].arm
    shoulder.localToWorld(point.set(0.006, 0.118, -0.065))
    medic.body.worldToLocal(point)
    reach(medic, guide, shoulder)
    palm?.quaternion.slerp(wrist, guide)
  }
  if (!departure) return
  const listen = smoothstep(departure, 0.33, 0.541) - smoothstep(departure, 0.82, 0.976)
  const hold = smoothstep(departure, 0.462, 0.604) - smoothstep(departure, 0.842, 0.964)
  // Yunji touches the earpiece then waves the group back as the rescue
  // call comes from the other side of the shutter.
  medic.body.rotation.y -= 0.39 * listen
  medic.head.rotation.y -= 1.03 * listen
  medic.head.rotation.z += 0.144 * listen
  medic.head.localToWorld(point.set(0.165, 0.098, -0.007))
  medic.body.worldToLocal(point)
  reach(medic, listen)
  medic.limbs[0].arm.rotation.z -= hold * 1.53
  medic.limbs[0].arm.rotation.y -= hold * 0.48
  medic.limbs[0].forearm.rotation.z -= hold * (1.27 + 0.093 * Math.cos(departure * 36))
  passenger.head.rotation.y += 0.48 * hold
  passenger.head.rotation.x -= 0.084 * hold
  father.head.rotation.y += 0.34 * listen
}
