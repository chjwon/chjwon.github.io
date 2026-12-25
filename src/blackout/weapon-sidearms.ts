import * as T from 'three'
import type { GunParts } from './mission'
import { accessories, coating, createReflex, reflexHeight } from './weapon-parts'
import type { WeaponState } from './weapon'
import { batch, texture } from './weapon-mesh'

const pi = Math.PI
const dark = 0x101318,
  graphite = 0x262d30,
  brushed = 0x4b5357,
  steel = 0xabab9f
const bronze = 0x9b7851,
  warm = 0xff8429
const leather = 0x403a32,
  nubuck = 0x5b5244,
  rubber = 0x1b1b1a,
  kevlar = 0x373934
const smooth = T.MathUtils.smoothstep
type Parts = ReturnType<typeof batch>

// A sleeve rotates about the wrist independently of the hand. This keeps the
// elbow out of frame even as the magazine or blade travels across the body.
function forearm(root: T.Group, hand: T.Group, fabric: T.Material, left: boolean) {
  const { piece, box, cylinder, build } = batch()
  const profile = [
    [28, -23],
    [36, -18],
    [37, -5],
    [39, 3],
    [39, 12],
    [43, 19],
    [40, 25],
    [46, 29],
    [50, 34],
    [54, 43],
    [49, 52],
    [51, 59],
    [57, 67],
    [59, 80],
    [52, 86],
    [53, 90],
    [61, 104],
    [61, 119],
    [55, 128],
    [59, 134],
    [64, 140],
    [66, 164],
    [62, 182],
    [73, 222],
    [83, 370],
    [85, 550],
  ]
  const cloth = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    28,
  )
  const pos = cloth.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i),
      x = pos.getX(i),
      z = pos.getZ(i)
    const theta = Math.atan2(x, z)
    const fold = 1 + 0.044 * Math.sin(7 * theta + 0.065 * t) + 0.019 * Math.cos(5 * theta - 0.048 * t)
    pos.setXYZ(i, x * fold, t + 5 * Math.cos(2 * theta + t * 0.07), z * fold)
  }
  cloth.computeVertexNormals()
  piece(cloth, kevlar, 0, 0, 0)
  cylinder(rubber, 0, 1, 0, 39, 31, 'y')
  for (const y of [-12, 11]) cylinder(0x4a4c42, 0, y, 0, 39.5, 2, 'y')
  for (let i = 0; i < 42; i++) {
    const a = (i * 2 * pi) / 42
    box(0x625e52, 39.2 * Math.sin(a), -8, 39.2 * Math.cos(a), 2.7, 1.15, 1.3, 0, 0, a)
  }
  box(0x111718, 0, 1, 37, 38, 26, 9, 4)
  box(0x404137, 0, 1, 42, 31, 19, 3, 1)
  box(0x0b1111, 0, 1, 44, 24, 13, 2, 1)
  for (let k = 0; k < 3; k++) box(warm, k * 6 - 5, 1, 45.2, 3.4, 8, 1, 0, 0, 0, -0.3)
  const sleeve = build(root, fabric)
  const up = new T.Vector3(0, 1, 0),
    axis = new T.Vector3(),
    inverse = new T.Quaternion()
  const offset = new T.Vector3(left ? -44 : 25, left ? -28 : -25, left ? 32 : 50)
  return () => {
    root.updateMatrix()
    sleeve.position.copy(offset).applyQuaternion(hand.quaternion).add(hand.position)
    axis.copy(sleeve.position).applyMatrix4(root.matrix)
    axis.set((left ? -215 : 260) - axis.x, -310 - axis.y, 65 - axis.z)
    axis.normalize().applyQuaternion(inverse.copy(root.quaternion).invert())
    sleeve.quaternion.setFromUnitVectors(up, axis)
    sleeve.rotateY(left ? 0.8 : -0.8)
  }
}

