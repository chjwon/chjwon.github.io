import * as T from 'three'
import { Batch, finish } from './bridge-mesh'
import { friendlySightline, walker } from './evacuees'
import { equipResponders, poseResponder } from './responder'
import { footing } from './footing'
import { crewKit } from './crew-kit'
import { aidTravel, aisle, gait, passengerLane, ramp, route, runnerLane, sprint } from './hall-steps'
import { speechAt } from './articulation'
import { interludes, introSeconds, openings, shotSeconds } from './story'
import type { Mission } from './mission'

const { clamp, damp, lerp, smoothstep: ease } = T.MathUtils
type Walker = ReturnType<typeof walker>
const down = new T.Vector3(0, -1, 0)
const elbow = new T.Vector3()
const palm = new T.Vector3()
const upper = new T.Quaternion()
const lower = new T.Quaternion()
// RampRails in crew-kit.glb descends 309 mm over an 837 mm run.
// The inside of the mirrored left glove is +X, fingers extend along -Y.
const railSlope = 0.309 / 0.837
const railPalm = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
  new T.Vector3(0, -1, -railSlope).normalize(), new T.Vector3(-1, 0, 0), new T.Vector3(0, railSlope, -1).normalize(),
))
// In the passenger's upper-arm frame the thumb points up (+Y) and
// the fingertips wrap round the back of the sleeve toward the torso.
const sleevePalm = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(
  new T.Vector3(-0.34, 0, -0.94).normalize(), new T.Vector3(-0.94, 0, 0.34).normalize(), new T.Vector3(0, 1, 0),
))
const across = new T.Vector3(1, 0, 0)

// Take the twist with the forearm so the wrist only has to bend.
// Both contacts are world orientations, even as the wearers turn.
function orientGlove(forearm: T.Bone, hand: T.Bone, target: T.Quaternion, weight: number) {
  forearm.getWorldQuaternion(lower).invert().multiply(target)
  const roll = 2 * Math.atan2(lower.w < 0 ? -lower.y : lower.y, Math.abs(lower.w))
  forearm.rotateY(roll * weight)
  forearm.getWorldQuaternion(lower).invert().multiply(target)
  hand.quaternion.slerp(lower, weight)
}

// Solve to the grip, in the responder's chest frame. Elbows stay outside
// the vest even when the hand crosses over to press the radio switch.
function reach(person: Walker, side: number, weight: number, x: number, y: number, z: number, brace = false) {
  if (weight <= 0) return
  const bones = person.mesh.skeleton.bones
  const arm = bones[side < 0 ? 6 : 11]
  const sleeve = bones[side < 0 ? 7 : 12]
  const a = -sleeve.position.y
  // Solve both supports to the wrist pivot. All other targets are palm centres.
  const b = brace ? 0.257 : 0.315
  palm.set(x, y, z).sub(arm.position)
  const d = clamp(palm.length(), 0.05, a + b - 0.003)
  const along = (a * a + d * d - b * b) / (2 * d)
  palm.normalize()
  // On the ramp the elbow goes behind the body. A downward pole would
  // line up with the rail as the medic passes it, flipping the forearm.
  if (brace && side < 0) elbow.set(0.36, -0.24, -1.3)
  else if (brace) elbow.set(0.055, -0.89, -1.14)
  else elbow.set(0.78 * side, -1, -0.16)
  elbow.addScaledVector(palm, -palm.dot(elbow)).setLength(Math.sqrt(Math.max(0, a * a - along * along)))
  elbow.addScaledVector(palm, along)
  palm.multiplyScalar(d).sub(elbow)
  upper.setFromUnitVectors(down, elbow.normalize())
  palm.normalize().applyQuaternion(upper.invert())
  upper.invert()
  lower.setFromUnitVectors(down, palm)
  arm.quaternion.slerp(upper, weight)
  sleeve.quaternion.slerp(lower, weight)
}

