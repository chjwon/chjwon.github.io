import * as T from 'three'
import { model } from './asset'
import type { WeaponState } from './weapon'

const { smoothstep } = T.MathUtils

function posePistol(root: T.Group, rig: T.Group) {
  const joint = (name: string) => {
    const bone = rig.getObjectByName(name)
    if (!(bone instanceof T.Bone)) throw Error('Missing SP-12 glove joint ' + name)
    return bone
  }
  let skinned = false
  rig.traverse((o) => {
    if (!(o instanceof T.SkinnedMesh)) return
    skinned = true
    o.frustumCulled = false
    const m = o.material
    if (m instanceof T.MeshStandardMaterial && m.map) m.map.anisotropy = 4
  })
  if (!skinned) throw Error('Missing SP-12 glove skin')
  const support = joint('Support')
  const trigger = joint('Trigger')
  const bind = support.quaternion.clone()
  const toLocal = bind.clone().invert()
  const finger = (name: string) => ({
    base: joint(name),
    tip: joint(name + 'Tip'),
  })
  const fingers = [0, 1, 2, 3].map((i) => finger('FingerL' + i))
  const knuckles = [0, 1, 2].map((i) => finger('FingerR' + i))
  const index = finger('IndexR')
  const release = finger('ThumbR')
  const thumb = finger('ThumbL')
  const across = new T.Vector3(1, 0, 0).applyQuaternion(toLocal)
  const vertical = new T.Vector3(0, 1, 0).applyQuaternion(toLocal)
  const forward = new T.Vector3(0, 0, 1).applyQuaternion(toLocal)
  const palm = support.position.clone()
  const turn = new T.Quaternion(),
    inverse = new T.Quaternion(),
    target = new T.Vector3()

  // Project each cuff toward its own elbow in camera space, then solve
  // relative to the turned palm. The bone's origin stays in the wrist.
  function forearm(name: string, hand: T.Bone, rest: T.Vector3, elbowX: number) {
    const sleeve = joint(name)
    const axis = rest.normalize()
    const direction = new T.Vector3()
    const swing = new T.Quaternion()
    return () => {
      target.copy(sleeve.position).applyQuaternion(hand.quaternion).add(hand.position)
      direction.set(elbowX, -385, 67).sub(root.position).applyQuaternion(inverse).sub(target)
      swing.setFromUnitVectors(axis, direction.normalize())
      sleeve.quaternion.copy(hand.quaternion).invert().multiply(swing).multiply(bind)
    }
  }
  const leftArm = forearm('SleeveL', support, new T.Vector3(-0.67, -0.51, 0.68), -272)
  const rightArm = forearm('SleeveR', trigger, new T.Vector3(0.43, -0.55, 0.79), 296)

  return (s: WeaponState, mag: T.Group, squeeze: number, press: number, unlock: number, lift: number) => {
    const r = s.reload
    const begin = s.empty ? 0.292 : 0.182
    const grab = smoothstep(r, 0.013, begin)
    const regrip = smoothstep(r, 0.7, 0.942)
    const hold = grab - regrip
    const toss = Math.sin(Math.PI * s.grenade)
    const peel = Math.sin(Math.PI * grab),
      close = Math.sin(Math.PI * regrip)
    const open = peel + close + toss
    const extension = s.parts.magazine === 'extended' ? 34 : s.parts.magazine === 'quick' ? 6 : 0

    // Touch the floor plate first. As the magazine clears the well the
    // index curls around its spine, unrolling again for the heel strike.
    const loose = smoothstep(-mag.position.y, 14, 99)
    const depth = extension - 17 * loose
    const check = s.empty ? 0 : smoothstep(r, 0.616, 0.663) - smoothstep(r, 0.663, 0.716)
    target
      .set(9, -177 - depth - 12 * check, -17 + depth * 0.21)
      .applyQuaternion(mag.quaternion)
      .add(mag.position)
    support.position.copy(palm).lerp(target, hold)
    support.position.x -= (s.empty ? 119 : 44) * peel + 42 * close + 140 * toss
    support.position.y -= 16 * peel + 20 * close + 123 * toss
    support.position.z += 14 * close + 18 * peel
    turn.identity().slerp(mag.quaternion, hold)
    support.quaternion.copy(turn).multiply(bind)
    support.rotateOnAxis(across, 0.5 * hold + 0.13 * close)
    support.rotateOnAxis(forward, 0.42 * hold + 0.34 * peel + 0.34 * close)
    support.rotateOnAxis(vertical, 0.04 * hold - 0.14 * open)
    for (let i = 0; i < 4; i++) {
      const lag = i * 0.006
      const flex =
        (Math.sin(Math.PI * smoothstep(r, 0.013 + lag, begin + lag)) +
          Math.sin(Math.PI * smoothstep(r, 0.7 + lag, 0.942 + lag)) +
          toss) *
        (1 - 0.095 * i)
      const { base, tip } = fingers[i]
      base.quaternion.setFromAxisAngle(vertical, 0.45 * flex - (0.31 + 0.044 * i) * hold - 0.021 * squeeze)
      base.rotateOnAxis(forward, (1.5 - i) * 0.073 * flex)
      tip.quaternion.setFromAxisAngle(vertical, 0.61 * flex - (0.085 + 0.225 * i) * hold)
    }
    thumb.base.quaternion.setFromAxisAngle(across, 0.065 * open + (0.53 + 0.18 * loose) * hold)
    thumb.base.rotateOnAxis(vertical, 0.22 * open - (0.18 + 0.14 * loose) * hold)
    thumb.tip.quaternion.setFromAxisAngle(vertical, 0.24 * open + 0.31 * hold)
    thumb.tip.rotateOnAxis(across, -(0.98 + 0.16 * loose) * hold)
    // The index floats clear of the guard while changing a magazine.
    // The right thumb travels down to the catch, then up to the stop.
    index.base.quaternion.setFromAxisAngle(vertical, 0.038 * squeeze - 0.24 * lift)
    index.tip.quaternion.setFromAxisAngle(vertical, 0.089 * squeeze - 0.73 * lift)
    release.base.quaternion.setFromAxisAngle(across, -0.22 * press + 0.124 * unlock)
    release.base.rotateOnAxis(vertical, 0.056 * press - 0.035 * unlock)
    release.tip.quaternion.setFromAxisAngle(across, -0.126 * press + 0.143 * unlock)
    release.tip.rotateOnAxis(vertical, -0.087 * (press + unlock))
    for (const f of knuckles) {
      f.base.quaternion.setFromAxisAngle(vertical, 0.014 * squeeze)
      f.tip.quaternion.setFromAxisAngle(vertical, 0.032 * squeeze)
    }
    inverse.copy(root.quaternion).invert()
    leftArm()
    rightArm()
  }
}

export function pistolGloves(root: T.Group, fallback: T.Group) {
  let pose: ReturnType<typeof posePistol> | undefined
  const ready = model(root, 'pistol-gloves', (rig) => {
    pose = posePistol(root, rig)
    root.add(rig)
    fallback.visible = false
  })
  return {
    ready,
    get pose() {
      return pose
    },
  }
}
