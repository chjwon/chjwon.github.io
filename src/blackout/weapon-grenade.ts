import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { model } from './asset'
import { batch } from './weapon-mesh'
import type { WeaponState } from './weapon'
import type { Mission } from './mission'

const { smoothstep, lerp } = T.MathUtils
const release = 0.42 // Mission.toss spawns its projectile on this frame
const half = Math.PI * 0.5
const x = new T.Vector3(1, 0, 0),
  y = new T.Vector3(0, 1, 0),
  z = new T.Vector3(0, 0, 1)

// Borrow the support hand rig from hands.glb. The copy owns its pose but
// shares the woven normal maps and all vertex buffers with the receiver.
function grip(source: T.Group, rig: T.Group) {
  const glove = clone(source)
  const bone = (name: string) => {
    const b = glove.getObjectByName(name)
    if (!(b instanceof T.Bone)) throw new Error('Missing throw joint ' + name)
    return b
  }
  const support = bone('Support')
  const bind = support.quaternion.clone(),
    inv = bind.clone().invert()
  const flex = (name: string, axis: T.Vector3) => {
    const b = bone(name)
    const local = axis.clone().applyQuaternion(inv)
    return (r: number) => {
      b.quaternion.setFromAxisAngle(local, r)
      return b
    }
  }
  const fingers = [0, 1, 2, 3].map((i) => ({ base: flex('FingerL' + i, z), tip: flex('FingerL' + i + 'Tip', z) }))
  const thumb = flex('ThumbL', y),
    tip = flex('ThumbTipL', y)
  const spread = y.clone().applyQuaternion(inv)
  const sleeve = bone('SleeveL')
  const axis = new T.Vector3(-0.68, -0.38, 0.77).normalize()
  const aim = new T.Vector3()
  const roll = new T.Quaternion()
  const vertical = new T.Quaternion().setFromAxisAngle(x, half)
  const rot = new T.Quaternion()
  const pivot = support.position.clone().sub(new T.Vector3(0, -102, -291))
  // The right hand meshes are part of the same skin, out of shot.
  bone('Trigger').position.set(0, 0, 2800)
  glove.traverse((o) => {
    if (o instanceof T.SkinnedMesh) o.frustumCulled = false
  })
  rig.add(glove)
  return (t: number) => {
    const open = smoothstep(t, 0.377, 0.512),
      close = smoothstep(t, 0.57, 0.84)
    rot.copy(rig.quaternion).multiply(vertical)
    support.quaternion.copy(vertical).multiply(bind)
    support.position.copy(pivot).applyQuaternion(vertical)
    // Anchor the elbow below and behind the wrist as the palm turns over.
    aim
      .set(-0.59 - 0.19 * open, -0.73 + 0.14 * close, 0.72 + 0.19 * open)
      .normalize()
      .applyQuaternion(rot.invert())
    roll.setFromUnitVectors(axis, aim)
    sleeve.quaternion.copy(inv).multiply(roll).multiply(bind)
    thumb(0.31 * open - 0.22 * close)
    tip(0.44 * open - 0.43 * close)
    for (let i = 0; i < 4; i++) {
      const f = fingers[i]
      const peel = smoothstep(t, 0.395 - 0.014 * i, 0.515 - 0.009 * i) - 0.79 * close
      f.base(0.044 - (0.33 + i * 0.038) * peel).rotateOnAxis(spread, (1.6 - i) * 0.12 * peel)
      f.tip(0.08 - (0.65 + i * 0.07) * peel)
    }
  }
}

