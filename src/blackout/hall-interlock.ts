import * as T from 'three'
import { model, stationFinish } from './asset'

// The opposite side has a second set of hands. Only the near movement
// is visible. The floor mirror reverses height and keeps the same Z.
function stationClock(owner: T.Group) {
  const casework = owner.getObjectByName('StationClock')
  const hour = owner.getObjectByName('HourHand')
  const minute = owner.getObjectByName('MinuteHand')
  const second = owner.getObjectByName('SecondHand')
  if (!(casework instanceof T.Mesh) || !hour || !minute || !second) return
  const movement = new T.Group()
  movement.position.copy(casework.position)
  owner.add(movement)
  for (const hand of [hour, minute, second]) {
    movement.add(hand)
    hand.position.set(0, 0, 0)
    hand.layers.disable(7)
  }
  const finish = casework.material
  if (finish instanceof T.MeshStandardMaterial) {
    casework.material = finish.clone()
    casework.material.onBeforeCompile = (shader: T.WebGLProgramParametersWithUniforms) => {
      shader.vertexShader = 'varying vec3 localPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlocalPoint = position;',
      )
      shader.fragmentShader = 'varying vec3 localPoint;\n' + shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
          float radius = length(localPoint.xy);
          if (radius < 1.214 && abs(localPoint.z) < .128) {
            float edge = smoothstep(.84, 1.23, radius);
            float halo = exp(-9. * abs(radius - 1.06));
            totalEmissiveRadiance = diffuseColor.rgb * (.45 + .18 * halo - .26 * edge);
          }`,
      )
    }
  }
  return (elapsed: number, z: number) => {
    const seconds = 49 * 60 + 43 + elapsed
    const angle = (-2 * Math.PI) / 60
    movement.rotation.y = z < 0 ? Math.PI : 0
    hour.rotation.z = (angle * seconds) / 720
    minute.rotation.z = (angle * seconds) / 60
    second.rotation.z = angle * (Math.floor(seconds) - 1 + T.MathUtils.smoothstep(seconds % 1, 0, 1 / 6))
  }
}

// Keep the landmark in the first shot even on a failed or cached GLB.
function fallbackClock() {
  const group = new T.Group()
  const dark = new T.MeshBasicMaterial({ color: 0x162126 })
  const face = new T.Mesh(
    new T.CylinderGeometry(1.32, 1.32, 0.28, 64).rotateX(Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xe8d5ac }),
  )
  face.name = 'StationClock'
  face.position.y = 5.61
  group.add(face)
  const rim = new T.Mesh(new T.TorusGeometry(1.32, 0.135, 10, 64), dark)
  rim.position.copy(face.position)
  const axle = new T.Mesh(new T.BoxGeometry(3.74, 0.12, 0.135), dark)
  axle.position.copy(face.position)
  group.add(rim, axle)
  const bar = new T.BoxGeometry(0.085, 0.25, 0.33)
  const indices = new T.InstancedMesh(bar, dark, 12)
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6
    indices.setMatrixAt(i, new T.Matrix4().makeRotationZ(-a).setPosition(1.08 * Math.sin(a), 5.61 + 1.08 * Math.cos(a), 0))
  }
  group.add(indices)
  const hand = (name: string, length: number, width: number, z: number, surface = dark) => {
    const mesh = new T.Mesh(new T.BoxGeometry(width, length, 0.022).translate(0, length * 0.5 - 0.09, z), surface)
    mesh.name = name
    group.add(mesh)
  }
  hand('HourHand', 0.7, 0.129, 0.18)
  hand('MinuteHand', 1, 0.084, 0.209)
  hand('SecondHand', 1.24, 0.038, 0.237, new T.MeshBasicMaterial({ color: 0xc63314 }))
  return group
}

// Decals stay in the hall atlas so Korean and English readouts switch in
// the very same frame as the mission network, including in fallback mode.
export function interlock(
  scene: T.Scene,
  probe: T.Texture | null,
  proxy: T.Object3D[],
  registerTrim?: (trim: T.Object3D) => void,
) {
  const eyes: T.Object3D[] = []
  const indicators = new T.MeshBasicMaterial()
  const tail = new T.MeshBasicMaterial({ color: new T.Color(3, 0.08, 0.035) })
  const panel = new T.MeshBasicMaterial()
  const fallback = fallbackClock()
  scene.add(fallback)
  let movement = stationClock(fallback)
  let button: T.Object3D | undefined
  const ready = model(scene, 'interlock', (asset) => {
    stationFinish(asset, probe)
    const installed = stationClock(asset)
    if (installed) {
      fallback.visible = false
      movement = installed
    }
    const cabinet = asset.getObjectByName('ReleaseCabinet')!
    const eye = asset.getObjectByName('ScanEye')!
    const doors = asset.getObjectByName('BoardingTrim')!
    button = asset.getObjectByName('ReleaseStop')!
    cabinet.position.set(-3, 0, 1.5)
    button.position.x -= 3
    doors.position.set(0, 0, -30)
    for (const [unit, led] of [
      [cabinet, panel],
      [doors, tail],
      [asset.getObjectByName('Cordon')!, indicators],
      [eye, indicators],
      [asset.getObjectByName('ScanRail')!, indicators],
    ] as const) {
      unit.traverse((o) => {
        if (!(o instanceof T.Mesh) || o.material.name !== 'Status') return
        o.material = led
      })
    }
    const other = eye.clone()
    other.position.x *= -1
    eyes.push(eye, other)
    asset.add(other)
    registerTrim?.(doors)
    scene.add(asset)
    for (const p of proxy) p.visible = false
  })
  return {
    ready,
    advance(time: number, cameraZ: number) {
      movement?.(time, cameraZ)
    },
    update(t: number, beacon: T.Color, level: number, stage: number, defending: number) {
      if (!eyes.length) return
      const park = stage === 2 ? 1 : defending
      indicators.color.copy(beacon).multiplyScalar(level * 3.6)
      panel.color.setHex(stage === 0 ? 0xffbf47 : stage === 1 ? 0xff6027 : 0x38ebc1).multiplyScalar(level * 1.7)
      tail.color.setRGB(2.8 + 0.46 * Math.sin(t * 5), 0.048, 0.014)
      for (const eye of eyes) {
        eye.rotation.z = -Math.sign(eye.position.x) * (0.23 + 0.19 * Math.cos(2.68 * t)) * (1 - park)
        eye.rotation.x = 0.62 * Math.sin(t * 1.34) * (1 - park) - 1.52 * park
      }
      button!.position.z = 1.836 - 0.054 * park
    },
  }
}
