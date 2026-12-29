import * as T from 'three'
import { model } from './asset'
import { paneTouch, windowCut } from './story'

const { smoothstep: ease } = T.MathUtils
const fingers = ['Index', 'Middle', 'Ring', 'Little', 'Thumb']
// The occupied pane is 4 mm laminated glass. The compressed outer
// surface varies from 1.31292 to 1.31313 m under the fingertip pads.
const paneX = 1.3135
// The heel lands on the sound cue. The two longest digits follow first.
const land = [0.12, 0.08, 0.17, 0.24, 0.27]
const peel = [4.75, 4.71, 4.65, 4.55, 4.59]

// The outside of 07's right window is +X. Art is in millimetres with
// the flattened pads at local Z = 0. The hand, dad and wet glass ride
// on the same suspension, even when the cut is restored mid-gesture.
export function windowTouch(bus: T.Group, probe: T.Texture | null) {
  const anchor = new T.Group()
  anchor.rotation.y = Math.PI / 2
  anchor.visible = false
  bus.add(anchor)
  let available = false
  let visible = false
  let previous = -1
  const shape: Array<(unfold: number) => void> = []
  const ready = model(anchor, 'promise', (rig) => {
    const joint = (name: string) => {
      const item = rig.getObjectByName(name)
      if (!(item instanceof T.Bone)) throw Error('Missing hand joint ' + name)
      return item
    }
    const toLocal = joint('Palm07').quaternion.clone().invert()
    for (const [i, name] of fingers.entries()) {
      const thumb = i === 4
      const axis = new T.Vector3(1, thumb ? -1.2 : (i - 1) * 0.17, 0).normalize().applyQuaternion(toLocal)
      const chain = [joint(name), joint(name + 'Mid'), joint(name + 'Tip')]
      shape.push((bend: number) => {
        const scale = bend * (thumb ? 0.59 : 0.81 + i * 0.12)
        chain[0].quaternion.setFromAxisAngle(axis, -0.22 * scale)
        chain[1].quaternion.setFromAxisAngle(axis, -0.39 * scale)
        chain[2].quaternion.setFromAxisAngle(axis, -0.23 * scale)
      })
    }
    rig.traverse((o) => {
      if (!(o instanceof T.SkinnedMesh)) return
      o.frustumCulled = false
      o.layers.disable(7)
      const m: T.MeshStandardMaterial = o.material
      m.envMap = probe
      m.envMapIntensity = 0.37
      m.customProgramCacheKey = () => 'wet-07'
      m.onBeforeCompile = (s) => {
        // Warm bounce from the reading lamp, broken by the wrist and
        // the raised impact guards. Rain only catches the exposed weave.
        s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.1);
          float grain=clamp(.5+dot(normal,vec3(.38,-.27,.19)),.1,1.);
          reflectedLight.indirectDiffuse+=diffuseColor.rgb*(vec3(.31,.38,.54)+vec3(2.,.92,.38)*edge*grain);
        `)
      }
    })
    rig.scale.setScalar(0.000953)
    anchor.add(rig)
    available = true
  })
  function update(t: number, occupied: boolean) {
    if (t < 0 || t < previous || previous < 0) visible = occupied && available && t >= 0
    previous = t
    anchor.visible = visible && t > 2.36 && t < windowCut
    if (!anchor.visible) return 0
    const extend = ease(t, 2.39, paneTouch)
    const open = ease(t, 2.37, paneTouch + 0.06)
    const leave = ease(t, 4.78, 5.57)
    const drop = ease(t, 4.86, 5.69)
    const lift = ease(t, 2.43, 3.27)
    const settle = ease(t, paneTouch, paneTouch + 0.19)
    const gap = 1 - extend
    anchor.position.set(
      paneX + 0.395 * gap + leave * 0.344,
      1.817 - 0.542 * (1 - lift) + 0.028 * extend - 0.003 * settle - 0.491 * drop,
      1.535 + 0.161 * (1 - lift) - 0.018 * extend + 0.128 * drop,
    )
    anchor.rotation.set(0.26 * (1 - open) + 0.153 * leave, Math.PI / 2, -0.034 + 0.206 * gap - 0.17 * leave, 'YXZ')
    for (let i = 0; i < shape.length; i++) {
      // Hyperextend slightly as the palm comes in. Release the short
      // fingers first and relax the whole hand only once it is clear.
      const spread = paneTouch - 0.29 + land[i] * 0.4
      const openHand = ease(t, 2.58 + land[i] * 0.6, spread)
      const flat = ease(t, spread, paneTouch + land[i])
      const liftTip = ease(t, peel[i], peel[i] + 0.19)
      shape[i](1 - 1.27 * openHand + 0.27 * flat - 0.29 * liftTip + 0.81 * ease(t, 4.99, 5.53))
    }
    return ease(t, paneTouch - 0.02, paneTouch + 0.16) * (1 - ease(t, 5, windowCut))
  }
  return { ready, update, get active() { return visible } }
}
