import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model, releaseModel, type StageParts } from './asset'

export interface Stranded {
  box: number[]
  hot: boolean
  lit: boolean
  color: number
  taxi: boolean
}

// The same registration appears on both bumpers. The rescue bus retains
// its own plate. This atlas and all the transfers use one small draw.
function registration(cars: Stranded[], frames: T.Matrix4[]) {
  const paper = document.createElement('canvas')
  paper.width = paper.height = 1024
  const c = paper.getContext('2d')!
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const v = new T.Vector3()
  let cell = 0
  for (const [i, car] of cars.entries()) {
    const label = (text: string, bg: string) => {
      const x = (cell % 2) * 512,
        y = Math.floor(cell / 2) * 112
      cell++
      c.fillStyle = bg
      c.fillRect(x, y, 512, 112)
      if (!car.taxi) {
        c.fillStyle = '#2762a4'
        c.fillRect(x, y, 41, 112)
        c.fillStyle = '#fff'
        c.font = 'bold 19px sans-serif'
        c.fillText('KOR', x + 20, y + 71, 34)
      }
      c.fillStyle = '#141821'
      c.font = 'bold 84px Arial, "Apple SD Gothic Neo", sans-serif'
      c.fillText(text, x + (car.taxi ? 256 : 278), y + 60, car.taxi ? 460 : 413)
      return (side: number, width: number, height: number, px: number, py: number, pz: number) => {
        const index = vertices.length / 3
        for (const [dx, dy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          vertices.push(
            ...v
              .set(px + side * dx * width * 0.5, py + dy * height * 0.5, pz)
              .applyMatrix4(frames[i])
              .toArray(),
          )
          uv.push((x + 256 + dx * 251) / 1024, 1 - (y + 56 - dy * 53) / 1024)
        }
        indices.push(index, index + 1, index + 2, index, index + 2, index + 3)
      }
    }
    const plate = label(
      car.taxi
        ? '서울 32바 4971'
        : 19 + i * 7 + ' ' + ['다', '마', '누', '로'][i % 4] + ' ' + String((6418 + i * 1763) % 10000).padStart(4, '0'),
      car.taxi ? '#ffc440' : '#cee2e7',
    )
    plate(1, 0.513, 0.113, 0, 0.534, 2.307)
    if (!car.hot) plate(-1, 0.51, 0.11, 0, 0.553, -2.332)
    if (car.taxi) {
      const cab = label(' T A X I ', '#ffe486')
      for (const side of [-1, 1]) cab(side, 0.455, 0.101, 0, 1.614, 0.029 + 0.117 * side)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  const map = new T.CanvasTexture(paper)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return new T.Mesh(g, new T.MeshBasicMaterial({ map, color: 0x94999d }))
}

// Flatten the Blender material slots into one vertex tag. All distant
// bodies, lights and hubs are drawn together with the same material.
function trim(asset: T.Group, name: string) {
  const slots = ['Steel', 'BodyColour', 'RunningLights', 'SafetyGlass']
  const pieces: T.BufferGeometry[] = []
  asset.getObjectByName(name)?.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const slot = slots.indexOf(o.material.name)
    if (slot < 0) throw Error('Unknown ' + name + ' finish')
    const g = o.geometry as T.BufferGeometry
    g.setAttribute('finish', new T.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(slot), 1))
    pieces.push(g)
  })
  if (!pieces.length) throw Error('Missing ' + name)
  return mergeGeometries(pieces)
}