// The same numbered key Sora shows under the scanner operates the release.
// Its grip follows her glove in both the detailed and fallback rigs.
function exitKey() {
  const key = new Batch()
  const brass = 0xffcc6b
  key.box(0, 0.029, 0, 0.019, 0.102, 0.015, brass)
  key.box(0, 0.008, 0, 0.08, 0.018, 0.038, 0x363637, 0, true)
  key.box(0, 0.065, 0, 0.081, 0.099, 0.033, 0xffab22, 0, true)
  key.box(0, 0.065, 0.017, 0.072, 0.049, 0.004, 0x171d24)
  for (const s of [-1, 1]) {
    key.box(-0.016, 0.065 + s * 0.014, 0.02, 0.019, 0.006, 0.003, 0xfff0b0)
    key.box(-0.016 + 0.01 * s, 0.065, 0.021, 0.005, 0.033, 0.003, 0xfff0b0)
  }
  key.box(0.016, 0.065, 0.02, 0.019, 0.006, 0.003, 0xfff0b0)
  key.box(0.006, 0.072, 0.021, 0.005, 0.018, 0.003, 0xfff0b0)
  key.box(0.026, 0.065, 0.021, 0.005, 0.033, 0.003, 0xfff0b0)
  key.box(0, 0.158, 0, 0.022, 0.095, 0.008, brass)
  key.box(0, 0.157, 0.004, 0.006, 0.089, 0.003, 0xb6853e)
  for (let i = 0; i < 4; i++) key.box(0.012, 0.141 + i * 0.017, 0, 0.012 + (i % 2) * 0.009, 0.012, 0.008, brass)
  const mesh = new T.Group()
  mesh.add(key.mesh(finish()))
  mesh.name = 'Exit04Key'
  return mesh
}

// The remote hangs beside the radio. Seat the key in the brass cylinder
// before rotating it, then leave the green indicator lit until boarding.
function releaseSwitch(body: T.Bone) {
  const mount = new Batch()
  mount.box(0, 0, 0, 0.112, 0.157, 0.064, 0x263239, 0, true)
  mount.box(0, 0, 0.032, 0.099, 0.142, 0.013, 0xd79323, 0, true)
  mount.box(0, 0, 0.038, 0.085, 0.126, 0.007, 0x1a2830, 0, true)
  mount.part(new T.CylinderGeometry(0.031, 0.031, 0.024, 16), 0xfbedb8, 0, 0, 0.046, [Math.PI / 2, 0, 0])
  mount.box(0, 0, 0.059, 0.019, 0.009, 0.004, 0x131721)
  const base = new T.Group()
  base.add(mount.mesh(finish()))
  base.position.set(-0.031, 0.336, 0.206)
  const lamp = new T.Mesh(new T.BoxGeometry(0.058, 0.013, 0.005), new T.MeshBasicMaterial())
  lamp.position.set(0, 0.052, 0.045)
  base.add(lamp)
  body.add(base)
  return { status: lamp.material, base }
}

