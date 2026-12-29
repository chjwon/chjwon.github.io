import * as THREE from 'three'
import type { WeaponState } from './weapon'

const { smoothstep } = THREE.MathUtils
const pi = Math.PI
const x = new THREE.Vector3(1, 0, 0)
const y = new THREE.Vector3(0, 1, 0)
const z = new THREE.Vector3(0, 0, 1)

// The fore-end stays in receiver space. Finger joints in hands.glb are in
// Blender bone space with zero roll, so all of them share this rest frame.
export function createGloves(root: THREE.Group) {
  const joint = (name: string) => {
    const bone = root.getObjectByName(name)
    if (!(bone instanceof THREE.Bone)) throw new Error('Missing glove joint ' + name)
    return bone
  }
  const hand = joint('Support')
  const bind = hand.quaternion.clone()
  const toBone = bind.clone().invert()
  const curl = (name: string, axis: THREE.Vector3) => {
    const bone = joint(name)
    const local = axis.clone().applyQuaternion(toBone)
    return (angle: number) => {
      bone.quaternion.setFromAxisAngle(local, angle)
      return bone
    }
  }
  root.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) o.frustumCulled = false
  })

  const fingers = [0, 1, 2, 3].map((i) => ({
    base: curl('FingerL' + i, z),
    tip: curl('FingerL' + i + 'Tip', z),
  }))
  const thumb = curl('ThumbL', y)
  const thumbTip = curl('ThumbTipL', y)
  // Seat the heel of the firing hand against the backstrap. Each digit
  // tightens progressively instead of rotating the whole hand on a shot.
  joint('Trigger').position.z += 4.55
  const clenched = [0, 1, 2].map((i) => curl('FingerR' + i + 'Tip', y))
  const trigger = curl('IndexR', y)
  const triggerTip = curl('IndexRTip', y)
  const releaseThumb = curl('ThumbR', y)
  const releaseTip = curl('ThumbRTip', x)
  const rightArm = curl('SleeveR', x)
  const leftArm = joint('SleeveL')
  const wrist = leftArm.position.clone()
  const spreadAxis = y.clone().applyQuaternion(toBone)
  const axis = new THREE.Vector3(-0.68, -0.38, 0.77).normalize()
  const grip = new THREE.Vector3(0, -100, -291)
  const pivot = hand.position.clone().sub(grip)
  const target = new THREE.Vector3()
  const v = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const roll = new THREE.Quaternion()
  const vertical = new THREE.Quaternion().setFromAxisAngle(x, pi / 2 + 0.12)
  const pinch = new THREE.Quaternion().setFromAxisAngle(x, pi / 2)
  const identity = new THREE.Quaternion()

  function update(s: WeaponState, mag: THREE.Object3D, bolt: THREE.Object3D, squeeze: number) {
    const r = s.reload
    const grab = smoothstep(r, 0.03, s.empty ? 0.277 : 0.186)
    const rack = s.empty ? smoothstep(r, 0.605, 0.685) : 0
    const release = smoothstep(r, s.empty ? 0.719 : 0.662, s.empty ? 0.942 : 0.901)
    const lift = smoothstep(r, 0, 0.236) - smoothstep(r, s.empty ? 0.744 : 0.682, 1)
    const throwing = Math.sin(pi * s.grenade)
    const arc = Math.sin(pi * grab) + Math.sin(pi * release)
    const index = smoothstep(r, 0.322, 0.468) - smoothstep(r, 0.484, 0.602)
    const open = arc + 0.62 * Math.sin(pi * rack) + throwing
    const hold = (grab - rack) * (1 - release)
    const pull = rack * (1 - release)
    const latch = s.empty ? 0.115 : 0.183
    const press = smoothstep(r, latch - 0.067, latch) - smoothstep(r, latch, latch + 0.068)
    const unlatch = s.empty ? smoothstep(r, 0.702, 0.739) - smoothstep(r, 0.739, 0.813) : 0

    // Keep the palm attached as the magazine swings and pitches. Approach
    // from below the handguard, then reach around the receiver to the bolt.
    v.set(0, s.parts.magazine === 'extended' ? -261 : -250, -135.5)
      .applyQuaternion(mag.quaternion)
      .add(mag.position)
    target.copy(grip).lerp(v, grab)
    // Release the handle at full travel; the return spring closes the bolt
    // while the hand clears it, never dragging the palm forward with it.
    const hook = r < 0.718 ? bolt.position.z : 47
    target.lerp(v.set(-57, -115, -112 + hook), rack).lerp(grip, release)
    target.x -= 95 * arc + 71 * Math.sin(pi * rack) + 148 * throwing + 28 * unlatch
    target.z += 28 * arc - 24 * Math.sin(pi * rack)
    target.y -= 92 * arc + 67 * throwing
    turn.copy(mag.quaternion).multiply(vertical).slerp(pinch, rack)
    turn.slerp(identity, 1 - grab + release)
    hand.scale.x = 1 - 0.252 * hold - 0.178 * pull
    hand.position.copy(pivot).multiply(hand.scale).applyQuaternion(turn).add(target)
    hand.quaternion.copy(turn).multiply(bind)

    // Keep the elbow down as the rifle cants. Compensate for the palm turn
    // at the cuff so the sleeve never rotates through the player's face.
    v.set(-0.68 + 0.46 * lift, -0.38 - 0.7 * lift, 0.77 - 0.38 * lift)
    v.z += 0.29 * index
    v.y += 0.07 * s.kick + Math.sin(s.time * 1.8) * 0.018 * (1 - s.aim)
    roll.setFromUnitVectors(axis, v.normalize())
    leftArm.quaternion.copy(toBone).multiply(turn.invert()).multiply(roll).multiply(bind)
    leftArm.position.copy(wrist).addScaledVector(v.applyQuaternion(turn).applyQuaternion(toBone), 18 * lift)
    rightArm(0.48 * lift + 0.07 * s.kick)
    for (let i = 0; i < fingers.length; i++) {
      // The index hooks the charging handle. The smaller fingers remain
      // curled while the hand travels between the three contact points.
      const lag = 0.006 * i
      const peel = Math.sin(pi * smoothstep(r, 0.016 + lag, s.empty ? 0.265 + lag : 0.152 + lag))
      const close = Math.sin(
        pi * smoothstep(r, (s.empty ? 0.707 : 0.654) + lag, (s.empty ? 0.937 : 0.899) + lag * 0.25),
      )
      const flex = (peel + close + throwing + 0.61 * Math.sin(pi * rack)) * (1 - 0.13 * i)
      const finger = fingers[i].base(-0.32 * flex + (0.12 + i * 0.04) * pull + 0.023 * squeeze)
      finger.rotateOnAxis(spreadAxis, (1.4 - i) * 0.074 * flex)
      fingers[i].tip(-0.56 * flex + (0.165 + 0.021 * i) * hold + (0.63 + 0.19 * i) * pull)
    }
    for (let i = 0; i < clenched.length; i++) clenched[i](0.107 + 0.017 * i + 0.033 * lift + 0.052 * squeeze)
    thumb(0.34 * open - 0.13 * hold)
    thumbTip(0.24 * open - 0.19 * pull)
    trigger(0.071 * squeeze - 0.146 * lift)
    triggerTip(0.19 * squeeze - 0.53 * lift)
    releaseThumb(0.097 * press - 0.045 * lift)
    releaseTip(0.12 * press)
  }
  return { update }
}