function rightHand(p: Parts, pistol: boolean) {
  const { box, bulb } = p
  bulb(leather, 21, 0, 9, 23, 46, 39, -0.16)
  bulb(rubber, 9, -4, 28, 32, 42, 23, -0.2, -0.15)
  bulb(leather, 13, -15, 37, 33, 37, 26, -0.22)
  bulb(0x252522, 25, -10, 43, 24, 39, 25, -0.22, 0.1)
  // Padded finger joints taper toward the little finger.
  for (let i = 0; i < 4; i++) {
    const y = 30 - 20 * i,
      z = (pistol ? -10 : 0) + 2 * i
    const knuckle = i === 0 && pistol
    bulb(nubuck, 29, y, z - 7, 14, 12, 24, -0.1)
    if (knuckle) {
      bulb(leather, 25, y + 4, z - 23, 10, 10, 24, 0.15, 0.2)
      bulb(rubber, 10, y + 6, z - 41, 18, 10, 10, 0, -0.1)
      bulb(nubuck, 0, y + 6, z - 41, 11, 10, 11)
      continue
    }
    bulb(nubuck, 19, y - 1, z - 23, 18, 11, 14)
    bulb(rubber, 11, y, z - 28, 14, 10, 10)
    bulb(leather, -3, y - 1, z - 28, 19, 11, 12)
    bulb(nubuck, -18, y - 3, z - 20, 12, 11, 15, 0.1, 0.5)
    bulb(leather, -21, y - 5, z - 6, 10, 11, 17, 0.12, 0.1)
    bulb(0x35312e, -21, y - 5, z + 4, 9, 10, 12, 0.12, 0.1)
    box(rubber, -30, y - 5, z + 1, 3, 14, 16, 1, -0.1)
    for (let j = 0; j < 3; j++) box(0x4b463b, -31.8, y - 9 + j * 4, z + 1, 1.2, 2, 13, 0.45, -0.12)
    bulb(0x252423, -17, y + 1, z - 12, 11, 14, 16)
    box(rubber, 39, y, z - 10, 8, 15, 17, 3, 0.07, -0.19)
    box(0x464338, 42, y, z - 9, 4, 10, 13, 1, 0.07, -0.19)
  }
  // Wrapped thumb sits below the slide or across the curled index finger.
  bulb(nubuck, -10, 12, 27, 19, 25, 22, 0.28, 0.55)
  bulb(leather, -19, 24, 14, 14, 15, 26, -0.39, 0.39)
  bulb(0x32312d, -22, 26, -8, 12, 13, 20, pistol ? 0 : -0.08, 0.12)
  bulb(nubuck, -24, 26, -22, 11, 11, 15, 0.12, 0.1)
  for (let i = 0; i < 4; i++) bulb(rubber, -25, 26, 4 * i - 6, 11, 10, 2, -0.18, 0.14)
  // Reinforced trapezoid at the base of the thumb, with a double stitch.
  box(0x252420, -19, 10, 39, 23, 26, 7, 3, -0.21, -0.39, -0.23)
  box(0x51483a, -20, 11, 42, 20, 22, 6, 2, -0.21, -0.39, -0.23)
  box(0x34322e, -21, 11, 45, 14, 16, 3, 1, -0.21, -0.39, -0.23)
  for (let k = 0; k < 4; k++) box(0x877964, -26 + k, 4 + k * 4, 45 - k * 0.35, 1, 2.3, 2, 0, -0.2, -0.4, -0.23)
}

