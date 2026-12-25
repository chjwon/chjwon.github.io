import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export type XYZ = [number, number, number]
const cube = new T.BoxGeometry()
const bevel = new RoundedBoxGeometry(1, 1, 1, 1, 0.088)
const upright = new T.Vector3(0, 1, 0)
const dim = new T.Vector3()
const origin = new T.Vector3()
const tmp = new T.Vector3()
const rotation = new T.Quaternion()
const euler = new T.Euler()
const frame = new T.Matrix4()
const normal = new T.Matrix3()
const tint = new T.Color()
const unit = new T.Vector3(1, 1, 1)

// Compose the bridge's many braces, bolts, armour plates and fittings into
// indexed batches, each with one material and with paint baked into vertices.
export class Batch {
  private pos: number[] = []
  private normals: number[] = []
  private tex: number[] = []
  private colors: number[] = []
  private index: number[] = []
  private emit(g: T.BufferGeometry, color: number) {
    const offset = this.pos.length / 3
    tint.setHex(color)
    normal.getNormalMatrix(frame)
    const a = g.attributes
    for (let k = 0; k < a.position.count; k++) {
      tmp.fromBufferAttribute(a.position, k).applyMatrix4(frame)
      this.pos.push(tmp.x, tmp.y, tmp.z)
      tmp.fromBufferAttribute(a.normal, k).applyMatrix3(normal).normalize()
      this.normals.push(tmp.x, tmp.y, tmp.z)
      this.colors.push(tint.r, tint.g, tint.b)
      this.tex.push(a.uv.getX(k), a.uv.getY(k))
      if (!g.index) this.index.push(offset + k)
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.index.push(offset + g.index.getX(k))
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, paint: number, roll = 0, rounded = false) {
    rotation.setFromEuler(euler.set(0, 0, roll))
    frame.compose(origin.set(x, y, z), rotation, dim.set(w, h, d))
    this.emit(rounded ? bevel : cube, paint)
  }
  beam(a: XYZ, b: XYZ, w: number, d: number, paint: number) {
    origin.fromArray(a)
    tmp.fromArray(b).sub(origin)
    const length = tmp.length()
    origin.addScaledVector(tmp, 0.5)
    rotation.setFromUnitVectors(upright, tmp.normalize())
    frame.compose(origin, rotation, dim.set(w, length + 0.013, d))
    this.emit(cube, paint)
  }
  part(g: T.BufferGeometry, paint: number, x: number, y: number, z: number, rot: XYZ = [0, 0, 0]) {
    rotation.setFromEuler(euler.set(...rot))
    frame.compose(origin.set(x, y, z), rotation, unit)
    this.emit(g, paint)
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setIndex(this.index)
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.normals, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.tex, 2))
    return g
  }
  mesh<M extends T.Material>(material: M) {
    return new T.Mesh(this.geometry(), material)
  }
}

export const lamps = (brightness = 1.8) =>
  new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color().setScalar(brightness) })
export const finish = () =>
  new T.MeshPhongMaterial({ vertexColors: true, shininess: 39, specular: 0x465468, emissive: 0x070a0f })

export function canvas(w: number, h: number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el.getContext('2d')!
}
export function artwork(ctx: CanvasRenderingContext2D) {
  const map = new T.CanvasTexture(ctx.canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
export function sequence(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