function proxy(container: T.Group, hand: T.Group) {
  const b = batch()
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.34 })
  b.cylinder(0x485460, 0, 0, 0, 36, 114, 'y')
  for (const sign of [-1, 1]) {
    b.cylinder(0xff8f16, 0, sign * 39, 0, 37, 8, 'y')
    b.cylinder(0x202932, 0, sign * 49, 0, 38, 7, 'y')
  }
  b.cylinder(0x687380, 0, 63, 0, 21, 13, 'y')
  b.box(0x283034, 0, 76, 0, 38, 16, 23, 3)
  b.box(0xd3d5b4, 0, -4, 31, 43, 45, 14, 5)
  b.box(0x20313c, 0, 5, 38, 38, 20, 2)
  b.build(container, mat)
  b.box(0xb0b8aa, 9, 85, 0, 54, 5, 18, 2)
  b.box(0xff8721, 41, 38, 0, 6, 94, 17, 2)
  b.build(container, mat).name = 'PulseLever'
  b.bulb(0x504e42, -42, -7, -11, 28, 59, 43)
  for (let i = 0; i < 4; i++) b.bulb(0x635e4d, 12, 31 - 20 * i, -27, 41, 11, 21)
  b.bulb(0x524f45, -33, 18, 27, 20, 47, 15)
  const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
  b.build(hand, fabric)
  b.cylinder(0x394038, 0, 274, 0, 78, 548, 'y', 15, 45)
  b.cylinder(0x20282b, 0, 17, 0, 51, 35, 'y')
  b.cylinder(0x60615a, 0, 13, 0, 52, 8, 'y')
  const sleeve = b.build(hand, fabric)
  sleeve.position.set(-58, -37, -9)
  const v = new T.Vector3(),
    q = new T.Quaternion()
  return (rotation: T.Quaternion) => {
    v.set(-0.71, -0.72, 0.72).normalize().applyQuaternion(q.copy(rotation).invert())
    sleeve.quaternion.setFromUnitVectors(y, v)
  }
}

// Unevenly timed keys. Lift from the vest, cock, accelerate through the
// release point and let the wrist continue as the fingers spread.
const arc = [
  [0, -208, -332, -309, -0.46, 0.46, -0.7],
  [0.132, -111, -64, -329, -0.24, 0.35, -0.38],
  [0.23, -98, -39, -300, -0.12, 0.46, -0.21],
  [0.309, -138, -26, -316, 0.24, 0.57, 0.09],
  [release, -68, 57, -556, -0.32, 0.21, -0.43],
  [0.494, -19, 27, -645, -0.56, 0.72, -0.62],
  [0.62, -12, -76, -546, -0.74, 1.12, -0.82],
  [0.83, -112, -330, -329, -0.62, 0.21, -0.35],
  [1, -188, -395, -294, -0.41, 0.28, -0.52],
]
function sample(t: number, out: number[]) {
  let j = 1
  while (j < arc.length - 1 && t > arc[j][0]) j++
  const a = arc[j - 1],
    b = arc[j],
    prev = arc[j - 2] ?? a,
    next = arc[j + 1] ?? b
  const span = b[0] - a[0],
    u = (t - a[0]) / span
  for (let i = 1; i < 7; i++) {
    const start = (b[i] - prev[i]) / (b[0] - prev[0])
    const end = (next[i] - a[i]) / (next[0] - a[0])
    out[i] = lerp(a[i], b[i], u * u * (3 - 2 * u)) + span * u * (1 - u) * (start * (1 - u) - end * u)
  }
}

