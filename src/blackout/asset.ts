import type { Chapter } from './mission'
import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Cache downloads, not live objects. A workbench preview must be free to
// change finishes or dispose geometry while the paused mission still owns it.
const buffers = new Map<string, Promise<ArrayBuffer>>()
const retired = new WeakSet<T.Object3D>()
// A playable placeholder must get another chance to download in the
// next chapter. Never promote a partially loaded rig to persistent gear.
const incomplete = new WeakSet<T.Object3D>()
export function hasMissingParts(root: T.Object3D) {
  return incomplete.has(root)
}

// Keep each assembly on its existing proxy until the materials for the
// replacement and all its moving pieces can be shown in one frame.
export type StageParts = (parts: T.Object3D[], ready: () => void) => void

// A low-bandwidth load can finish with two hands on a moving magazine.
// Decode immediately, but don't exchange geometry under a planted hand.
// Each scene owns its own gate, independent of the workbench and the next level.
type Gate = { ready: Promise<void>; open: () => void }
const gates = new WeakMap<T.Object3D, Gate>()
export function holdAppearance(root: T.Object3D, hold: boolean) {
  const gate = gates.get(root)
  if (!hold && gate) {
    gates.delete(root)
    gate.open()
  } else if (hold && !gate) {
    let open!: () => void
    const ready = new Promise<void>((resolve) => {
      open = resolve
    })
    gates.set(root, { ready, open })
  }
}
function appearance(owner: T.Object3D) {
  for (let p: T.Object3D | null = owner; p; p = p.parent) {
    const gate = gates.get(p)
    if (gate) return gate.ready
  }
}
// Scene construction is synchronous. Keep each opening shot independent
// of previous worlds and give direct workbench requests precedence.
const common = ['ar08', 'hands', 'patrol']
const landmarks: Record<Chapter, string[]> = {
  1: ['metro'],
  2: ['dongho-clinic', 'responders'],
  3: ['interlock', 'responders'],
  4: ['rescue07'],
  5: ['warden', 'rescue07'],
}
const opening = new Set([...common, ...Object.values(landmarks).flat()])
const standby = new Set([
  'knife',
  'pistol',
  'pistol-gloves',
  'rifle-action',
  'emp',
  'turnout',
  'relay',
  'satchel',
  'wreckage',
  'jumpkit',
  'shift',
  'dispatch',
  'signals',
  'boarding',
  'triage',
  'rupture',
  'salvo',
  'bridge-span',
  'aidroom',
  'promise',
  'carrier',
  'coach-damage',
  'breach',
  'control',
  'morning',
  'receiver',
  'bridge-jack',
  'guide-lamp',
])
type Batch = { first: Promise<void>[]; background: (() => void)[] }
let building: Batch | undefined
const queued = new Map<string, (priority: RequestPriority) => void>()

export function stageModels<T extends object>(build: () => T) {
  const batch: Batch = { first: [], background: [] }
  const parent = building
  building = batch
  try {
    const scene = build()
    const openingReady = Promise.all(batch.first)
    if (batch.background.length) {
      const start = () => batch.background.forEach((resume) => resume())
      const timer = setTimeout(start, 1500)
      void openingReady.then(() => {
        clearTimeout(timer)
        start()
      })
    }
    // Keep live getters (including the wiper motor) attached to the scene.
    // Spreading here snapshots them before the first GLB has arrived.
    return Object.assign(scene, { openingReady })
  } catch (error) {
    // Never leave an unresolved entry in the shared download cache.
    batch.background.forEach((resume) => resume())
    throw error
  } finally {
    building = parent
  }
}

async function download(path: string, file: string) {
  const batch = building
  let priority: RequestPriority = !batch || opening.has(file) ? 'high' : standby.has(file) ? 'low' : 'auto'
  if (batch && priority === 'low') {
    priority = await new Promise<RequestPriority>((resolve) => {
      queued.set(path, resolve)
      batch.background.push(() => resolve('low'))
    })
    queued.delete(path)
  }
  const res = await fetch(path, { priority })
  if (!res.ok) throw Error('HTTP ' + res.status)
  return res.arrayBuffer()
}

function request(file: string) {
  const path = '/games/seoul-blackout/models/' + file + '.glb'
  let source = buffers.get(path)
  if (!source) {
    source = download(path, file)
    buffers.set(path, source)
  }
  // A preview may need a pistol that the campaign queued for later.
  if (!building) queued.get(path)?.('high')
  return { path, source }
}

// Start transfers before synchronous geometry work. Selection only stages
// bytes, never GLTF instances or GPU objects belonging to a different scene.
export function preloadChapter(chapter: Chapter) {
  for (const file of [...landmarks[chapter], ...common]) {
    const { path, source } = request(file)
    void source.catch(() => {
      if (buffers.get(path) === source) buffers.delete(path)
    })
  }
}