function leftHand(p: Parts, clasp: boolean) {
  const { box, bulb } = p
  bulb(leather, -31, 0, 0, 24, 43, 40, 0.2, -0.4)
  bulb(nubuck, -43, -1, 18, 20, 35, 33, 0.12, -0.45)
  bulb(rubber, -45, 0, 6, 16, 40, 30, 0.08, -0.32)
  box(0x403d37, -55, 1, 7, 11, 61, 35, 5, 0.07, -0.32, -0.11)
  for (let i = 0; i < 4; i++) {
    const y = 28 - i * 20,
      z = i * 3
    bulb(nubuck, -39, y, z - 17, 14, 12, 17, 0.22, -0.31)
    bulb(0x242524, -50, y, z - 11, 8, 9, 11, 0.2, -0.22)
    box(kevlar, -54, y, z - 8, 4, 12, 13, 2, 0.2, -0.22)
    bulb(leather, -29, y, z - 30, 13, 11, 17, 0.04, -0.56)
    bulb(rubber, -26, y, z - 36, 12, 11, 10)
    if (clasp) {
      bulb(nubuck, -8, y, z - 43, 22, 11, 13)
      bulb(leather, 15, y, z - 41, 18, 10, 13, 0, -0.37)
      bulb(0x363128, 28, y, z - 26, 12, 10, 17, 0.12, -0.44)
    } else {
      const bend = i * 0.26
      bulb(nubuck, -21 + 4 * i, y + 2, z - 51, 11, 11, 19, 0.13, -0.18 - bend)
      bulb(0x433a30, -16 + 9 * i, y + 6, z - 71 + 4 * i, 10, 10, 16, 0.18, -0.35 - bend)
      bulb(rubber, -21 + 9 * i, y + 5, z - 71 + 4 * i, 7, 9, 9)
    }
  }
  bulb(leather, -40, 31, -2, 16, 30, 19, 0.23, -0.18, -0.15)
  bulb(nubuck, -34, 49, -23, 15, 14, 32, -0.18, -0.17)
  for (let i = 0; i < 3; i++) bulb(0x292825, -34, 51, -31 + i * 4, 15, 13, 2, -0.23, -0.21)
  bulb(0x554d3e, -28, 51, -49, 13, 12, 18, 0.12, -0.3)
  box(0x302d29, -41, 47, -40, 6, 12, 21, 2, 0.05, -0.19, 0.31)
  // Textured leather panels wrap around the metacarpals and heel.
  bulb(0x25231f, -16, 0, -1, 17, 40, 32, 0.11, -0.19)
  for (let i = 0; i < 4; i++) {
    const y = 26 - i * 17
    box(i % 2 ? 0x4d4439 : 0x443b32, -5, y, -10, 10, 16, 32, 4, -0.04, -0.05, -0.12)
    box(0x2e2c27, -0.3, y, -11, 3, 9, 25, 1, -0.07, -0.05, -0.12)
  }
  bulb(leather, -22, 1, 16, 21, 41, 25, 0.22, -0.34)
  bulb(nubuck, -28, 23, 13, 22, 25, 27, 0, -0.4)
  box(rubber, -29, 26, 33, 23, 29, 10, 5, 0.44, -0.17, -0.35)
  box(leather, -29, 26, 37, 19, 22, 7, 3, 0.44, -0.17, -0.35)
  for (let i = 0; i < 5; i++) {
    box(0x94826a, -35 + i * 1.3, 21 + i * 3.6, 38 + i * 1.4, 1.3, 2, 2, 0, 0.44, -0.17, -0.35)
  }
  for (let j = 0; j < 6; j++) box(0xacab96, -52 + 0.9 * j, -26 + j * 9, 27, 2, 5, 1.5, 0, -0.25, -0.11)
}

function grip(root: T.Group, fabric: T.Material, pistol: boolean) {
  const left = new T.Group(),
    right = new T.Group(),
    p = batch()
  rightHand(p, pistol)
  p.build(right, fabric)
  leftHand(p, pistol)
  p.build(left, fabric)
  root.add(left, right)
  const updateLeft = forearm(root, left, fabric, true)
  const updateRight = forearm(root, right, fabric, false)
  return {
    left,
    right,
    update() {
      updateLeft()
      updateRight()
    },
  }
}

