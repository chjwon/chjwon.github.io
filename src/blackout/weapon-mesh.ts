import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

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

// Batch each moving part once. Viewmodel units are millimetres.
export function batch() {
  const parts: THREE.BufferGeometry[] = []
  function piece(
    geometry: THREE.BufferGeometry,
    tint: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    // Mask polished wear on the actual machined bevel, before placement.
    const wear = geometry instanceof RoundedBoxGeometry && tint !== black
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const pos = g.getAttribute('position'),
      n = g.getAttribute('normal'),
      uv = g.getAttribute('uv')
    const color = new THREE.Color(tint)
    const rgb = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const a = Math.abs(n.getX(i)),
        b = Math.abs(n.getY(i)),
        d = Math.abs(n.getZ(i))
      uv.setXY(i, (a > b && a > d ? pos.getZ(i) : pos.getX(i)) / 90, (b > d && b >= a ? pos.getZ(i) : pos.getY(i)) / 90)
      color.toArray(rgb, i * 3)
      if (wear && Math.max(a, b, d) < 0.94) {
        const shine = 0.05 * (0.3 + 0.7 * Math.random())
        for (let channel = 0; channel < 3; channel++) rgb[i * 3 + channel] += shine
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3))
    parts.push(g)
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
    piece(
      bevel ? new RoundedBoxGeometry(width, height, depth, 1, bevel) : new THREE.BoxGeometry(width, height, depth),
      tint,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    )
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
    piece(
      new THREE.CylinderGeometry(radius, end, length, sides),
      tint,
      x,
      y,
      z,
      axis === 'z' ? pi / 2 : 0,
      0,
      axis === 'x' ? pi / 2 : 0,
    )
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
    const mesh = new THREE.Mesh(mergeGeometries(parts), material)
    parent.add(mesh)
    parts.length = 0
    return mesh
  }
  return { piece, box, cylinder, bulb, profile, build }
}
