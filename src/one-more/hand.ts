import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import type { Device } from './simulation'

const { lerp, smoothstep } = T.MathUtils
const { sin, PI } = Math
const rad = PI / 180

// Degrees of flexion from the authored pose. Each digit has an independent
// proximal, intermediate and distal joint and an amount of inward rotation.
const digits = ['Index', 'Middle', 'Ring', 'Little', 'Thumb'] as const
const relaxed = [
  [13, 21, 9, 6],
  [17, 26, 12, 1],
  [21, 33, 14, -5],
  [24, 37, 17, -12],
  [9, 15, 16, -6],
]
const gestures = {
  point: [
    [-4, 7, 8, 5],
    [38, 67, 31, 1],
    [44, 74, 35, -5],
    [50, 76, 39, -12],
    [19, 27, 18, -14],
  ],
  grip: [
    [24, 78, 48, 6],
    [31, 81, 53, 1],
    [37, 83, 52, -5],
    [39, 80, 52, -12],
    [22, 26, 24, -16],
  ],
  palm: [
    [9, -5, 2, 0],
    [8, -5, 4, 0],
    [8, -4, 4, -1],
    [9, -6, 5, 0],
    [-3, 1, 5, 4],
  ],
}
type Gesture = keyof typeof gestures

function rig(source: T.Object3D) {
  const root = clone(source)
  const palette = new Set<T.Skeleton>()
  root.traverse((o) => {
    if (o instanceof T.SkinnedMesh) {
      palette.add(o.skeleton)
      // Skin bounds in the bind pose do not contain a fist or a bent thumb.
      o.frustumCulled = false
      o.receiveShadow = true
    }
  })
  const joints = digits.map((name) =>
    [0, 1, 2].map((i) => {
      const bone = root.getObjectByName(name + i)!
      return { bone, bind: bone.quaternion.clone() }
    }),
  )
  const offset = new T.Quaternion()
  const rotation = new T.Euler()
  return {
    root,
    flex(time: number, pose: Gesture, amount: number) {
      // The heel arrives first. Little and ring fingers flatten last against
      // glass, while in a power grip they start closing before the index.
      for (let i = 0; i < digits.length; i++) {
        const rest = relaxed[i],
          held = gestures[pose][i]
        const delay = (pose === 'grip' ? 4 - i : i) * 0.053
        const t = smoothstep(amount, delay, 1)
        const tremor = (0.9 * sin(time * 3.5 + i * 1.86) + 0.47 * sin(time * 6 + i * 0.79)) * (1 - 0.82 * t)
        for (let j = 0; j < 3; j++) {
          const { bone, bind } = joints[i][j]
          const flex = lerp(rest[j], held[j], t) + tremor
          const adduct = j ? 0 : lerp(rest[3], held[3], t)
          offset.setFromEuler(rotation.set(flex * rad, 0, adduct * rad, 'ZXY'))
          bone.quaternion.copy(bind).multiply(offset)
        }
      }
    },
    dispose() {
      root.removeFromParent()
      palette.forEach((s) => s.dispose())
    },
  }
}