function pistolFrame(p: Parts) {
  const { box, cylinder } = p
  box(0x393432, 0, -46, -92, 34, 22, 177, 5)
  box(dark, 0, -40, -99, 34, 9, 173, 2)
  box(graphite, 0, -45, -26, 35, 17, 63, 5)
  box(0x292726, 0, -93, -23, 34, 101, 52, 9, -0.21)
  box(dark, 0, -101, -20, 35, 83, 50, 7, -0.21)
  box(brushed, 0, -140, -12, 38, 12, 56, 3, -0.21)
  box(dark, 0, -59, -142, 32, 9, 79, 2)
  for (let i = 0; i < 7; i++) box(brushed, 0, -64, -108 - i * 11, 34, 4, 6, 0.7)
  // Compact rail light and scalloped trigger guard.
  box(graphite, 0, -71, -149, 37, 20, 59, 4)
  cylinder(brushed, 0, -79, -158, 16, 65)
  cylinder(dark, 0, -79, -122, 14, 9)
  cylinder(0x454138, 0, -79, -118, 11, 3)
  for (const z of [-181, -189, -196]) cylinder(graphite, 0, -79, z, 19, 6)
  const guard = new T.Shape()
  guard.moveTo(-101, -54)
  guard.lineTo(-88, -54)
  guard.quadraticCurveTo(-96, -81, -79, -81)
  guard.quadraticCurveTo(-47, -83, -40, -76)
  guard.lineTo(-40, -89)
  guard.lineTo(-86, -87)
  guard.quadraticCurveTo(-99, -87, -101, -54)
  p.profile(0x373534, guard, 14, 1)
  const trigger = new T.Shape()
  trigger.moveTo(-69, -55)
  trigger.quadraticCurveTo(-55, -68, -73, -76)
  trigger.bezierCurveTo(-65, -79, -47, -70, -57, -55)
  p.profile(bronze, trigger, 8, 0.7)
  for (const s of [-1, 1]) {
    box(graphite, s * 17, -53, -94, 3, 6, 151, 1)
    box(0x595449, s * 18, -46, -49, 3, 10, 46, 1)
    box(dark, s * 20, -45, -39, 3, 8, 20, 1)
    for (let i = 0; i < 5; i++) box(steel, s * 21.6, -45, -34 - i * 2.5, 1, 5, 0.7)
    for (const z of [-76, -121, -165]) {
      cylinder(dark, s * 17, -45, z, 4.5, 3, 'x', 16)
      cylinder(brushed, s * 19, -45, z, 3, 1, 'x', 12)
      cylinder(dark, s * 19.7, -45, z, 1.5, 1, 'x', 6)
    }

    box(dark, s * 18.5, -71, -149, 1.5, 11, 47, 0.7)
    box(0x33383c, s * 19.3, -71, -150, 1.5, 9, 43, 0.7)
    for (const z of [-167, -131]) {
      cylinder(brushed, s * 20, -71, z, 3, 1, 'x', 12)
      cylinder(dark, s * 21, -71, z, 1.8, 1, 'x', 6)
    }
    for (let i = 0; i < 4; i++) box(i === 0 ? warm : dark, s * 20.2, -71, -141 - i * 5, 1, 6, 2, 0, -0.4)
    box(dark, s * 17, -100, -21, 4, 76, 40, 2, -0.21)
    box(0x373536, s * 19, -100, -21, 2, 67, 31, 1, -0.21)
    for (let i = 0; i < 11; i++) {
      const y = 26 - i * 5
      box(dark, s * 20, -100 + y, -21 - y * 0.21, 1, 2.6, 27, 0.3, -0.41)
    }
    for (const i of [-1, 1]) cylinder(0x696556, s * 20, -100 + i * 29, -21 - i * 6, 2, 1, 'x', 8)
    cylinder(0x1e1f20, s * 21, -77, -41, 5.5, 3, 'x')
    cylinder(0x99805e, s * 23, -77, -41, 3.5, 1, 'x', 6)
  }
  cylinder(0x384652, 0, -79, -199, 16, 1)
  cylinder(0x7a807f, 0, -79, -200, 9, 1)
  // Barrel and locking hood stay in place when the slide recoils.
  cylinder(bronze, 0, -23, -140, 10, 130)
  cylinder(graphite, 0, -23, -206, 12, 12)
  box(bronze, 0, -16, -85, 25, 17, 45, 3)
  box(0xbfa371, 0, -7.6, -85, 18, 1.6, 40, 1)
  for (let i = 0; i < 4; i++) box(0x6e5942, 0, -6.6, -76 - i * 5, 15, 1, 1.6)
  cylinder(dark, 0, -35, -160, 4, 81)
  cylinder(steel, 0, -35, -199, 5, 4)
}