export function wrecks(
  street: T.Group,
  cars: Stranded[],
  proxy: T.Mesh,
  shader: T.ShaderMaterial,
  stage?: StageParts,
) {
  const detail = new T.Group()
  street.add(detail)
  // Keep the projected footprint and a wide margin for the shadow and
  // mirrored camera passes. Repack the batches only on a visible
  // set change. No per-frame geometry allocations or per-car draw calls.
  const volumes = cars.map(({ box: [x, z] }) => new T.Sphere(new T.Vector3(x, 0, z), 5.9))
  const frustum = new T.Frustum(),
    view = new T.Matrix4()
  const refresh: Array<(visible: number, near: number) => void> = []
  let last = -1,
    near = 0
  const ready = model(detail, 'gangnam-wrecks', (asset) => {
    const frames = cars.map(({ box: [x, z, w, h, d] }) =>
      new T.Matrix4()
        .makeRotationY(x < 0 ? Math.PI : 0)
        .scale(new T.Vector3(w / 2.04, h / 1.55, d / 4.64))
        .setPosition(x, 0, z),
    )
    const batches: T.InstancedMesh[] = []
    function batch(name: string, test: (c: Stranded) => boolean, wheels = false) {
      const g = trim(asset, name)
      const ids = cars.map((c, i) => (test(c) ? i : -1)).filter((i) => i >= 0)
      const mesh = new T.InstancedMesh(g, shader, ids.length * (wheels ? 4 : 1))
      mesh.name = name
      mesh.layers.enable(7)
      const states: number[] = []
      mesh.frustumCulled = false
      for (const i of ids) {
        const { hot, lit, color } = cars[i]
        const dye = new T.Color(color)
        function place(matrix: T.Matrix4) {
          mesh.setMatrixAt(states.length / 4, matrix)
          states.push(dye.r, dye.g, dye.b, hot ? -1 : lit ? 1 : 0)
        }
        if (wheels) {
          for (const s of [-1, 1])
            for (const t of [-1, 1]) {
              // The impact has thrown the front axle out of alignment.
              const turn = t < 0 ? (hot ? 0.26 * s : 0.055 * Math.sin(i * 7)) : 0
              const wheel = new T.Matrix4().makeRotationY((s < 0 ? Math.PI : 0) + turn)
              wheel.multiply(new T.Matrix4().makeRotationX(i * 0.3 + t))
              wheel.setPosition(s * 0.859, 0.349, t * 1.41)
              place(new T.Matrix4().multiplyMatrices(frames[i], wheel))
            }
        } else place(frames[i])
      }
      g.setAttribute('vehicle', new T.InstancedBufferAttribute(new Float32Array(states), 4))
      const transforms = mesh.instanceMatrix.array.slice()
      const dye = g.getAttribute('vehicle')
      refresh.push((visible, close) => {
        // Keep the taxi roof sign across the transition. The simplified
        // car already carries its own wheels and illuminated lamp strips.
        const mask = name === 'SedanTaxi' ? visible : visible & (name === 'SedanTraffic' ? ~close : close)
        const count = wheels ? 4 : 1
        let to = 0
        for (let j = 0; j < ids.length; j++)
          if (mask & (1 << ids[j])) {
            const from = j * count
            for (let i = 0; i < 16 * count; i++) mesh.instanceMatrix.array[16 * to + i] = transforms[16 * from + i]
            for (let i = 0; i < 4 * count; i++) dye.array[4 * to + i] = states[4 * from + i]
            to += count
          }
        mesh.count = to
        mesh.visible = to > 0
        mesh.instanceMatrix.needsUpdate = dye.needsUpdate = true
      })
      batches.push(mesh)
    }
    batch('SedanShell', (c) => !c.hot)
    batch('SedanBurn', (c) => c.hot)
    batch('SedanWheel', () => true, true)
    batch('SedanTaxi', (c) => c.taxi)
    batch('SedanTraffic', () => true)
    detail.add(...batches, registration(cars, frames))
    releaseModel(asset)
    const swap = () => {
      proxy.visible = false
    }
    if (stage) stage([detail], swap)
    else swap()
  })
  return {
    ready,
    update(camera: T.PerspectiveCamera) {
      if (!refresh.length) return
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      let mask = 0,
        close = 0
      // Hold the hero model for another two metres on retreat. Scale the
      // transition with the focal length so aiming retains close detail.
      const zoom = Math.max(1, camera.projectionMatrix.elements[5] * 0.65)
      for (let i = 0; i < volumes.length; i++) {
        const v = volumes[i],
          bit = 1 << i
        if (!frustum.intersectsSphere(v)) continue
        mask |= bit
        const reach = (near & bit ? 14.7 : 12.7) * zoom
        // A side-on car presents a wider silhouette, especially its rims.
        const lateral = camera.position.x - v.center.x
        if (camera.position.distanceToSquared(v.center) - 0.32 * lateral * lateral < reach * reach) close |= bit
      }
      if (mask === last && close === near) return
      for (const write of refresh) write(mask, close)
      last = mask
      near = close
    },
    dispose() {
      detail.removeFromParent()
      releaseModel(detail)
    },
  }
}
