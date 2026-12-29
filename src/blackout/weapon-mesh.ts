import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const black = 0x101318,
  pi = Math.PI

export function texture(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

// All machined edges have the same subdivision. The unit shape gives us
// the corner signs and unit normals. Expand along those normals for the
// requested bevel, without tessellating hundreds of identical corners.
const flat = new THREE.BoxGeometry()
const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.2)
const cylinders = new Map<number, THREE.CylinderGeometry>()

type Part = {
  geometry: THREE.BufferGeometry
  tint: number
  x: number
  y: number
  z: number
  rx: number
  ry: number
  rz: number
  w: number
  h: number
  d: number
  radius: number
}

// Emit directly into the final attributes. Each gun owns its data, so
// recolouring or releasing a preview never changes the paused campaign.
function merge(parts: Part[]) {
  let count = 0
  for (const { geometry } of parts) count += geometry.index?.count ?? geometry.attributes.position.count
  const xyz = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const color = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const uv = new THREE.BufferAttribute(new Float32Array(count * 2), 2)
  const rotation = new THREE.Matrix4(), angles = new THREE.Euler()
  const p = new THREE.Vector3(), n = new THREE.Vector3(), paint = new THREE.Color()
  let v = 0
  for (const { geometry, tint, x, y, z, rx, ry, rz, w, h, d, radius } of parts) {
    const { position: src, normal: directions } = geometry.attributes
    const faces = geometry.index
    const size = faces?.count ?? src.count
    const wear = geometry === rounded && tint !== black
    rotation.makeRotationFromEuler(angles.set(rx, ry, rz, 'ZYX')).setPosition(x, y, z)
    paint.setHex(tint)
    for (let i = 0; i < size; i++, v++) {
      const k = faces ? faces.getX(i) : i
      p.fromBufferAttribute(src, k)
      n.fromBufferAttribute(directions, k)
      if (geometry === rounded) {
        p.set(Math.sign(p.x) * w, Math.sign(p.y) * h, Math.sign(p.z) * d).addScaledVector(n, radius)
      } else {
        p.x *= w
        p.y *= h
        p.z *= d
      }
      p.applyMatrix4(rotation)
      n.transformDirection(rotation)
      xyz.setXYZ(v, p.x, p.y, p.z)
      normal.setXYZ(v, n.x, n.y, n.z)
      const a = Math.abs(n.x), b = Math.abs(n.y), c = Math.abs(n.z)
      uv.setXY(v, (a > b && a > c ? p.z : p.x) / 90, (b > c && b >= a ? p.z : p.y) / 90)
      const shine = wear && Math.max(a, b, c) < 0.94 ? 0.05 * (0.3 + 0.7 * Math.random()) : 0
      color.setXYZ(v, paint.r + shine, paint.g + shine, paint.b + shine)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', xyz)
  g.setAttribute('normal', normal)
  g.setAttribute('color', color)
  g.setAttribute('uv', uv)
  return g
}

// Batch each moving part once. Viewmodel units are millimetres.
export function batch() {
  const parts: Part[] = []
  function piece(
    geometry: THREE.BufferGeometry,
    tint: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    w = 1,
    h = 1,
    d = 1,
    radius = 0,
  ) {
    parts.push({ geometry, tint, x, y, z, rx, ry, rz, w, h, d, radius })
  }
  function box(
    tint: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    bevel = 0,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    if (!bevel) return piece(flat, tint, x, y, z, rx, ry, rz, width, height, depth)
    const r = Math.min(width / 2, height / 2, depth / 2, bevel)
    piece(rounded, tint, x, y, z, rx, ry, rz, width / 2 - r, height / 2 - r, depth / 2 - r, r)
  }
  function cylinder(
    tint: number,
    x: number,
    y: number,
    z: number,
    radius: number,
    length: number,
    axis: 'x' | 'y' | 'z' = 'z',
    sides = 24,
    end = radius,
  ) {
    const rx = axis === 'z' ? pi / 2 : 0, rz = axis === 'x' ? pi / 2 : 0
    // Tapered walls have a different normal at each slope.
    if (radius !== end)
      return piece(new THREE.CylinderGeometry(radius, end, length, sides), tint, x, y, z, rx, 0, rz)
    let tube = cylinders.get(sides)
    if (!tube) {
      tube = new THREE.CylinderGeometry(1, 1, 1, sides)
      cylinders.set(sides, tube)
    }
    piece(tube, tint, x, y, z, rx, 0, rz, radius, length, radius)
  }
  function bulb(
    tint: number,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    piece(new THREE.SphereGeometry(1, 12, 8).scale(width, height, depth), tint, x, y, z, rx, ry, rz)
  }
  // Extrude a silhouette drawn on the side of the gun (Z/Y) across its centerline.
  function profile(tint: number, shape: THREE.Shape, width: number, bevel: number) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelSegments: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
      curveSegments: 6,
    })
    piece(g, tint, width / 2, 0, 0, 0, -pi / 2)
  }
  function build(parent: THREE.Group, material: THREE.Material) {
    const mesh = new THREE.Mesh(merge(parts), material)
    parent.add(mesh)
    parts.length = 0
    return mesh
  }
  return { piece, box, cylinder, bulb, profile, build }
}