export function model(owner: T.Object3D, file: string, apply: (scene: T.Group) => void) {
  const { path, source } = request(file)
  const loaded = source
    .then(async (buffer) => {
      if (retired.has(owner)) return
      const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
      const held = appearance(owner)
      if (held) await held
      if (retired.has(owner)) return releaseModel(scene)
      try {
        // Dynamic shadow pass. Layer zero remains the visible colour pass.
        scene.traverse((o) => {
          if (o instanceof T.Mesh && !o.material.transparent) o.layers.enable(7)
        })
        apply(scene)
      } catch (error) {
        releaseModel(scene)
        throw error
      }
    })
    .catch((error) => {
      // Built-in geometry remains fully playable even on a failed download.
      if (buffers.get(path) === source) buffers.delete(path)
      for (let part: T.Object3D | null = owner; part; part = part.parent) incomplete.add(part)
      console.warn('Could not load ' + file, error)
    })
  if (building && !standby.has(file)) building.first.push(loaded)
  return loaded
}

// Share the weapon's light probe with close-up hardware. Keep the
// reflected ceiling subdued in the station's emergency lighting.
export function stationFinish(root: T.Object3D, probe: T.Texture | null) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
    const layer = o.material
    if (layer.map) layer.map.anisotropy = 4
    layer.envMap = probe
    layer.envMapIntensity = 0.38
  })
}

// A transition can defer just the material disposals. The renderer holds
// shared shader programs until their last material is released.
export function releaseModel(root: T.Object3D, carry?: Set<T.Material>) {
  const materials = new Set<T.Material>()
  const maps = new Set<T.Texture>()
  const geometries = new Set<T.BufferGeometry>()
  const skeletons = new Set<T.Skeleton>()
  root.traverse((object) => {
    retired.add(object)
    holdAppearance(object, false)
    if (object instanceof T.Scene && object.environment) maps.add(object.environment)
    if (
      object instanceof T.Mesh ||
      object instanceof T.Sprite ||
      object instanceof T.Line ||
      object instanceof T.Points
    ) {
      geometries.add(object.geometry)
      if (object instanceof T.InstancedMesh) object.dispose()
      if (object instanceof T.SkinnedMesh) skeletons.add(object.skeleton)
      for (const m of Array.isArray(object.material) ? object.material : [object.material]) materials.add(m)
    }
  })
  geometries.forEach((g) => g.dispose())
  skeletons.forEach((s) => s.dispose())
  materials.forEach((m) => {
    for (const v of Object.values(m)) if (v instanceof T.Texture) maps.add(v)
    if (carry) carry.add(m)
    else m.dispose()
  })
  maps.forEach((t) => {
    t.dispose()
    if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close()
  })
}

// A small linear radiance probe. The soft ceiling, strip lights and warm
// platform edge stay distinct even on weathered metal at high roughness.
function probePixels() {
  const w = 256,
    h = 128
  const data = new Uint16Array(w * h * 4)
  const half = T.DataUtils.toHalfFloat
  for (let i = 0; i < w * h; i++) {
    const azimuth = (((i % w) + 0.5) / w - 0.5) * 2 * Math.PI
    const elevation = ((Math.floor(i / w) + 0.5) / h) * Math.PI - Math.PI / 2
    const x = Math.cos(azimuth) * Math.cos(elevation),
      y = Math.sin(elevation),
      z = Math.sin(azimuth) * Math.cos(elevation)
    const sky = Math.max(y, 0) * 0.26 + 0.065
    const strip = Math.abs(Math.abs(x) - y * 0.8) < 0.062 && y > 0.1 && Math.abs(z) < 0.91 ? 4.8 : 0
    const key = Math.pow(Math.max(0, x * 0.72 + y * 0.27 - z * 0.63), 14) * 1.85
    const side = Math.max(0, 1 - Math.abs(y - 0.04) * 11) * Math.max(0, -x - z * 0.28) ** 4
    data[4 * i] = half(sky * 0.78 + strip * 0.88 + key * 0.56 + side * 2.5)
    data[4 * i + 1] = half(sky * 0.92 + strip * 0.96 + key * 0.8 + side * 0.72)
    data[4 * i + 2] = half(sky * 1.16 + strip + key + side * 0.32)
    data[4 * i + 3] = half(1)
  }
  return { data, w, h }
}

// Textures have separate GPU lifetimes. The half-float sky pixels are immutable.
let skyPixels: ReturnType<typeof probePixels> | undefined
export function weaponProbe() {
  const { data, w, h } = skyPixels ??= probePixels()
  const probe = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  probe.mapping = T.EquirectangularReflectionMapping
  probe.needsUpdate = true
  return probe
}