function pistolSlide(p: Parts) {
  const { box, cylinder } = p
  // Separate side rails leave real openings above the chamber and barrel.
  box(graphite, 0, -23, -32, 36, 29, 65, 4)
  box(0x414749, 0, -11, -33, 29, 9, 63, 3)
  box(brushed, 0, -11, -153, 28, 8, 96, 3)
  box(dark, 0, -36, -118, 34, 6, 161, 2)
  for (const s of [-1, 1]) {
    box(graphite, s * 15, -22, -103, 6, 30, 196, 2)
    box(brushed, s * 15, -12, -102, 5, 8, 198, 1, 0, 0, s * 0.5)
    box(0x6f7573, s * 18, -17, -104, 1, 1, 193)
    box(dark, s * 18, -34, -104, 1.4, 2, 193)
    for (let i = 0; i < 14; i++) {
      const z = i < 8 ? -10 - i * 6 : -159 - 6 * (i - 8)
      box(dark, s * 18, -25, z, 2, 20, 3, 0, -0.25)
      box(0x565a58, s * 19, -24, z - 1.6, 0.4, 18, 0.8, 0, -0.25)
    }
    box(bronze, s * 18.2, -22, -109, 1.5, 8, 83, 1)
    box(dark, s * 19, -22, -109, 1, 6.6, 81)
    for (let i = 0; i < 3; i++) box(warm, s * 19.8, -22, -84 - 5 * i, 1, 5, 2, 0, -0.47)
    for (let i = 0; i < 5; i++) {
      const z = -140 - i * 9
      box(dark, s * 8, -7, z, 9, 1, 5, 0.4, 0, -s * 0.32)
      box(0x90704b, s * 8, -6.4, z, 6, 0.3, 2, 0, 0, -s * 0.32)
    }
    // Rear notch and front post.
    box(dark, s * 9, -3, -17, 11, 10, 13, 1.2)
    box(brushed, s * 9, -0.6, -17, 10, 3, 13, 1)
    cylinder(0x141515, s * 7.5, -1.6, -10, 2.5, 1)
    box(0x0d1114, s * 10, -11, 0, 5, 11, 1)
    cylinder(0x68695c, s * 7, -15, 0.2, 2, 1, 'z', 14)
    cylinder(dark, s * 7, -15, 0.8, 1, 1, 'z', 6)
  }
  box(dark, 0, -6, -17, 29, 3, 13, 0.8)
  box(graphite, 0, -3, -195, 5, 10, 10, 1)
  box(dark, 0, -22, 1, 22, 26, 3, 1)
  box(0x393d3f, 0, -22, 3, 18, 23, 2, 1)
  for (let i = 0; i < 7; i++) box(0x1a2022, 0, -31 + i * 3, 4.1, 16, 1.5, 0.7)
  cylinder(dark, 0, -21, 4.4, 5, 1, 'z', 18)
  cylinder(bronze, 0, -21, 5, 3.8, 1, 'z', 18)
  cylinder(0x101316, 0, -21, 5.8, 2.7, 0.8, 'z', 18)
  cylinder(warm, 0, -21, 6.4, 1.5, 1, 'z', 12)
  box(dark, 0, -6, -44, 18, 2, 32, 0.8)
  for (const x of [-5, 5]) {
    cylinder(0x5f6766, x, -4.9, -48, 2.7, 1, 'y', 16)
    cylinder(dark, x, -4.3, -48, 1.5, 1, 'y', 6)
  }
  box(0xc18031, 0, -6, -120, 2, 1, 18)
}

function stencil(parent: T.Group, knife: boolean) {
  const map = texture(512, (c) => {
    c.textAlign = 'center'
    c.fillStyle = '#efead9'
    if (!knife) {
      c.font = 'bold 454px monospace'
      c.fillText('SP–12', 256, 420, 472)
      return
    }
    c.font = 'bold 200px monospace'
    c.fillText('K–03', 256, 209, 465)
    c.fillStyle = '#d6ccb4'
    c.font = 'bold 125px monospace'
    c.fillText('HANEUL', 256, 397, 465)
    c.fillRect(26, 447, 460, 16)
  })
  const logo = new T.Mesh(
    new T.PlaneGeometry(knife ? 22 : 32, knife ? 12 : 6),
    new T.MeshPhongMaterial({ map, transparent: true, depthWrite: false }),
  )
  if (knife) logo.position.set(1, 88, 3.55)
  else {
    logo.rotation.y = -pi / 2
    logo.position.set(-19.8, -22, -125)
  }
  parent.add(logo)
}

export function pistolModel(root: T.Group, metal: T.Material, preview?: GunParts) {
  const slide = new T.Group()
  root.add(slide)
  const p = batch()
  pistolFrame(p)
  const frame = p.build(root, metal)
  pistolSlide(p)
  const upper = p.build(slide, metal)
  stencil(slide, false)
  for (const s of [-1, 1]) p.cylinder(0x8fffea, s * 7.5, -1.6, -9.2, 1.6, 1, 'z', 14)
  p.cylinder(0xff5721, 0, 0, -189, 2.2, 1, 'z', 14)
  const phosphor = new T.MeshBasicMaterial({ vertexColors: true })
  p.build(slide, phosphor)
  p.box(brushed, 0, -103, -21, 28, 94, 38, 4, -0.21)
  p.box(dark, 0, -150, -10, 39, 15, 57, 3, -0.21)
  p.box(bronze, 0, -156, -9, 38, 3, 56, 1, -0.21)
  p.cylinder(0xd49336, 0, -56, -30, 5, 28)
  for (let i = 0; i < 7; i++) p.cylinder(dark, 14, -81 - i * 9, -27 + i * 2, 2, 2, 'x', 8)
  const mag = new T.Group()
  root.add(mag)
  p.build(mag, metal)

  const mount = accessories('pistol', root, mag, metal, preview)
  const paint = coating(frame, upper)
  const reflex = createReflex(slide, metal, 'pistol', preview)
  function equip(parts: GunParts, aim = 0) {
    paint(parts.finish)
    mount(parts)
    reflex(parts, aim)
  }
  return { slide, mag, equip }
}

