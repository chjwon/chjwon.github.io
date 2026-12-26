import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

type PropName =
  | 'desk'
  | 'crt'
  | 'vhsA'
  | 'vhsB'
  | 'lamp'
  | 'deck'
  | 'ledger'
  | 'chair'
  | 'door'
  | 'frame'
  | 'cup'
export type Props = { clone: (name: PropName) => T.Object3D; dispose: () => void }

function makeScreen(surface: T.Mesh) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 512
  const c = canvas.getContext('2d')!
  const phosphor = new T.CanvasTexture(canvas)
  phosphor.colorSpace = T.SRGBColorSpace
  phosphor.flipY = false
  const glass = new T.MeshStandardMaterial({
    color: 0x070d0c,
    roughness: 0.2,
    metalness: 0.06,
    emissive: 0xffffff,
    emissiveMap: phosphor,
    emissiveIntensity: 0.99,
  })
  surface.material = glass
  const glassLight = c.createRadialGradient(360, 237, 60, 360, 237, 413)
  glassLight.addColorStop(0, '#17251e')
  glassLight.addColorStop(0.8, '#0d1512')
  glassLight.addColorStop(1, '#020403')
  let lastTop: string | undefined, lastBottom: string | undefined
  const draw = (top: string, bottom: string) => {
    if (lastTop === top && lastBottom === bottom) return
    lastTop = top
    lastBottom = bottom
    c.fillStyle = glassLight
    c.fillRect(0, 0, 768, 512)
    c.save()
    c.font = '500 103px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.shadowColor = '#43ff68'
    for (const [blur, color] of [
      [38, '#368244'],
      [6, '#7ce791'],
    ] as const) {
      c.shadowBlur = blur
      c.fillStyle = color
      c.fillText(top, 384, 176, 620)
      c.fillText(bottom, 384, 334, 620)
    }
    c.restore()
    c.fillStyle = 'rgba(0, 0, 0, .21)'
    for (let y = 0; y < 512; y += 4) c.fillRect(0, y, 768, 1)
    phosphor.needsUpdate = true
  }
  return {
    draw,
    dispose() {
      phosphor.dispose()
      glass.dispose()
    },
  }
}

type Monitor = ReturnType<typeof makeScreen>
const screens = new WeakMap<T.Object3D, Monitor>()

/** Update a monitor's curved CRT. Its curved surface is part of the exported mesh. */
export function setDisplay(crt: T.Object3D, top: string, bottom: string) {
  screens.get(crt)?.draw(top, bottom)
}

/** Assets are in metres, with each local origin at bottom center, facing +Z. */
export async function loadProps(): Promise<Props> {
  const { scene } = await new GLTFLoader().loadAsync('/games/one-more/props.glb')
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.MeshStandardMaterial>()
  const finishes = new Set<T.Texture>()
  const monitors = new Set<Monitor>()
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    geometries.add(o.geometry)
    o.receiveShadow = true
    const material: T.MeshStandardMaterial = o.material
    if (materials.has(material)) return
    materials.add(material)
    if (material.map) {
      finishes.add(material.map)
      material.map.anisotropy = 4
      // The shared enamel texture also breaks up the fluorescent reflections.
      material.bumpMap = material.map
      material.bumpScale = material.name === 'paper' ? 0.00003 : 0.0002
    }
  })
  return {
    clone(name) {
      const source = scene.getObjectByName(name)
      if (!source) throw new Error('Missing prop ' + name)
      const object = source.clone()
      if (name === 'crt') {
        object.traverse((o) => {
          if (!(o instanceof T.Mesh) || o.material.name !== 'crtGlass') return
          const screen = makeScreen(o)
          screen.draw('', '')
          screens.set(object, {
            draw: screen.draw,
            dispose() {
              screens.delete(object)
              monitors.delete(screen)
              screen.dispose()
            },
          })
          monitors.add(screen)
        })
      }
      return object
    },
    dispose() {
      geometries.forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
      finishes.forEach((t) => {
        t.dispose()
        t.image?.close?.()
      })
      monitors.forEach((s) => s.dispose())
      monitors.clear()
    },
  }
}