/** A common mesh and texture set, with separate skeletons for every wrist. */
export async function loadHands() {
  const { scene } = await new GLTFLoader().loadAsync('/games/one-more/hands.glb')
  const source = scene.getObjectByName('Hand')!
  const sleeve = scene.getObjectByName('Cuff')!
  const materials = new Set<T.MeshStandardMaterial>()
  const buffers = new Set<T.BufferGeometry>()
  const textures = new Set<T.Texture>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    buffers.add(o.geometry)
    for (const m of [o.material].flat()) {
      if (materials.has(m)) continue
      materials.add(m)
      if (!m.map) continue
      textures.add(m.map)
      m.map.anisotropy = 4
      m.bumpMap = m.map
      m.bumpScale = m.name === 'Dermis' ? 0.00024 : 0.00045
      if (m.name === 'Dermis') {
        m.color.setRGB(0.83, 1.05, 1.15)
        m.emissiveMap = m.map
        m.emissive.setRGB(0.048, 0.046, 0.041)
      }
    }
  })
  return {
    createActor(side: -1 | 1) {
      const hand = rig(source)
      hand.root.scale.x = -side
      hand.root.traverse((o) => {
        if (o instanceof T.Mesh) o.castShadow = true
      })
      return {
        root: hand.root,
        update(time: number, palm: number, reach: number, isGrip = false) {
          hand.flex(time + side * 0.6, palm > 0 ? 'palm' : isGrip ? 'grip' : 'point', Math.max(palm, reach))
        },
        dispose: hand.dispose,
      }
    },
    createPlayer() {
      const hand = rig(source)
      const root = new T.Group()
      const arm = new T.Group()
      arm.add(hand.root, sleeve.clone())
      arm.rotation.set(-PI / 2, PI, 0)
      root.add(arm)
      root.visible = false
      const local = new T.Vector3()
      let gesture: Gesture = 'point'
      let wheel = false,
        turn = 0
      return {
        root,
        update(amount: number, time: number, held?: Device | null, progress = 0) {
          root.visible = amount > 0.001
          if (!root.visible) return
          // Keep the last pose during release instead of snapping to a point.
          if (held) {
            gesture =
              held === 'stop'
                ? 'palm'
                : ['lever', 'air', 'lock', 'wheel', 'window', 'aisle'].includes(held)
                  ? 'grip'
                  : 'point'
            wheel = held === 'wheel'
            turn = progress
          }
          const travel = smoothstep(amount, 0, 0.98)
          // The wheel turns eight radians in four seconds. Follow its rim
          // during each pull, then uncurl and reach back for the next spoke.
          const cycle = (turn * 5) % 1
          const returnStroke = smoothstep(cycle, 0.72, 1)
          const release = wheel ? sin(PI * returnStroke) : 0
          const angle = 1.12 - 1.6 * (cycle - returnStroke)
          const close = smoothstep(amount, gesture === 'grip' ? 0.5 : 0.12, 1)
          hand.flex(time, gesture, close * (1 - release))
          const drop = 1 - travel
          const arc = 4 * travel * drop
          const breathe = sin(time * 2.6) * 0.006
          const palm = gesture === 'palm' ? travel : 0
          const grip = gesture === 'grip' ? travel : 0
          root.rotation.set(
            0.2 + 0.29 * travel + 0.94 * palm + 0.064 * grip + breathe,
            0.53 - 0.12 * travel - 0.34 * palm - 0.02 * grip + arc * 0.14,
            -0.5 +
              0.18 * travel +
              0.27 * palm +
              0.086 * grip -
              arc * 0.16 +
              (wheel ? grip * (angle - 0.85) * 0.59 : 0),
            'YXZ',
          )
          // Rotate around the contact, keeping the fingertip stationary as
          // the forearm moves with breathing. The device is at camera -Z.
          if (gesture === 'palm') local.set(0, -0.022, -0.073)
          else if (gesture === 'grip') local.set(-0.006, -0.04, -0.116)
          else local.set(-0.035, 0, -0.178)
          local.applyQuaternion(root.quaternion)
          root.position.set(drop * 0.178 + arc * 0.024, -drop * 0.42 + arc * 0.036, -0.53 + drop * 0.115)
          root.position.sub(local)
          if (wheel) {
            // Perspective of the tilted view from the wheel's standing mark.
            const dy = 0.255 * sin(angle)
            const project = 0.53 / (0.874 - 0.535 * dy)
            root.position.x += travel * project * 0.255 * Math.cos(angle)
            root.position.y += travel * project * (0.845 * dy + 0.029)
            root.position.z += 0.048 * release
          } else if (gesture === 'grip') {
            // The handle drops below the aim point as the lever pivots.
            root.position.x += 0.032 * grip
            root.position.y -= 0.075 * grip
          }
          // Place the grip at the hardware's actual depth. Uniformly scaling
          // the camera-space arm keeps its framing while allowing the bar to
          // occlude curled fingertips on the far side.
          const depth = wheel ? 0.874 - 0.535 * 0.255 * sin(angle) : 0.793
          const scale = lerp(1, depth / 0.53, grip)
          root.scale.setScalar(scale)
          root.position.multiplyScalar(scale)
        },
        dispose() {
          hand.dispose()
          root.removeFromParent()
        },
      }
    },
    dispose() {
      materials.forEach((m) => m.dispose())
      buffers.forEach((g) => g.dispose())
      textures.forEach((t) => {
        t.dispose()
        t.image?.close?.()
      })
    },
  }
}

export type Hands = Awaited<ReturnType<typeof loadHands>>
