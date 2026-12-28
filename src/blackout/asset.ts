import * as T from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Cache downloads, not live objects. A workbench preview must be free to
// change finishes or dispose geometry while the paused mission still owns it.
const buffers = new Map<string, Promise<ArrayBuffer>>()
const retired = new WeakSet<T.Object3D>()
export function model(owner: T.Object3D, file: string, apply: (scene: T.Group) => void) {
  const path = '/games/seoul-blackout/models/' + file + '.glb'
  let source = buffers.get(path)
  if (!source) {
    source = fetch(path).then((res) => {
      if (!res.ok) throw Error('HTTP ' + res.status)
      return res.arrayBuffer()
    })
    buffers.set(path, source)
  }
  return source
    .then(async (buffer) => {
      if (retired.has(owner)) return
      const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(buffer, '')
      if (retired.has(owner)) return releaseModel(scene)
      try {
        apply(scene)
      } catch (error) {
        releaseModel(scene)
        throw error
      }
    })
    .catch((error) => {
      // Built-in geometry remains fully playable even on a failed download.
      if (buffers.get(path) === source) buffers.delete(path)
      console.warn('Could not load ' + file, error)
    })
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

export function releaseModel(root: T.Object3D) {
  const materials = new Set<T.Material>()
  const maps = new Set<T.Texture>()
  const geometries = new Set<T.BufferGeometry>()
  const skeletons = new Set<T.Skeleton>()
  root.traverse((object) => {
    retired.add(object)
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
    m.dispose()
  })
  maps.forEach((t) => {
    t.dispose()
    if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close()
  })
}

// A small linear radiance probe. The soft ceiling, strip lights and warm
// platform edge stay distinct even on weathered metal at high roughness.
export function weaponProbe() {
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
  const probe = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType)
  probe.mapping = T.EquirectangularReflectionMapping
  probe.needsUpdate = true
  return probe
}