export function createGrenade(scene: T.Scene) {
  const rig = new T.Group(),
    can = new T.Group(),
    hand = new T.Group(),
    fallback = new T.Group()
  const sleeve = proxy(fallback, hand)
  can.add(fallback)
  rig.add(hand, can)
  rig.visible = false
  scene.add(rig)
  const pool: { item: T.Group; glow: T.MeshBasicMaterial }[] = []
  const flight = new T.Group()
  flight.visible = false
  scene.add(flight)
  const hinge = new T.Vector3(-15, 80, 0)
  let lever = fallback.getObjectByName('PulseLever')!
  let pose: ReturnType<typeof grip> | undefined
  function gloves(root: T.Group) {
    pose = grip(root, rig)
    hand.visible = false
  }
  const ready = model(scene, 'emp', (root) => {
    const spoon = root.getObjectByName('PulseLever')
    const led = root.getObjectByName('PulseLED')
    if (!spoon || !(led instanceof T.Mesh)) throw new Error('Missing pulse canister parts')
    if (led.material instanceof T.MeshStandardMaterial) {
      led.material.emissive.set(0xff8e14)
      led.material.emissiveIntensity = 2.4
    }
    root.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial && o !== led) {
        o.material.envMapIntensity = 1.8
      }
    })
    // Streaming may finish after a first throw. Upgrade any pooled
    // proxies without replacing their positions or visual fuse timers.
    for (const { item } of pool) {
      item.children[0].visible = false
      const copy = root.clone()
      copy.getObjectByName('PulseLever')!.visible = false
      item.add(copy)
    }
    flight.clear()
    lever = spoon
    fallback.visible = false
    can.add(root)
  })
  // The spoon separates when the fingers release. Its short visible
  // trajectory is bound to the same phase, so cancellation and checkpoints
  // never leave a stray object or a timer behind.
  const frame = arc[4]
  const detach = new T.Quaternion().setFromEuler(new T.Euler(frame[4], frame[5], frame[6], 'YXZ'))
  const key: number[] = []
  function update(s: WeaponState) {
    const t = s.grenade
    flight.visible = t >= release && t < 0.81
    rig.visible = t > 0 && t < 0.86
    if (!rig.visible) return
    sample(t, key)
    const width = Math.min(1, s.aspect / 1.38)
    rig.position.set(key[1] * width, key[2], key[3] - 88 * (1 - width))
    rig.rotation.set(key[4], key[5], key[6], 'YXZ')
    if (pose) pose(t)
    else sleeve(rig.quaternion)
    can.visible = t < release
    lever.rotation.z = 0.34 * smoothstep(t, 0.36, release)
    lever.position.copy(hinge).applyQuaternion(lever.quaternion).negate().add(hinge)
    if (flight.visible) {
      if (!flight.children.length) flight.add(lever.clone())
      const u = (t - release) * 0.65
      flight.position.set(
        frame[1] * width + 2060 * u,
        frame[2] + 960 * u - 14000 * u * u,
        frame[3] - 88 * (1 - width) - 1090 * u,
      )
      flight.quaternion.copy(detach)
      flight.rotateZ(32 * u).rotateX(17 * u)
    }
  }
  const turn = new T.Quaternion()
  const euler = new T.Euler()
  const local = new T.Vector3()
  const launch = new WeakMap<Mission['bombs'][number], T.Quaternion>()
  function projectiles(world: T.Scene, camera: T.PerspectiveCamera, m: Mission) {
    const count = m.status === 'won' ? 0 : m.bombs.length
    for (let i = count; i < pool.length; i++) pool[i].item.visible = false
    for (let i = 0; i < count; i++) {
      const b = m.bombs[i]
      if (!pool[i]) {
        const part = can.clone()
        part.name = 'Thrown EMP'
        part.traverse((o) => {
          if (o.name === 'PulseLever') o.visible = false
        })
        const halo = new T.Mesh(
          new T.SphereGeometry(58, 12, 8),
          new T.MeshBasicMaterial({
            color: 0xff8a1b,
            transparent: true,
            depthWrite: false,
            blending: T.AdditiveBlending,
          }),
        )
        part.add(halo)
        pool.push({ item: part, glow: halo.material })
      }
      const { item, glow } = pool[i]
      if (item.parent !== world) world.add(item)
      item.visible = true
      const age = 1.7 - b.life
      let view = launch.get(b)
      if (!view) {
        view = camera.quaternion.clone()
        launch.set(b, view)
      }
      // Keep tumbling through a bounce, losing spin as the fuse expires.
      const phase = age * (14 - 3.35 * age)
      item.quaternion
        .copy(view)
        .multiply(turn.setFromEuler(euler.set(frame[4] - phase, frame[5] + age * 3, frame[6] + age * 4, 'YXZ')))
      item.position.set(b.p.x, b.p.y, b.p.z)
      // Physics originates at the eye. Fade out the hand-to-eye offset
      // over the first metre. Never feed the visual offset into hit tests.
      const width = Math.min(1, camera.aspect / 1.38)
      const scale =
        Math.tan((camera.fov * Math.PI) / 360) / Math.tan(((55 + 18 * Math.max(0, 1 - camera.aspect)) * Math.PI) / 360)
      const blend = 1 - smoothstep(age, 0, 0.108)
      local.set(frame[1] * width * scale, frame[2] * scale, frame[3] - 88 * (1 - width)).applyQuaternion(view)
      item.position.addScaledVector(local, blend * 0.001)
      const distance = camera.position.distanceTo(item.position)
      item.scale.setScalar(0.001 * lerp(scale, 1.12, 1 - blend) * (1 + 0.35 * smoothstep(distance, 1.4, 6)))
      glow.opacity = smoothstep(distance, 0.85, 4) * (0.42 + 0.33 * Math.sin(42 * age + age * age * 6))
    }
  }
  // The visible projectile is a clone sharing the in-hand mesh and
  // materials. Move the pool with the weapon before releasing a level.
  function park() {
    rig.visible = flight.visible = false
    for (const { item } of pool) {
      item.visible = false
      scene.add(item)
    }
  }
  return { ready, update, gloves, projectiles, park }
}