export function rescueCrew(scene: T.Scene, probe: T.Texture | null) {
  const boarding = new T.Group()
  scene.add(boarding)
  function cast(staff: boolean) {
    return route.map((_, i) => {
      const person = walker(i, staff)
      const { mesh } = person
      // walker() provides a conservative sphere enclosing the entire stride.
      // In particular the scope and overhead shadow camera can cull separately.
      mesh.frustumCulled = true
      mesh.name = (staff ? 'Responder' : 'Boarding') + i
      const parent = staff ? scene : boarding
      parent.add(mesh)
      const place = (x: number, z: number, yaw: number) => {
        const h = ramp(z)
        mesh.position.set(x, h, z)
        mesh.rotation.y = yaw
      }
      return Object.assign(person, { place, gait: gait(person, i, staff), flinch: 0, look: 0, alarm: 0 })
    })
  }
  const people = cast(true)
  const patients = cast(false)
  const group = [...people, ...patients]
  const ground = footing(scene, group, ramp)
  const key = exitKey()
  const leader = people[1]
  const glove = leader.mesh.skeleton.bones[7]
  const { status, base } = releaseSwitch(leader.body)
  const suits = equipResponders(scene, probe, group)
  const kit = crewKit(scene, probe, people, key, base, suits)
  const patientArm = new T.Vector3()
  leader.body.add(key)
  let previousHP = 100
  let lastWave = 0

  function update(m: Mission, dt: number, time: number, release: number, defending: number, cinematic?: number) {
    const cut = m.status === 'won' && cinematic !== undefined
    const departure = cut ? cinematic : 0
    const intro = !cut && cinematic !== undefined
    const opening = intro ? cinematic : 0
    const signal = ease(opening, 4.51, 5.55) - ease(opening, 7.09, 8.45)
    const indicate = ease(opening, 7.18, 8.59) - ease(opening, 11.43, 13)
    const lines = intro ? openings[3] : interludes[3]
    const span = intro ? introSeconds(3) / lines.length : shotSeconds
    const beat = cinematic === undefined ? -1 : Math.floor(cinematic / span)
    const speaking = lines[beat]?.[0] === 'rescue'
    const voice = speaking ? speechAt(lines[beat], (cinematic ?? 0) - beat * span, span) : null
    // Sora looks up at the scanner, makes eye contact, then points
    // Seojin at the console. The others check the beam a beat later.
    const scan = ease(opening, 0.54, 0.79) - ease(opening, 1.49, 1.89)
    const glance = ease(opening, 1.05, 1.38) - ease(opening, 2.24, 2.77)
    lastWave = m.wave === 3 && m.freedom === 1 ? lastWave + dt : 0
    const useKey = ease(lastWave, 0.15, 0.84) - ease(lastWave, 2.65, 3.25)
    const push = ease(lastWave, 0.8, 1.1) - ease(lastWave, 2.28, 2.65)
    const twist = ease(lastWave, 1.09, 1.52) - ease(lastWave, 2.04, 2.67)
    // Keep the key seated in the cylinder while the wrist moves around
    // its butt. The thumb carries more of its weight during the turn.
    const thumb = 0.007 * twist
    const under = 0.036 - 0.028 * twist - 0.003 * push
    const released = m.freedom === 2 || lastWave > 1.52
    if (released) status.color.setRGB(0.1, 3.3, 1.35)
    else status.color.setRGB(2.4 + 0.6 * Math.cos(time * 6), 0.38, 0.01)
    // Take the passenger's weight onto the first step and ease off as
    // the medic rolls off the opposite toe. Keep both foot plants intact.
    const transfer = ease(departure, 5.15, 5.46) - ease(departure, 5.62, 5.92)
    for (const [i, passenger] of patients.entries()) {
      // Keep the umbrella clear of the medic and leave space on the right
      // for the responder who takes the injured passenger's elbow.
      passenger.mesh.visible = cut
      if (!cut) continue
      const travel = departure * 1.71
      const z = -21.61 + i * 1.13 - travel
      const x = passengerLane(i, z)
      passenger.place(x, z, Math.PI)
      passenger.pose(travel, true, dt, time)
      passenger.gait(travel)
      if (i === 2) {
        const accept = ease(departure, 4.73, 5.26) - ease(departure, 6.2, 6.98)
        // Lean into the escort. Keep the upper arm still where the glove
        // touches, and turn to acknowledge the medic at the top step.
        passenger.body.rotation.z += 0.094 * accept + 0.062 * transfer
        passenger.head.rotation.z -= 0.043 * transfer
        // Check the ramp before looking up to the medic. The eyes
        // lead the head, then a single nod answers the medic's check.
        const meet = ease(departure, 5.31, 5.79) - ease(departure, 6.32, 6.79)
        const glanceUp = ease(departure, 5.24, 5.39) - ease(departure, 6.18, 6.36)
        const answer = ease(departure, 6.02, 6.23) - ease(departure, 6.23, 6.55)
        const neck = passenger.head.rotation
        const shoulders = passenger.body.rotation.y + passenger.hips.rotation.y
        neck.y = lerp(neck.y, -0.18 - 0.84 * meet - 0.84 * shoulders, accept)
        neck.x += 0.21 * accept - 0.49 * meet + 0.196 * answer
        neck.z += 0.053 * meet
        const face = passenger.face
        if (face && accept > 0) {
          const blink = ease(departure, 6.09, 6.158) - ease(departure, 6.19, 6.297)
          face.eyes.scale.y = lerp(face.eyes.scale.y, (0.78 + 0.28 * meet) * (1 - 0.999 * blink), accept)
          face.eyes.position.y = lerp(face.eyes.position.y, 0.122 - 0.00145 * blink, accept)
          face.gaze.position.x -= 0.0031 * glanceUp
          face.gaze.position.y += 0.0027 * glanceUp - 0.0012 * accept
          face.brows.position.y += 0.004 * meet - 0.002 * transfer
          face.browB.position.y += 0.0015 * meet - 0.003 * transfer
          face.brows.rotation.z += 0.083 * transfer - 0.048 * meet
          face.browB.rotation.z -= 0.058 * transfer
        }
        const { arm, forearm } = passenger.limbs[0]
        arm.rotation.x = lerp(arm.rotation.x, -0.1, accept)
        arm.rotation.z = lerp(arm.rotation.z, -0.095, accept)
        forearm.rotation.x = lerp(forearm.rotation.x, -0.61, accept)
      }
    }

    for (const [i, person] of people.entries()) {
      const { mesh, body, head, pose } = person
      const captain = i === 1
      const medic = i === 2
      const { x, z, end, delay, speed, turn } = route[i]
      // Stagger the three turns and funnel past the ticket cabinet, then
      // face into the curve as each runner peels off towards their post.
      const go = Math.max(0, release - delay)
      const start = ease(go, 0, 0.45)
      const travel = sprint(Math.max(0, go - 0.22), speed, end)
      const wait = ease(travel, end - 1.2, end)
      const idle = 1 - start
      const check = ease(departure, 3.76, 4.96)
      const support = medic ? ease(departure, 4.55, 5.21) - ease(departure, 6.29, 7.04) : 0
      const braceRail = medic ? ease(departure, 4.72, 5.36) - ease(departure, 5.97, 6.51) : 0
      const assist = medic ? aidTravel(departure) : 0
      const routeX = runnerLane(i, z - travel)
      const nextX = runnerLane(i, z - travel - 0.1)
      const px = medic ? lerp(routeX, aisle(), check) : routeX
      const pz = z - travel - assist
      const face = lerp((1 - i) * 0.19, turn * Math.PI - Math.atan((nextX - routeX) * 10), start)
      const atPost = i === 0 ? 1.09 - Math.PI * 2 : medic ? lerp(5.24, 3.177, check) : 5.26
      person.place(px, pz, lerp(face, atPost, wait))

      // Match the three laser destinations used by the simulation. The
      // one under fire ducks first, neighbours only recoil from the shot.
      const spot = kit.locks[i]
      spot.w = 0
      let charge = 0
      let bearing = 0
      let impact = false
      if (m.freedom === 1) {
        for (const enemy of m.enemies) {
          if (!enemy.attacksHostages || !enemy.target || Math.abs(enemy.target.x - x) > 0.38) continue
          if (enemy.charge <= charge) continue
          charge = enemy.charge
          spot.set(enemy.target.x, enemy.target.y, enemy.target.z, charge)
          bearing = Math.atan2(enemy.x - x, enemy.z - z)
        }
        for (const pod of m.pods) {
          const near = 1 - ease(Math.abs(pod.to.x - x), 0.4, 1.8)
          const threat = (0.32 + 0.65 * near) * ease(pod.age / pod.flight, 0.03, 0.98)
          if (threat > charge) {
            charge = threat
            bearing = Math.atan2(pod.x - x, pod.z - z)
          }
        }
        for (const event of m.events) {
          if (event.type === 'sound' && event.name === 'podBlast' && event.at && Math.abs(event.at.x - x) < 1) impact = true
          if (event.type !== 'tracer' || !event.hostile) continue
          if (Math.hypot(event.to.x - x, event.to.z - z) < 0.61) impact = true
        }
      }
      person.flinch = Math.max(impact ? 1 : m.hostageHP < previousHP ? 0.34 : 0, person.flinch * Math.exp(-7 * dt))
      person.alarm = damp(person.alarm, ease(charge, 0.16, 0.83), 10, dt)
      const shock = person.flinch
      const danger = person.alarm
      const phase = time * (1.83 + 0.19 * i) + 2.1 * i
      const breath = Math.sin(phase)
      const brace = (medic ? 0.178 : captain ? 0.018 : 0.066) + defending * (medic ? 0.071 : 0.128)
      const crouch = idle * (brace + 0.1 * danger + 0.07 * shock)
      const moving = travel > 0 && travel < end
      const climbing = assist > 0 && assist < 3.11
      // Blend from sprint cadence to a short stride before the ramp.
      const lobby = medic && check > 0
      pose(lobby ? (assist * 2.28) / 1.38 : travel, moving || climbing, dt, time, 0, 0, crouch)
      person.gait(go, departure)
      if (lobby) {
        body.rotation.x -= 0.15 * person.walking
        head.rotation.x += 0.09 * person.walking
      }
      // Procedural arm swing only drives the stride. Reset its unused axes
      // before blending back to the hand targets on the next frame.
      mesh.skeleton.bones[7].rotation.y = mesh.skeleton.bones[12].rotation.y = 0

      const dx = m.player.x - x
      const dz = m.player.z - z
      const proximity = 1 - ease(Math.hypot(dx, dz), 4, 12)
      const signalLeft = Math.max(indicate, m.freedom === 2 ? 0 : proximity * (1 - defending))
      // The captain checks the number as she raises it, then looks up
      // to meet Seojin's gaze. The others follow the key a beat later.
      const checkKey = captain ? ease(opening, 4.36, 4.85) - ease(opening, 5.34, 5.90) : 0
      const confirm = captain ? ease(opening, 5.94, 6.17) - ease(opening, 6.17, 6.49) : 0
      const shield = idle * clamp((medic ? 0.48 : 0) + defending * 0.71 + 0.42 * danger + 0.39 * shock, 0, 1)
      let look = (1 - i) * 0.38 + 0.16 * Math.sin(phase * 0.61)
      if (intro) look = lerp(look, captain ? -0.025 : (1 - i) * 0.91, signal)
      else look = lerp(look, Math.atan2(dx, dz) - mesh.rotation.y, proximity)
      if (intro) look = lerp(look, captain ? 0.43 : (1 - i) * 0.67, captain ? scan : glance)
      if (charge > 0) look = bearing - mesh.rotation.y
      if (captain) look = lerp(lerp(look, -0.61, checkKey), -0.88, signalLeft * 0.78) * (1 - useKey)
      look = clamp(Math.atan2(Math.sin(look), Math.cos(look)), -1.08, 1.08)
      person.look = damp(person.look, look, 7, dt)
      body.rotation.y += idle * person.look * 0.27
      body.rotation.z += idle * ((i - 1) * 0.071 + 0.012 * breath + 0.095 * shock)
      head.rotation.y = lerp(head.rotation.y, person.look * 0.73, idle)
      head.rotation.x += idle * (-crouch * 2.08 - 0.04 + 0.21 * shock + (captain ? 0.54 * useKey : 0.07 * breath))
      head.rotation.x += 0.36 * checkKey + 0.13 * confirm
      head.rotation.x -= captain ? 0.18 * scan : 0.15 * glance
      if (captain && voice) head.rotation.x += 0.019 * voice.emphasis
      head.rotation.z += idle * ((captain ? 0.082 * signal - 0.054 * twist : (i - 1) * 0.11 * shield) - shock * 0.062)
      body.rotation.z -= idle * (captain ? 0.05 * signal + 0.036 * twist : (i - 1) * 0.048 * shield)
      if (idle > 0) {
        if (captain) {
          // Present the key, indicate the terminal, then work the release
          // with both hands as the final wave crosses the concourse.
          reach(
            person,
            -1,
            idle,
            lerp(-0.226 - 0.139 * signalLeft, -0.031 - thumb, useKey),
            lerp(0.071 + 0.487 * signal + 0.29 * signalLeft, 0.336 - under, useKey),
            lerp(0.24 + 0.102 * signal + 0.278 * signalLeft, 0.53 - 0.12 * push, useKey),
          )
          reach(person, 1, idle, 0.105 - 0.041 * useKey, 0.368 - 0.056 * useKey + 0.012 * breath, 0.263)
        } else {
          for (const side of [-1, 1]) {
            const up = 0.66 + 0.026 * Math.sin(phase + side) - (medic && side > 0 ? 0.045 : 0)
            const yieldSpace = side > 0 && !medic ? Math.max(signal, signalLeft) : 0
            const width = lerp(0.39 + 0.022 * breath, 0.174, shield)
            reach(person, side, idle, side * width, up - 0.46 * yieldSpace, 0.188 - shield * 0.103 + 0.12 * yieldSpace)
          }
        }
      }
      if (wait > 0) {
        // The sentries face the incoming party, not the wall. Nod and
        // sweep an arm towards the open ramp as each patient passes.
        const guide = ease(departure, 0.35, 1.42) - ease(departure, 2.91, 3.65)
        const nod = ease(departure, 0.18, 0.44) - ease(departure, 0.44, 0.8)
        const side = i === 0 ? 1 : -1
        const sweep = ease(departure, 1.28, 1.93) - ease(departure, 2.21, 2.85)
        const wave = lerp(0.52 + 0.31 * Math.sin(phase * 1.6), guide - 0.32 * sweep, ease(departure, 0, 0.51))
        head.rotation.y = lerp(head.rotation.y, side * (0.9 * guide - 0.46) + 0.1 * breath, wait)
        head.rotation.x += wait * (0.2 * nod + 0.21 * support)
        if (!medic) {
          body.rotation.y += wait * side * 0.17 * sweep
          reach(person, side, wait, side * (0.47 + 0.27 * wave), 0.09 + 0.38 * wave, 0.25 + 0.22 * sweep)
          if (captain) reach(person, 1, wait, 0.081, 0.39, 0.26)
        } else if (cut) {
          // Shift toward the patient, then transfer weight to the rail.
          // Solve both contacts after the weight change.
          body.rotation.z += 0.046 * support - 0.098 * braceRail + 0.026 * transfer
          body.rotation.y += 0.34 * (ease(departure, 4.61, 5.24) - ease(departure, 5.57, 5.92))
          head.rotation.z += 0.092 * support
          // Approach from behind the sleeve, then retrace that arc.
          // A direct blend from the walking swing cuts through the elbow.
          const arm = patients[2].limbs[0].arm
          const withdraw = 1 - ease(departure, 4.91, 5.21) + ease(departure, 6.29, 6.57)
          arm.localToWorld(patientArm.set(-0.089 - 0.12 * withdraw, -0.168, -0.086 - 0.17 * withdraw))
          body.worldToLocal(patientArm)
          // Lower the hand alongside the hip before resuming the swing.
          const { arm: helpingArm, forearm: helpingSleeve } = person.limbs[1]
          const settle = ease(departure, 6.28, 6.46) - ease(departure, 6.99, 7.49)
          helpingArm.rotation.x = lerp(helpingArm.rotation.x, 0.09, settle)
          helpingArm.rotation.z = lerp(helpingArm.rotation.z, -0.015, settle)
          helpingSleeve.rotation.x = lerp(helpingSleeve.rotation.x, -0.45, settle)
          const shoulder = helpingArm.position
          patientArm.x = lerp(patientArm.x, shoulder.x - 0.027, withdraw)
          patientArm.y = lerp(patientArm.y, shoulder.y - 0.35, withdraw)
          patientArm.z = lerp(patientArm.z, shoulder.z - 0.215, withdraw)
          reach(person, 1, support, patientArm.x, patientArm.y, patientArm.z, true)
          // The rail hand comes off first, as the medic passes the post.
          const { arm: freeArm, forearm } = person.limbs[0]
          const lowerHand = ease(departure, 5.91, 6.32) * (1 - ease(departure, 6.92, 7.34))
          freeArm.rotation.x = lerp(freeArm.rotation.x, 0.07, lowerHand * 0.84)
          forearm.rotation.x = lerp(forearm.rotation.x, -0.61, lowerHand * 0.94)
          // Lift over the lower post, slide up the rail and rest at the
          // bend. The yellow tube above the black sleeve is 3 mm thinner.
          const railZ = lerp(-28.886, -29.489, ease(departure, 5.34, 5.87))
          const lift = 1 - ease(departure, 5.12, 5.37) + ease(departure, 5.96, 6.18)
          const clearance = 0.0574 - 0.003 * ease(-railZ, 29.463, 29.476) + 0.128 * lift
          patientArm.set(
            0.775 - 0.13 * (1 - ease(departure, 5.06, 5.36)),
            1.285 - (29.595 + railZ) * railSlope + clearance,
            railZ,
          )
          body.worldToLocal(patientArm)
          reach(person, -1, braceRail, patientArm.x, patientArm.y, patientArm.z, true)
          // Break eye contact before the patient turns back to the aisle.
          // Counter the gait yaw to hold a steady eye line on the climb.
          const checkBack = ease(departure, 5.19, 5.57) - ease(departure, 5.81, 6.02)
          const nod = ease(departure, 5.7, 5.856) - ease(departure, 5.856, 6.079)
          const lookAcross = ease(departure, 4.77, 5.18) - ease(departure, 6.08, 6.53)
          head.rotation.y = lerp(head.rotation.y, 0.91 - 0.79 * (body.rotation.y + person.hips.rotation.y), lookAcross)
          head.rotation.x = lerp(head.rotation.x, 0.362 - 0.195 * checkBack + 0.16 * nod, support)
        }
      }
      // Meet the key with a saccade just ahead of the head turn. Raise
      // the eyes to meet the player before the hand starts indicating left.
      const inspect = captain ? ease(opening, 4.19, 4.36) - ease(opening, 5.19, 5.43) : 0
      const present = captain ? ease(opening, 5.42, 5.69) - ease(opening, 7.13, 7.46) : 0
      const eyeContact = medic ? ease(departure, 5.07, 5.27) - ease(departure, 5.92, 6.19) : 0
      const eyes = idle * clamp(look * 0.46 + (look - person.look) * 1.54, -1, 1) + 0.91 * eyeContact - 0.46 * inspect
      const elevation = captain ? scan - inspect - useKey + 0.42 * present : glance - 0.85 * support + 0.53 * eyeContact
      const exertion = medic ? 0.49 * transfer + 0.23 * braceRail : 0
      const strain = clamp(0.78 * shock + 0.51 * danger + (captain ? 0.32 * useKey : 0.34 * shield + exertion), 0, 1)
      const flex = 0.43 * (1 - idle) + 0.3 * shield
      const open = braceRail * (1 - ease(departure, 5.26, 5.4) + ease(departure, 5.91, 6.12))
      const rig = poseResponder(
        mesh,
        time,
        eyes,
        strain,
        captain ? 0.81 + 0.12 * twist : flex + 0.54 * braceRail - 0.58 * open,
        captain ? 0.59 - 0.23 * useKey : flex - 0.39 * wait + 0.42 * support,
        i,
        captain ? voice?.jaw : 0,
        elevation + 0.59 * danger,
      )
      if (rig) {
        // Roll around the forearm axis so neither grip drifts as it turns.
        // Counter-flex the wrist to clear the inserted key.
        const left = person.limbs[0].forearm
        const right = person.limbs[1].forearm
        if (captain) {
          // Set the brass edge against the lock with the palm underneath,
          // then rotate through the quarter turn as the cylinder engages.
          left.rotateY(-0.51 * useKey - 0.39 * push + 1.13 * twist)
          const rest = idle * (1 - useKey)
          rig.left.palm.rotation.set(
            rest * (-0.18 - 0.61 * signal) - 0.17 * useKey + 0.17 * push,
            rest * (-0.2 - 0.2 * signalLeft - 0.2 * signal),
            rest * (-0.3 + 0.3 * signal - 0.3 * signalLeft) - 0.61 * useKey - 0.2 * push - 0.09 * twist,
          )
        }
        if (medic) rig.left.palm.quaternion.identity()
        if (braceRail > 0) {
          // Fingers close on the outer face, with the thumb inside.
          const tilt = 0.06 - 0.01 * ease(departure, 5.59, 5.94)
          upper.copy(railPalm).multiply(lower.setFromAxisAngle(across, -tilt))
          orientGlove(left, rig.left.palm, upper, braceRail)
          rig.left.thumb.rotation.x -= 0.58 * braceRail
          rig.left.thumb.rotation.z += 1.36 * braceRail
          rig.left.tips.rotation.z -= 0.6 * braceRail
        }
        rig.right.palm.rotation.set(0, 0, 0.13 * wait)
        if (support > 0) {
          patients[2].limbs[0].arm.getWorldQuaternion(upper).multiply(sleevePalm)
          orientGlove(right, rig.right.palm, upper, support)
          rig.right.thumb.rotation.z += 0.92 * support
        }
        if (!medic && !captain) {
          right.rotateY(0.58 * wait)
          rig.left.palm.rotation.x = -0.18 * idle * (1 - shield)
        }
      }
      if (captain) {
        glove.localToWorld(key.position.set(0.04 * (1 - useKey), -0.331 + 0.016 * useKey, 0.018 * (1 - useKey)))
        body.worldToLocal(key.position)
        // Present the plate on the curled fingers, rolling it over the
        // knuckles on the way up. Undo the wrist offset in lock space.
        const roll = 0.048 * signal * (1 - signal)
        // Shift the grip out to the thumb pad as the arm starts swinging.
        key.position.x += lerp(0.016 + roll, thumb, useKey) + 0.021 * start
        key.position.y += 0.007 * signal + lerp(0.008, under, useKey) + 0.023 * start
        key.position.z += 0.012 * signal * (1 - useKey)
        key.rotation.set(lerp(0.09, -Math.PI / 2, useKey), 1.57 * twist, -0.15 * (1 - useKey))
      }
      rig?.cargo?.(dt, body, person.hips, person.walking)
      if (captain) rig?.contact?.(key)
    }
    ground.update(dt)
    kit.update(time, m.freedom, defending, released)
    previousHP = m.hostageHP
  }
  return {
    update,
    steps: ground.steps,
    ready: Promise.all([suits, kit.ready]),
    boarding: { group: boarding, ready: suits },
    get portraits() {
      return !!people[2].mesh.skeleton.getBoneByName('CrewLids') && patients[2].mesh.material instanceof T.MeshStandardMaterial
    },
    friendlyNear: friendlySightline(group),
  }
}