export function createPistol(scene: T.Scene, metal: T.Material, fabric: T.Material) {
  const root = new T.Group()
  scene.add(root)
  const { slide, mag, equip } = pistolModel(root, metal)
  const p = batch()
  p.cylinder(0xdbac61, 0, 0, 0, 5, 19)
  p.cylinder(0xffc770, 0, 0, 9, 5.5, 3)
  p.cylinder(0x533725, 0, 0, 11, 2.4, 1.2)
  const casing = p.build(root, metal)
  const hands = grip(root, fabric, true)
  hands.right.position.set(0, -93, -23)
  hands.right.rotation.x = -0.21
  let eject = 1
  function update(s: WeaponState, walk: number, raise: number, settle: number, fired: boolean) {
    equip(s.parts, s.aim)
    const dot = s.parts.optic === 'reflex'
    const a = smooth(s.aim, 0, 1),
      hip = 1 - a,
      narrow = Math.min(1, s.aspect / 1.35)
    const phase = (start: number, end: number) => smooth(s.reload, start, end)
    const lift = phase(0, 0.21) - phase(0.73, 1),
      seat = Math.sin(pi * phase(0.56, 0.68))
    const swap = phase(0.09, 0.35) - phase(0.4, 0.63)
    const reach = phase(0.01, 0.14) - phase(0.68, 0.88)
    const rack = phase(0.69, 0.75) - phase(0.75, 0.815)
    const wave = s.move * hip,
      roll = Math.sin(walk) * wave,
      run = s.sprint * hip
    const throwArc = Math.sin(pi * s.grenade)
    const pulse = s.kick * (1 + 0.28 * s.kick)
    root.position.set(
      (118 * hip - 22 * raise + 7 * roll - 11 * s.swayX * hip - 38 * lift) * narrow,
      (-68 - 34 * (1 - narrow) + 2.5 * Math.sin(s.time * 1.8) - 7 * s.swayY + 4 * s.crouch) * hip -
        5 * Math.cos(walk * 2) * wave +
        9 * pulse -
        (dot ? a * reflexHeight.pistol + 6 * hip : 0) -
        210 * raise +
        9 * settle +
        87 * lift -
        29 * run -
        144 * throwArc +
        7 * seat,
      -274 + (dot ? 83 : 48) * a + 30 * pulse + 12 * run - 38 * lift - 29 * raise,
    )
    root.rotation.set(
      hip * (0.106 - 0.05 * s.swayY) + 0.156 * pulse - 0.12 * run + 0.22 * lift - 0.56 * raise - 0.25 * throwArc,
      (0.24 * hip - 0.045 * s.swayX * hip) * narrow + 0.28 * run + 0.54 * lift + 0.21 * raise,
      0.038 * hip + 0.043 * pulse + 0.024 * roll - 0.38 * run - 0.92 * lift - 0.46 * raise,
      'YXZ',
    )
    slide.position.z = Math.max(33 * s.kick, 33 * rack, s.empty && (!s.reload || s.reload < 0.75) ? 29 : 0)
    mag.position.set(-6 * swap, -215 * swap, 41 * swap)
    hands.left.position.set(
      -15 + 15 * reach - 6 * swap - 102 * throwArc,
      -103 - 44 * reach - 215 * swap - 125 * throwArc,
      -23 + 24 * reach + 41 * swap,
    )
    hands.left.rotation.set(-0.14 + 0.28 * reach, 0.15 + 0.33 * reach, -0.1 + 0.21 * swap)
    hands.update()
    if (raise > 0.9) eject = 1
    if (fired) eject = 0
    eject += s.dt * 4.7
    casing.visible = eject < 1
    if (casing.visible) {
      casing.position.set(12 + 236 * eject, -14 + 223 * eject - 217 * eject * eject, -81 + 30 * eject)
      casing.rotation.set(11 * eject, 15 * eject, 4 * eject)
    }
  }
  return { root, update }
}