// Contact shadows are anchored to the worktop. The desk lamp is deliberately
// unshadowed, so the recorder and notebook still need to sit on the enamel.
function deskContact(ledger: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 384
  const c = canvas.getContext('2d')!
  c.setTransform(canvas.width / 2.25, 0, 0, canvas.height / 0.82, 512, 192)
  function print(x: number, z: number, w: number, d: number, yaw: number, r: number) {
    c.save()
    c.translate(x, z)
    c.rotate(-yaw)
    c.beginPath()
    c.roundRect(-w / 2, -d / 2, w, d, r)
    c.fillStyle = 'rgba(0,0,0,.63)'
    c.shadowColor = 'black'
    for (const blur of [4, 20, 36]) {
      c.shadowBlur = blur
      c.fill()
    }
    c.restore()
  }
  print(-0.747, 0.004, 0.544, 0.423, 0.338, 0.02)
  print(-0.432, -0.225, 0.166, 0.166, 0, 0.083)
  if (ledger) print(0.607, 0.195, 0.263, 0.348, -0.39, 0.008)
  const map = new T.CanvasTexture(canvas)
  const material = new T.MeshBasicMaterial({ map, transparent: true, opacity: 0.9, depthWrite: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(2.25, 0.82), material)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.8506
  return {
    mesh,
    dispose() {
      map.dispose()
      material.dispose()
      mesh.geometry.dispose()
    },
  }
}

/** Full console, with independent cassettes and live readout for the observation window. */
export function makeStation(props: Props, ledger = true) {
  const root = new T.Group()
  const place = (name: PropName, x: number, y: number, z: number, yaw = 0) => {
    const item = props.clone(name)
    item.position.set(x, y, z)
    item.rotation.y = yaw
    root.add(item)
    return item
  }
  place('desk', 0, 0, 0)
  const contact = deskContact(ledger)
  root.add(contact.mesh)
  place('deck', -0.747, 0.85, 0.004, 0.338)
  const crt = place('crt', -0.75, 0.944, 0.01, 0.83)
  place('lamp', -0.432, 0.85, -0.225)
  if (ledger) place('ledger', 0.607, 0.856, 0.195, -0.39)
  const tapes = {
    A: place('vhsA', -0.175, 0.859, 0.045, 0.012),
    B: place('vhsB', 0.047, 0.859, 0.045, 0.028),
  }
  const travel = { A: -1, B: -1 }
  // Mount just beneath the shade to illuminate the two eject trays.
  const lamp = new T.PointLight(0xffab47, 0.58, 0.92, 1.8)
  lamp.position.set(-0.271, 1.052, -0.114)
  root.add(lamp)
  return {
    root,
    tapes,
    lamp,
    display: (top: string, bottom: string) => setDisplay(crt, top, bottom),
    eject(slot: 'A' | 'B', out: boolean, dt: number) {
      const end = out ? 1 : 0
      if (travel[slot] === end) return
      // A spring briefly lifts the front edge before the tape settles on its tray.
      const t = travel[slot] < 0 ? end : T.MathUtils.clamp(travel[slot] + ((out ? 1 : -1) * dt) / 0.42, 0, 1)
      travel[slot] = t
      const lift = Math.sin(Math.PI * t) ** 2
      const tape = tapes[slot]
      tape.visible = t > 0
      tape.position.y = 0.827 + 0.032 * (1 - (1 - t) ** 3) + 0.022 * lift
      tape.position.z = 0.035 + 0.01 * t
      tape.rotation.x = -0.18 * lift
    },
    dispose() {
      screens.get(crt)?.dispose()
      contact.dispose()
    },
  }
}
