import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

/**
 * Shared geometry and texture, individual expressions. Every head is parented
 * to the neck rig, so the glTF file needs only the local facial shape keys.
 */
export async function loadPortrait() {
  const { scene } = await new GLTFLoader().loadAsync('/games/one-more/portrait.glb')
  const meshes = new Set<T.BufferGeometry>()
  const finishes = new Set<T.MeshStandardMaterial>()
  const maps = new Set<T.Texture>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.castShadow = true
    o.receiveShadow = false
    meshes.add(o.geometry)
    const material: T.MeshStandardMaterial = o.material
    if (finishes.has(material)) return
    finishes.add(material)
    if (material.map) {
      material.map.anisotropy = 4
      maps.add(material.map)
    }
    if (material.name === 'Complexion') {
      // A broad fill preserves the orbital shadows and stubble under the
      // green overhead light, especially when looking up from the recorder.
      material.color.setRGB(0.89, 0.94, 0.85)
      material.emissiveMap = material.map
      material.emissive.setRGB(0.066, 0.075, 0.068)
    } else if (material.name === 'WetHair') {
      material.bumpMap = material.map
      material.bumpScale = 0.00021
    }
  })
  let actor = 0
  return {
    create() {
      const root = scene.clone(true)
      const face = root.getObjectByName('Taegyeong') as T.Mesh
      const keys = face.morphTargetDictionary!
      const blend = face.morphTargetInfluences!
      const offset = actor++ * 2.134
      // Short closing motion and a slower re-opening. A double blink and
      // staggered intervals keep the operator and both recordings distinct.
      const beats = [1.87, 6.94, 7.36, 11.31, 17.37, 21.13, 26.18, 29.14]
      return {
        root,
        update(time: number, speech = 0, tension = 0, round = 0) {
          const t = time + offset
          const phase = t % 33.72
          let shut = 0
          for (const beat of beats) {
            const delta = phase - beat
            if (delta < 0 || delta > 0.238) continue
            shut = T.MathUtils.smoothstep(delta, 0, 0.072) * (1 - T.MathUtils.smoothstep(delta, 0.102, 0.238))
          }
          blend[keys.Lids] = shut
          blend[keys.Brow] = 0.06 * (1 + Math.sin(t * 1.2)) + 0.72 * tension + 0.14 * speech
          // Eyes refocus before the next phrase. The uneven pauses keep
          // the gaze on the viewer for most of the conversation.
          const hold = (start: number, end: number) =>
            T.MathUtils.smoothstep(phase, start, start + 0.081) *
            (1 - T.MathUtils.smoothstep(phase, end, end + 0.076))
          const focus =
            0.24 * hold(0.65, 1.19) -
            0.83 * hold(4.26, 5.08) +
            0.67 * hold(7.1, 8.11) -
            0.34 * hold(11.38, 12.09) +
            0.43 * hold(16.86, 17.48) -
            0.56 * hold(22.07, 22.69) +
            0.75 * hold(25.32, 26.27) -
            0.4 * hold(31.21, 31.74)
          blend[keys.Glance] = focus * (1 - shut)
          const breath = 0.033 * (1 + Math.sin(1.64 * t + 0.71))
          blend[keys.Jaw] = breath + 0.85 * speech
          blend[keys.Purse] = round
        },
        dispose() {
          root.removeFromParent()
        },
      }
    },
    dispose() {
      meshes.forEach((g) => g.dispose())
      finishes.forEach((material) => material.dispose())
      maps.forEach((map) => {
        map.dispose()
        map.image?.close?.()
      })
    },
  }
}