function handle(p: Parts) {
  const { box, cylinder } = p
  // Exposed tang, layered grip scales, guard, pommel and lanyard eyelet.
  box(steel, 0, -7, 0, 35, 143, 5, 2)
  box(0x1a1b19, 0, -4, 0, 35, 139, 25, 7)
  for (const side of [-1, 1]) {
    box(0x4d4438, 0, -3, side * 12, 30, 120, 9, 4)
    for (let i = 0; i < 16; i++) {
      box(0x171916, 0, 48 - i * 6.6, side * 16.5, 25, 2.5, 2, 1, 0, 0, 0.23)
    }
    for (const y of [-46, 38]) {
      cylinder(dark, 0, y, side * 17, 6, 4, 'z', 12)
      cylinder(bronze, 0, y, side * 19, 4, 1, 'z', 16)
      cylinder(graphite, 0, y, side * 20, 2, 1, 'z', 6)
    }
  }
  box(graphite, 0, -71, 0, 42, 16, 29, 5)
  box(bronze, 0, -65, 0, 38, 3, 28, 1)
  cylinder(steel, 10, -73, 0, 6, 31)
  cylinder(dark, 10, -73, 0, 4.6, 32)
  box(0x161818, 0, 52, 0, 41, 12, 34, 5)
  box(0x9a673d, 0, 55, 0, 40, 3, 33, 1)
  box(brushed, 0, 64, 0, 70, 13, 28, 4)
  box(graphite, 0, 67, 0, 66, 10, 23, 3)
  box(0x23292a, -31, 68, 0, 14, 22, 25, 4, 0, 0, 0.45)
  box(0x3f4541, 31, 67, 0, 14, 15, 24, 4, 0, 0, -0.34)
  for (let i = 0; i < 3; i++) box(warm, 15 + 5 * i, 64, 14.4, 2.3, 7, 1, 0, 0, 0, -0.37)
  box(bronze, 0, 73, 0, 43, 6, 10, 2)
}

// Independent longitudinal facets give the sharp edge, hollow grind, spine
// and fuller very different moving reflections along the length of the blade.
function blade(root: T.Group, metal: T.MeshPhongMaterial) {
  const b = batch()
  const sections = [
    [72, -19, 22, 1],
    [92, -19, 22, 1],
    [96, -16, 22, 1],
    [103, -22, 22, 1],
    [141, -22, 22, 1],
    [170, -21, 22, 1],
    [181, -20, 22, 1],
    [201, -17, 18, 0.95],
    [219, -12, 15, 0.78],
    [236, -4, 11, 0.56],
    [251, 6, 6.15, 0.01],
  ]
  const bands = [
    [0, 0.1],
    [0.045, 0.56],
    [0.245, 3.45],
    [0.48, 3.52],
    [0.53, 2.2],
    [0.66, 2.2],
    [0.715, 3.52],
    [0.91, 3.52],
    [1, 0.1],
  ]
  const palette = [0xe9ede9, 0x919998, 0x585f64, 0x8a9592, 0x2a3539, 0x111b21, 0x576367, 0xa0a79f]
  function vertex(i: number, j: number, side: number) {
    const [y, x1, x2, thickness] = sections[i]
    const [ratio, z] = bands[j]
    return [T.MathUtils.lerp(x1, x2, ratio), y, side * (y < 96 ? 3.45 : z) * thickness]
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < bands.length - 1; j++) {
      const coords: number[] = []
      for (let i = 1; i < sections.length; i++) {
        const a = vertex(i - 1, j, side),
          b = vertex(i - 1, j + 1, side),
          c = vertex(i, j + 1, side),
          d = vertex(i, j, side)
        coords.push(...a, ...b, ...c, ...c, ...d, ...a)
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array((coords.length * 2) / 3), 2))
      g.computeVertexNormals()
      b.piece(g, palette[j], 0, 0, 0)
    }
  }
  for (let i = 0; i < 8; i++) {
    b.box(0x343d41, 21, 80 + 5.6 * i, 0, 5, 3.2, 5, 1)
    b.box(0x9aa39e, 23, 80 + 5.6 * i, 0, 1.4, 2.6, 3)
  }
  for (let i = 0; i < 3; i++) b.box(warm, -7, 104 + 6 * i, 3.67, 9, 3.5, 0.6, 0, 0, 0, -0.29)
  stencil(root, true)
  const polish = metal.clone()
  polish.shininess = 112
  polish.specular.setHex(0x7c8888)
  const tint = { value: new T.Color() },
    edge = { value: new T.Color() }
  const strength = { value: 1 }
  polish.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { tint, edge, strength })
    shader.fragmentShader =
      'uniform vec3 tint,edge; uniform float strength;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec3 r=reflect(-normalize(vViewPosition),normal);
        float band=dot(r,vec3(.3,.73,-.3));
        float scratches=.3+.7*sampledDiffuseColor.x;
        float strip=.43*pow(max(0.,1.-abs(band-.04)),12.)+.28*smoothstep(.45,.95,r.y);
        float sun=.65*pow(max(0.,1.-abs(r.x+.56)),24.);
        vec3 sky=vec3(.40,.79,1.)*mix(tint,edge,.64)*(.18+strip);
        vec3 lamp=vec3(1.,.64,.29)*tint*sun;
        outgoingLight+=strength*(sky+lamp)*scratches*(.22+.78*vColor.b);
        #include <opaque_fragment>
      `,
      )
  }
  b.build(root, polish)
  return (s: WeaponState, glint: number) => {
    tint.value.copy(s.tint)
    edge.value.copy(s.rim)
    strength.value = (s.light ?? 1) * (1.08 + 2.6 * glint)
  }
}

export function createKnife(scene: T.Scene, metal: T.MeshPhongMaterial, fabric: T.Material) {
  const root = new T.Group()
  scene.add(root)
  const hands = grip(root, fabric, false)
  const p = batch()
  handle(p)
  p.build(hands.right, metal)
  const polish = blade(hands.right, metal)
  function update(s: WeaponState, walk: number, raise: number, settle: number) {
    const progress = s.slash
    const load = smooth(progress, 0, 0.18),
      sweep = smooth(progress, 0.18, 0.54)
    const rest = smooth(progress, 0.54, 1)
    const wind = load - sweep,
      follow = sweep - rest
    const thrust = s.strike === 2
    const sign = s.strike === 1 ? -1 : 1
    const arc = thrust ? 0 : sign * (follow - wind)
    const impact = smooth(progress, 0.13, 0.36) - smooth(progress, 0.37, 0.73)
    const jab = thrust ? impact : 0
    const ready = wind + follow
    const narrow = Math.min(1, s.aspect / 1.45)
    const throwArc = Math.sin(pi * s.grenade),
      run = s.sprint
    const drift = Math.sin(walk) * s.move,
      bob = Math.cos(walk * 2) * s.move
    const breath = Math.sin(s.time * 2)
    hands.right.position.set(
      (181 + 8 * drift - 10 * s.swayX - 84 * ready - 128 * arc + 43 * wind * (thrust ? 1 : 0) - 28 * jab - 32 * run) *
        narrow,
      -119 -
        32 * (1 - narrow) -
        7 * bob +
        3 * breath +
        4 * s.crouch -
        8 * s.swayY -
        52 * run -
        220 * throwArc -
        299 * raise +
        8 * settle +
        47 * (wind - follow) -
        18 * ready +
        42 * jab,
      -317 + 11 * run + 11 * drift + 34 * wind - 110 * impact - 82 * jab,
    )
    hands.right.rotation.set(
      -0.63 - 0.12 * run + 0.04 * breath - 0.47 * raise - 0.32 * jab - 0.18 * impact + 0.12 * arc,
      0.17 - 0.05 * s.swayX + 0.55 * arc - 0.22 * wind,
      0.48 * narrow +
        0.04 * drift -
        0.04 * s.swayX +
        0.68 * arc +
        0.6 * run * narrow +
        0.17 * impact * narrow -
        0.79 * raise,
      'ZXY',
    )
    hands.left.position.set(
      (-164 + 8 * drift - 57 * impact) * narrow,
      -149 - 38 * (1 - narrow) - 3 * breath - 6 * bob - 31 * run - 28 * impact - 202 * raise + 65 * throwArc,
      -321 - 4 * drift - 61 * throwArc,
    )
    hands.left.rotation.set(
      0.61 + 0.04 * breath + 0.2 * wind - 0.98 * throwArc,
      -0.63 + 0.04 * drift + 0.19 * impact,
      -0.98 - 0.04 * breath + 0.3 * impact,
      'YXZ',
    )
    hands.update()
    polish(s, impact)
  }
  return { root, update }
}
