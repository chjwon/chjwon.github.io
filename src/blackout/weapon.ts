import { createDischarge } from './muzzle'
import { createReceiver } from './receiver'
import * as THREE from 'three'
import { hasMissingParts, holdAppearance, model, weaponProbe } from './asset'
import { createGrenade } from './weapon-grenade'
import { rifleAction } from './rifle-action'
import { createGloves } from './gloves'
import { batch, texture } from './weapon-mesh'
import { muzzleLength, type Chapter, type Gun, type GunParts } from './mission'
import {
  firingMotion,
  magazineMotion,
  gunShell,
  coating,
  createReflex,
  reflexHeight,
} from './weapon-parts'
import { createPistol, createKnife, pistolModel } from './weapon-sidearms'

export type WeaponState = {
  shot: boolean
  yaw: number
  parts: GunParts
  weapon: 'rifle' | 'pistol' | 'knife'
  slash: number
  strike: 0 | 1 | 2
  empty: boolean
  tint: THREE.Color
  rim: THREE.Color
  time: number
  dt: number
  aspect: number
  aim: number
  move: number
  sprint: number
  crouch: number
  kick: number
  reload: number
  flash: number
  swayX: number
  swayY: number
  grenade: number
  wrist?: number
  ko?: boolean
  ready?: number
  light?: number
  wallPressure?: number
  friendlyNear?: boolean
  jumpLoad?: number
}

const pi = Math.PI
const black = 0x101318,
  oxide = 0x24282b,
  gunmetal = 0x45484a,
  steel = 0x878982
const sand = 0x907c60,
  amber = 0xff9635,
  bone = 0xf3e8ce

function finish(fabric: boolean, illumination: THREE.IUniform<number>, rim: THREE.IUniform<THREE.Color>) {
  const map = texture(256, (c) => {
    const pixels = c.createImageData(256, 256)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const weave = fabric && ((i >> 2) + (i >> 10)) % 4 === 0
      const value = (weave ? 140 : 221) + Math.random() * 74 - 37
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
      pixels.data[i + 3] = 255
    }
    c.putImageData(pixels, 0, 0)
    if (!fabric) {
      // Abrasions and chipped phosphate in the brushed finish.
      for (let i = 0; i < 50; i++) {
        const x = Math.random() * 256,
          y = Math.random() * 256
        const stain = c.createRadialGradient(x, y, 0, x, y, 16)
        stain.addColorStop(0, '#241e1b2b')
        stain.addColorStop(1, '#342e2b00')
        c.fillStyle = stain
        c.fillRect(x - 16, y - 16, 32, 32)
      }
      for (let i = 0; i < 820; i++) {
        const x = Math.random() * 256,
          y = Math.random() * 256
        c.strokeStyle = i % 3 ? '#0004' : '#ffff'
        c.lineWidth = Math.random()
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + Math.random() * 15, y + Math.random() * 3)
        c.stroke()
      }
    }
  })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  const mat = new THREE.MeshPhongMaterial({
    vertexColors: true,
    map,
    specular: fabric ? 0x212021 : 0x5c6366,
    shininess: fabric ? 12 : 66,
    bumpMap: map,
    bumpScale: fabric ? 0.48 : 0.105,
    side: THREE.DoubleSide,
  })
  // Long light tubes reflected in the bevels, in view space. This avoids
  // capturing a dynamic cube map just for a small first-person model.
  if (!fabric)
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.platformLight = illumination
      shader.uniforms.rimColor = rim
      shader.fragmentShader =
        'uniform float platformLight; uniform vec3 rimColor;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
      vec3 eye = normalize(vViewPosition);
      vec3 reflected = reflect(-eye, normal);
      float rim = pow(1.0 - clamp(dot(eye,normal),0.,1.), 3.);
      float tube = smoothstep(.71,.94,reflected.y) + .6*smoothstep(.88,.99,abs(reflected.x));
      vec3 hue = mix(vec3(.42,.81,1.),vec3(1.,.58,.29),smoothstep(.25,.9,reflected.x));
      float wear = smoothstep(.84,1.,sampledDiffuseColor.r);
      outgoingLight += platformLight * (.018 * wear + (.065 * tube + .039 * rim) * hue * rimColor * (.62 + wear));
      #include <opaque_fragment>
      `,
        )
    }
  return mat
}

function receiver(parts: ReturnType<typeof batch>) {
  const { box, cylinder } = parts
  // Upper, dust cover, lower, mag well and telescoping stock.
  box(gunmetal, 0, -99, -38, 47, 65, 288, 9)
  box(sand, 0, -82, -48, 52, 39, 268, 8)
  box(oxide, 0, -136, -37, 45, 32, 261, 6)
  box(0x6d5c49, 0, -142, -123, 51, 66, 90, 6, 0.09)
  box(gunmetal, 0, -173, -127, 55, 14, 93, 3, 0.09)
  box(black, 0, -200, 17, 37, 128, 55, 9, -0.29)
  box(oxide, 0, -259, 35, 40, 16, 58, 5, -0.23)
  cylinder(oxide, 0, -99, 167, 22, 154)
  box(oxide, 0, -108, 162, 51, 71, 120, 10)
  box(black, 0, -102, 103, 53, 67, 14, 5)
  box(0x5d574d, 0, -81, 160, 58, 36, 116, 11)
  box(oxide, 0, -80, 95, 71, 18, 21, 4)
  // Hinged release, selector housing and an inset bolt track.
  box(0x11191c, -27, -84, -95, 4, 21, 124, 2)
  box(steel, -29, -73, -94, 1, 1, 121)
  box(0x514637, -26, -106, -65, 5, 7, 190, 1)
  box(oxide, -25, -121, -34, 6, 21, 72, 2)
  cylinder(black, -28, -134, 8, 11, 7, 'x', 18)
  cylinder(gunmetal, -33, -134, 8, 9, 4, 'x', 18)
  box(0x171c20, -36, -130, 20, 6, 11, 39, 2, -0.31)
  box(amber, -39, -132, 12, 1, 3, 15, 0, -0.31)
  for (let i = 0; i < 6; i++) box(0x676b64, -39, -128 + i * 0.65, 29 - 2 * i, 1, 8, 1, 0.35, -0.31)
  for (let i = 0; i < 8; i++) box(0x766856, -27, -66, 70 - i * 7, 1.2, 2, 3, 0.5)
  for (const side of [-1, 1]) {
    box(0x665847, side * 24, -99, -40, 4, 9, 244, 1)
    box(black, side * 26, -84, -109, 3, 17, 88, 1.5)
    if (side > 0) box(gunmetal, side * 27.5, -84, -108, 2, 14, 79, 1)
    box(steel, side * 29, -91, -108, 2, 1, 75)
    for (const z of [-153, -71, 44]) {
      cylinder(black, side * 25, -120, z, 6.5, 6, 'x', 16)
      cylinder(steel, side * 28.5, -120, z, 4.8, 1.5, 'x', 16)
      cylinder(oxide, side * 29.5, -120, z, 2.5, 1, 'x', 6)
    }
    for (let i = 0; i < 8; i++) box(0x42382f, side * 26.2, -81, 71 - i * 6, 1, 20, 3, 0, -0.32)
    box(0x2e2d28, side * 27, -84, 1, 3, 17, 33, 1)
    for (let i = 0; i < 3; i++) box(amber, side * 29, -84, -7 + 8 * i, 1, 11, 3, 0, -0.4)
  }

  // Faceted ventilated handguard and barrel shroud.
  cylinder(0x86755f, 0, -100, -310, 40, 263, 'z', 8)
  for (const z of [-184, -199, -425, -441]) cylinder(oxide, 0, -100, z, 41, 7, 'z', 8)
  for (let j = 0; j < 8; j++) {
    const angle = ((j + 0.5) * pi) / 4
    for (let i = 0; i < 6; i++) {
      const x = -Math.sin(angle),
        y = Math.cos(angle),
        z = -223 - i * 36
      box(0xbaa687, 37.15 * x, -100 + 37.15 * y, z, 13, 1, 29, 0, 0, 0, angle)
      box(black, 37.85 * x, -100 + 37.85 * y, z, 10, 1.1, 27, 0, 0, 0, angle)
    }
  }
  box(black, 0, -61, -175, 24, 8, 531)
  for (let i = 0; i < 48; i++) {
    const z = 84 - 11 * i
    box(0x53504a, 0, -55, z, 28, 6, 6, i < 11 ? 0.9 : 0)
    box(0xb1ada2, 0, -52, z + 2.6, 27, 0.35, 0.9)
  }
  cylinder(gunmetal, 0, -100, -477, 13, 87)
  cylinder(black, 0, -100, -464, 19, 17)
  // Extend the shoulder pad and the trigger group into a complete silhouette.
  box(gunmetal, 0, -95, 271, 52, 60, 121, 9)
  box(sand, 0, -81, 254, 59, 39, 162, 9)
  box(oxide, 0, -91, 335, 55, 48, 52, 8)
  box(black, 0, -129, 364, 51, 158, 33, 8, 0.08)
  box(0x353a37, 0, -132, 378, 52, 160, 13, 4, 0.08)
  box(black, 0, -149, 275, 44, 25, 193, 5, 0.445)
  box(0x66645a, 0, -135, 226, 35, 17, 84, 4, -0.08)
  box(oxide, 0, -133, 252, 19, 10, 76, 3, 0.11)
  for (const z of [185, 196, 207]) box(black, 0, -143, z, 48, 7, 5, 1)
  for (let i = 0; i < 4; i++) box(0x575c5f, 0, -147 - i * 9, 276 + i * 18, 45, 12, 8, 0.8, 0.44)
  for (let i = 0; i < 13; i++) box(black, 0, -63 - i * 11, 384 - i * 0.85, 50, 5, 5, 1, 0.08)
  // Side profiles extruded across the frame to form a radiused guard and trigger.
  const guard = new THREE.Shape()
  guard.moveTo(-78, -146)
  guard.lineTo(-69, -146)
  guard.quadraticCurveTo(-67, -185, -55, -185)
  guard.lineTo(4, -189)
  guard.lineTo(4, -199)
  guard.lineTo(-59, -194)
  guard.quadraticCurveTo(-76, -193, -78, -146)
  parts.profile(oxide, guard, 14, 1.5)
  const trigger = new THREE.Shape()
  trigger.moveTo(-40, -148)
  trigger.quadraticCurveTo(-24, -167, -42, -178)
  trigger.bezierCurveTo(-35, -181, -15, -168, -26, -148)
  parts.profile(0xc5813c, trigger, 9, 1)
  for (const side of [-1, 1]) {
    box(black, side * 29, -83, 269, 4, 17, 108, 2)
    box(0x46484a, side * 31, -83, 266, 3, 12, 91, 1)
    for (let i = 0; i < 7; i++) box(i === 4 ? amber : black, side * 33, -83, 239 + i * 10, 1, 8, 5, 0, -0.51)
    box(black, side * 26, -117, 164, 2, 25, 88, 1)
    box(0x353738, side * 27, -117, 164, 2, 18, 81, 1)
    for (let i = 0; i < 6; i++) box(black, side * 29, -117, 133 + i * 12, 2, 11, 5, 0, -0.41)
    for (const z of [103, 338]) {
      cylinder(black, side * 27, -95, z, 8, 4, 'x', 16)
      cylinder(steel, side * 29, -95, z, 5, 1, 'x', 6)
      cylinder(oxide, side * 30, -95, z, 3, 1, 'x', 6)
    }
    cylinder(steel, side * 25, -159, 359, 8, 4, 'x', 16)
    cylinder(black, side * 27, -159, 359, 5.5, 2, 'x', 16)
    for (let i = 0; i < 10; i++) box(0x45423e, side * 18.5, -177 - 8 * i, 10 + 2.3 * i, 2, 4, 36, 0.5, -0.42)
  }
  // Offset light on the left rail.
  box(oxide, -42, -88, -409, 23, 25, 40, 5)
  cylinder(black, -57, -88, -404, 16, 100)
  cylinder(gunmetal, -57, -88, -356, 17, 11)
  cylinder(oxide, -57, -88, -348, 13, 8)
  cylinder(sand, -57, -88, -450, 21, 32)
  cylinder(0x435768, -57, -88, -468, 17, 5)
  cylinder(0xdde8f2, -57, -88, -471, 10, 2)
  for (const z of [-429, -436, -459]) cylinder(oxide, -57, -88, z, 22, 4)
}

function optic(parts: ReturnType<typeof batch>) {
  const { box, piece, cylinder } = parts
  box(oxide, 0, -49, -63, 50, 14, 146, 3)
  box(gunmetal, 0, -42, -63, 37, 14, 124, 2)
  for (const z of [-115, -18]) {
    for (const s of [-1, 1]) {
      cylinder(steel, 25 * s, -49, z, 6, 8, 'x', 6)
      cylinder(black, 29 * s, -49, z, 3.5, 1, 'x', 6)
    }
  }
  function collar(tint: number, start: number, length: number, radius: number, inner: number) {
    for (const r of [radius, inner]) {
      piece(
        new THREE.CylinderGeometry(r, r, length, 64, 1, true),
        r === inner ? 0x14191c : tint,
        0,
        0,
        start - length / 2,
        pi / 2,
      )
    }
    for (const z of [start, start - length]) piece(new THREE.RingGeometry(inner, radius, 64), tint, 0, 0, z)
  }
  collar(oxide, 0, 22, 43, 35)
  collar(steel, 0.25, 0.4, 41, 40.5)
  collar(gunmetal, 0.3, 0.5, 36.2, 35)
  collar(black, -22, 88, 40, 35)
  collar(0x5c5d59, -24, 11, 42, 40)
  collar(0x393e41, -38, 60, 41, 40)
  collar(gunmetal, -101, 12, 44, 35)
  collar(oxide, -113, 9, 42, 35)
  for (let i = 0; i < 56; i++) {
    const a = (i * 2 * pi) / 56
    box(0x303334, -43 * Math.sin(a), 43 * Math.cos(a), -11, 2.8, 2, 17, 0, 0, 0, a)
    if (i % 7 === 0) box(i ? steel : amber, -38.5 * Math.sin(a), 38.5 * Math.cos(a), 0.35, 1.5, 3, 0.8, 0, 0, 0, a)
  }
  for (const [z, radius] of [
    [0.3, 42.1],
    [0.15, 36.75],
    [-20, 43],
    [-23, 40.6],
    [-97, 41],
    [-111, 43.8],
  ]) {
    piece(new THREE.TorusGeometry(radius, 0.48, 5, 64), 0x6f7370, 0, 0, z)
  }
  // Clamping band with a witness mark at the zero setting.
  for (const z of [-42, -92]) {
    collar(black, z, 3, 42.8, 41)
    collar(0x60615c, z + 0.1, 0.25, 42.8, 42.1)
  }
  box(black, -40, 0, -69, 7, 20, 55, 2)
  box(0x292c2a, -42, 0, -69, 5, 17, 50, 2)
  // Cantilever riser
  box(black, 0, -63, -53, 43, 25, 118, 3)
  box(0x484844, 0, -71, -47, 49, 16, 112, 3)
  box(0x12161a, 0, -49, 10.4, 42, 10, 1.2, 0.4)
  for (let i = 0; i < 13; i++) {
    box(i === 6 ? amber : gunmetal, (i - 6) * 3, -49, 11.2, 1.1, i === 6 ? 7 : 4, 0.5)
  }
  for (const side of [-1, 1]) {
    box(oxide, 24 * side, -72, -42, 3, 10, 68)
    for (const z of [-65, -20]) {
      cylinder(0x8c8883, 26 * side, -72, z, 5, 6, 'x', 6)
      cylinder(black, 29 * side, -72, z, 2, 1, 'x', 6)
    }
  }
  box(black, 0, -69, 10, 37, 11, 3, 1)
  for (let i = 0; i < 3; i++) box(0xcd7c37, i * 4 - 4, -69, 12, 2, 5, 0.5, 0, 0, -0.43)
  for (const x of [-14, 14]) {
    cylinder(steel, x, -69, 12, 2.4, 1, 'z', 16)
    cylinder(black, x, -69, 13, 1.2, 1, 'z', 6)
  }
  // Elevation and windage knobs.
  for (const axis of ['x', 'y'] as const) {
    const up = axis === 'y'
    function dial(tint: number, pos: number, r: number, len: number) {
      cylinder(tint, up ? 0 : -pos, up ? pos : 0, -69, r, len, axis, 32)
    }
    dial(oxide, 40, 21, 10)
    dial(steel, 46, 18, 2)
    dial(black, 53, 19, 12)
    dial(gunmetal, 60, 18, 3)
    dial(oxide, 62, 15, 2)
    for (let j = 0; j < 32; j++) {
      const a = (j * pi) / 16,
        p = 19 * Math.cos(a)
      box(j % 8 ? gunmetal : bone, up ? p : -53, up ? 53 : p, -69 + 19 * Math.sin(a), up ? 1.7 : 9, up ? 9 : 1.7, 1.7)
    }
  }
  cylinder(0x101417, -64, 0, -69, 10, 2, 'x', 20)
  box(steel, -65, 0, -69, 1, 3, 17, 0, -0.6)
  box(amber, 0, 43, -30, 3, 1, 9)
}

function movingBolt(parts: ReturnType<typeof batch>) {
  const { box, cylinder } = parts
  box(0x686d6b, -29, -84, -111, 3, 14, 80, 1.4)
  box(steel, -31, -79, -113, 0.75, 1, 61)
  box(0x202422, -31, -84, -93, 0.7, 7, 26, 0.3)
  cylinder(gunmetal, -36, -84, -124, 6, 14, 'x', 12)
  box(oxide, -50, -84, -119, 24, 18, 24, 4, 0, 0.13)
  box(black, -59, -84, -118, 8, 22, 29, 3, 0, 0.13)
  for (let i = 0; i < 5; i++) box(0x4c5051, -64, -84, -128 + i * 5, 2, 16, 2, 0.5)
}

function serialPlate(body: THREE.Group) {
  const map = texture(512, (c) => {
    c.fillStyle = '#151b1b'
    c.fillRect(0, 0, 512, 512)
    c.fillStyle = '#e4e6d5'
    c.font = 'bold 396px monospace'
    c.fillText('AR-08', 36, 393, 430)
    c.strokeStyle = '#a1a596'
    c.lineWidth = 5
    c.strokeRect(8, 10, 496, 490)
  })
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(62, 17), new THREE.MeshPhongMaterial({ map }))
  plate.rotation.y = -pi / 2
  plate.position.set(-28.75, -121, -34)
  body.add(plate)
}

function supportArm(parts: ReturnType<typeof batch>) {
  const { box, bulb } = parts
  const cloth = 0x414745,
    leather = 0x332e2a,
    leatherLight = 0x5c5246
  // A tapered, irregular bellows profile gives the jacket a continuous silhouette.
  const profile = [
    [43, 0],
    [49, 12],
    [54, 18],
    [55, 23],
    [51, 33],
    [48, 38],
    [58, 42],
    [63, 53],
    [61, 68],
    [58, 78],
    [58, 82],
    [65, 92],
    [66, 108],
    [63, 115],
    [59, 121],
    [69, 129],
    [72, 147],
    [68, 166],
    [66, 170],
    [69, 182],
    [74, 205],
    [78, 320],
  ]
  const sleeve = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  )
  const position = sleeve.getAttribute('position')
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const angle = Math.atan2(x, z)
    const fold = 1 + 0.044 * Math.sin(5 * angle + 0.041 * y) + 0.025 * Math.cos(7 * angle - 0.01 * y)
    position.setXYZ(i, x * fold, y + 7 * Math.sin(angle * 2 - y * 0.054), z * fold)
  }
  sleeve.computeVertexNormals()
  const axis = new THREE.Vector3(-0.69, -0.38, 0.72).normalize()
  sleeve.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis))
  parts.piece(sleeve, cloth, -98, -161, -243)
  bulb(black, -96, -165, -242, 54, 53, 32, 0.5, -0.75)
  bulb(leather, -61, -137, -290, 40, 54, 71, 0.24, -0.5)
  bulb(0x44392d, -24, -153, -319, 54, 30, 64, 0, -0.33)
  // Webbing cuff, wrist tag and stitched grip reinforcements.
  bulb(0x292728, -106, -161, -242, 53, 52, 22, 0.48, -0.78)
  box(0x16191a, -111, -124, -235, 66, 19, 37, 6, 0.45, -0.75, 0.27)
  box(0x4c4d46, -115, -116, -232, 54, 11, 28, 5, 0.45, -0.75, 0.27)
  box(0x0f1718, -117, -111, -231, 40, 4, 20, 2, 0.45, -0.75, 0.27)
  const watch = new THREE.Euler(0.45, -0.75, 0.27, 'ZYX')
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Vector3(-12 + i * 8, 2.3, 0).applyEuler(watch)
    box(i < 3 ? amber : gunmetal, -117 + p.x, -111 + p.y, -231 + p.z, 5.2, 1.6, 11, 0, 0.45, -0.75, 0.27)
  }
  bulb(0x4c463e, -77, -133, -282, 23, 49, 40, 0.2, -0.55)
  bulb(0x242424, -83, -126, -278, 19, 43, 34, 0.2, -0.5)
  for (let i = 0; i < 4; i++) {
    box(0x46403a, -95 + 3 * i, -130 + i * 10, -267, 14, 7, 26, 3, 0, -0.54, -0.46)
  }
  for (let i = 0; i < 4; i++) {
    const z = -357 + 22 * i
    bulb(leatherLight, -56, -144, z, 21, 25, 14, 0, 0.07, 0.5)
    bulb(black, -69, -142, z, 14, 16, 11, 0, 0, 0.4)
    bulb(leather, -8, -150, z, 55, 16, 13)
    bulb(0x403b36, 39, -126, z, 14, 29, 12, 0, 0, -0.26)
  }
  bulb(leatherLight, -61, -111, -277, 21, 54, 27, -0.53, 0, -0.31)
  bulb(0x776855, -48, -76, -320, 19, 19, 42, -0.27, -0.28)
  for (let i = 0; i < 4; i++) {
    bulb(0x342f29, -55 + i * 2, -73 + i * 1.6, -317 + i * 6, 17, 18, 3.2, -0.24, -0.3)
  }
  bulb(leather, -39, -67, -344, 17, 17, 23, -0.2, -0.3)
  bulb(0x413b33, -65, -98, -290, 24, 19, 27, -0.7, -0.26)
  bulb(0x4c4236, -59, -109, -273, 23, 31, 29, -0.6)
  // Layered leather thumb pad and transverse seam.
  box(0x191a19, -64, -110, -262, 42, 37, 14, 6, -0.57, -0.44)
  box(0x483f36, -64, -110, -255, 33, 29, 8, 4, -0.57, -0.44)
  for (let i = 0; i < 4; i++) box(0x191c1d, -65, -119 + i * 6, -254 - i * 3, 29, 2, 6, 0.8, -0.57, -0.44)
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Vector3(-23 + 6 * i, 6, 12).applyEuler(watch)
    box(0xa19272, -115 + p.x, -116 + p.y, -232 + p.z, 3.6, 1.2, 1.1, 0, 0.45, -0.75, 0.27)
  }
}

function triggerHand(parts: ReturnType<typeof batch>) {
  const { box, bulb } = parts
  // This hand stays planted on the grip while the support hand changes magazines.
  bulb(0x39352e, 29, -203, 24, 36, 55, 44, -0.21)
  bulb(0x171717, -12, -198, 7, 22, 48, 32, -0.3)
  bulb(0x211f1b, 24, -193, 53, 39, 49, 28, -0.31)
  bulb(0x383734, 63, -253, 87, 57, 70, 92, 0.56, 0.25)
  bulb(0x1b1d1e, 47, -235, 72, 53, 53, 27, 0.56, 0.25)
  for (let i = 0; i < 4; i++) {
    const y = -165 - 21 * i,
      z = -6 + 6 * i
    bulb(0x4c4235, 6, y, z, 34, 13, 16, -0.25, 0.1)
    bulb(0x312f2c, -21, y, z + 10, 15, 12, 21, -0.25)
    box(0x191b1a, -32, y, z + 6, 7, 17, 26, 3, -0.27)
    box(0x463f37, -36, y, z + 7, 4, 9, 18, 2, -0.27)
  }
  bulb(0x413b35, -8, -172, 48, 32, 21, 22)
  bulb(0x2d2b28, -22, -161, 35, 19, 14, 28, -0.24, 0.4)
}

function magazine(parts: ReturnType<typeof batch>) {
  const { box } = parts
  box(oxide, 0, -231, -131, 39, 135, 77, 5, 0.12)
  box(black, 0, -159, -122, 37, 18, 69, 3, 0.12)
  box(black, 0, -298, -140, 45, 17, 84, 4, 0.12)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) box(gunmetal, s * 20, -237, -160 + i * 17, 4, 97, 8, 2, 0.12)
  }
  box(sand, 0, -268, -136, 45, 21, 82, 1, 0.12)
}

// Printed indexing stays readable when the eye is right against the sight.
function markings(parent: THREE.Group) {
  const map = texture(1024, (c) => {
    c.fillStyle = '#dfddce'
    c.font = 'bold 30px monospace'
    c.textAlign = 'center'
    c.translate(512, 512)
    function arc(text: string, angle: number) {
      c.save()
      c.rotate(angle - 0.027 * (text.length - 1))
      for (const char of text) {
        c.fillText(char, 0, -432)
        c.rotate(0.054)
      }
      c.restore()
    }
    arc('HANEUL', -pi / 8)
    arc('OPTICS', pi / 8)
    arc('S/N 0417', (7 * pi) / 8)
    arc('SBL-09', (9 * pi) / 8)
    c.fillStyle = '#e9dcc399'
    for (let i = 0; i < 80; i++) {
      c.rotate(pi / 40)
      if (i % 10 > 0) c.fillRect(-1.4, -480, 2.8, i % 5 ? 7 : 11)
    }
  })
  const print = new THREE.Mesh(
    new THREE.RingGeometry(36, 44, 96),
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  )
  print.position.z = 0.5
  parent.add(print)
  return print
}

function lensGlass(parent: THREE.Group) {
  const lens = texture(512, (c) => {
    const edge = c.createRadialGradient(256, 256, 64, 256, 256, 256)
    edge.addColorStop(0, '#2362890a')
    edge.addColorStop(0.8, '#2a7e9d20')
    edge.addColorStop(1, '#092538c0')
    c.fillStyle = edge
    c.fillRect(0, 0, 512, 512)
    const reflection = c.createLinearGradient(100, 0, 400, 512)
    reflection.addColorStop(0, '#ffcf86cc')
    reflection.addColorStop(0.32, '#ffb98000')
    reflection.addColorStop(0.7, '#308ac300')
    reflection.addColorStop(1, '#0ebdffbb')
    c.fillStyle = reflection
    c.fillRect(0, 0, 512, 512)
    c.beginPath()
    c.arc(256, 256, 239, 3.53, 4.11)
    c.lineWidth = 2
    c.strokeStyle = '#e4f7ff60'
    c.stroke()
    for (let i = 0; i < 380; i++) {
      const angle = Math.random() * 2 * pi,
        r = Math.random() * 80 + 166
      c.fillStyle = '#c6daea42'
      c.fillRect(256 + Math.cos(angle) * r, 256 + Math.sin(angle) * r, 1.5, 1.5)
    }
  })
  const surface = new THREE.Mesh(
    new THREE.CircleGeometry(35.1, 64),
    new THREE.MeshBasicMaterial({ map: lens, transparent: true, depthWrite: false }),
  )
  surface.position.z = -6
  surface.renderOrder = 2
  parent.add(surface)
  return surface
}

function crosshairs(parent: THREE.Group) {
  const map = texture(512, (c) => {
    c.translate(256, 256)
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#161916e8'
      c.fillRect(65, -1.5, 191, 3)
      if (i !== 3) c.fillRect(176, -5, 80, 10)
      for (let t = 80; t < 170; t += 24) c.fillRect(t, -6, 2, 12)
      c.rotate(pi / 2)
    }
    c.shadowColor = '#ff2913'
    c.shadowBlur = 12
    c.strokeStyle = '#ff3923'
    c.lineWidth = 4
    for (let i = 0; i < 4; i++) {
      c.beginPath()
      c.arc(0, 0, 38, 0.23, pi / 2 - 0.23)
      c.stroke()
      c.rotate(pi / 2)
    }
    c.beginPath()
    c.arc(0, 0, 5.5, 0, 2 * pi)
    c.fillStyle = '#ff3923'
    c.fill()
  })
  const reticle = new THREE.Mesh(
    new THREE.PlaneGeometry(70, 70),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  reticle.position.z = -121
  reticle.renderOrder = 1
  parent.add(reticle)
  return reticle
}

function rifleModel(rifle: THREE.Group, metal: THREE.Material, preview?: GunParts) {
  const body = new THREE.Group(),
    sight = new THREE.Group(),
    mag = new THREE.Group()
  rifle.add(body, sight)
  body.position.y = -22
  body.add(mag)
  const parts = batch()
  receiver(parts)
  const proxy = new THREE.Group()
  body.add(proxy)
  const paint = coating(parts.build(proxy, metal))
  serialPlate(proxy)
  movingBolt(parts)
  const bolt = parts.build(body, metal)
  let housing: THREE.Mesh | undefined
  if (preview?.optic !== 'reflex') {
    optic(parts)
    housing = parts.build(sight, metal)
  }
  // Both models use the existing rig's millimetres and moving parts. The
  // procedural receiver stays usable while the external asset streams in.
  const { ready, respray } = gunShell(rifle, 'ar08', [
    ['AR08_Body', body, proxy],
    ['AR08_Optic', sight, housing],
  ])
  const reflex = createReflex(rifle, metal, 'rifle', preview)
  magazine(parts)
  parts.build(mag, metal)
  for (const x of [-7, 7]) {
    parts.cylinder(0xca9a48, x, -151, -115, 6, 43)
    parts.cylinder(0x9d5634, x, -151, -142, 5, 12, 'z', 14, 0.9)
  }
  const rounds = parts.build(mag, metal)
  const action = rifleAction(rifle, body, mag, rounds, bolt, metal, preview)
  function equip(parts: GunParts, aim = 0) {
    action.equip(parts)
    paint(parts.finish)
    respray(parts.finish)
    sight.visible = parts.optic === 'standard'
    reflex(parts, aim)
  }
  return { body, sight, ...action, equip, ready: Promise.all([ready, action.ready]) }
}

// A workbench model contains the same meshes as the live gun, without the
// viewmodel rig or unselected parts. Each call owns its materials and maps.
export function createDisplayWeapon(gun: Gun, parts: GunParts, onLoad?: () => void): THREE.Group {
  const root = new THREE.Group()
  const metal = finish(false, { value: 1 }, { value: new THREE.Color(0.74, 0.94, 1.18) })
  const anchor = (name: string, y: number, z: number) => {
    const pin = new THREE.Object3D()
    pin.name = name
    pin.position.set(0, y, z)
    root.add(pin)
  }
  const tip = muzzleLength[gun][parts.muzzle]
  const dot = parts.optic === 'reflex'
  if (gun === 'rifle') {
    const rifle = rifleModel(root, metal, parts)
    rifle.equip(parts)
    if (onLoad) void rifle.ready.then(onLoad)
    if (!dot) {
      markings(rifle.sight)
      lensGlass(rifle.sight).material.side = THREE.DoubleSide
    }
    anchor('optic', dot ? reflexHeight.rifle : 0, -63)
    anchor('magazine', parts.magazine === 'extended' ? -320 : -283, -133)
    anchor('muzzle', -122, -(tip + 499) * 0.5)
  } else {
    const pistol = pistolModel(root, metal, parts)
    pistol.equip(parts)
    if (onLoad) void pistol.ready.then(onLoad)
    anchor('optic', dot ? reflexHeight.pistol : -1, dot ? -44 : -17)
    anchor('magazine', parts.magazine === 'extended' ? -170 : -147, -10)
    anchor('muzzle', -23, -(tip + 200) * 0.5)
  }
  return root
}

export function createWeapon(sceneColor?: THREE.Texture, chapter?: Chapter) {
  const scene = new THREE.Scene()
  scene.environment = weaponProbe()
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 6, 2000)
  const rifle = new THREE.Group()
  scene.add(rifle)

  const key = new THREE.DirectionalLight(0xd6eeff, 2.1)
  key.position.set(-4, 5, 1.2)
  const edge = new THREE.DirectionalLight(0x8ae1ff, 3.1)
  edge.position.set(1, 2, -3)
  const bounce = new THREE.DirectionalLight(0xffaf68, 1.45)
  bounce.position.set(3, 1, 1)
  const fill = new THREE.HemisphereLight(0xd8e8ff, 0x9e725e, 0.85)
  const illumination = { value: 1 }
  const rim = { value: new THREE.Color() }
  const sky = new THREE.Color(0xd6eeff),
    horizon = new THREE.Color(0xb5e7ff)
  const warm = new THREE.Color(0xffaf68),
    ambient = new THREE.Color(0xd8e8ff)
  scene.add(fill, key, edge, bounce)

  const metal = finish(false, illumination, rim),
    parts = batch()
  const { body, sight, mag, rounds, bolt, equip, eject, clearCases, debris, ready: receiverReady } = rifleModel(rifle, metal)
  const exchange = magazineMotion('rifle', mag, rounds)
  const firing = firingMotion('rifle')
  supportArm(parts)
  const fabric = finish(true, illumination, rim)
  const arm = parts.build(body, fabric)
  const anchor = new THREE.Vector3(-55, -140, -290)
  const carrier = new THREE.Vector3()
  const rest = new THREE.Quaternion()
  const sideways = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pi / 2 + 0.112)
  const rotated = new THREE.Vector3()
  triggerHand(parts)
  const trigger = parts.build(body, fabric)
  let gloves: ReturnType<typeof createGloves> | undefined
  const grenade = createGrenade(scene)
  // The scope and wrist glass may outlive the level whose colour they sample.
  // Share one uniform so even an already linked material follows a new target.
  const reflection = sceneColor && { value: sceneColor }
  const receiver = chapter === 1 || chapter === 5 ? createReceiver(scene, chapter, reflection) : undefined
  const handsReady = model(rifle, 'hands', (root) => {
    gloves = createGloves(root)
    grenade.gloves(root)
    receiver?.gloves(root)
    body.add(root)
    arm.visible = trigger.visible = false
  })
  const print = markings(sight)
  const surface = lensGlass(sight),
    reticle = crosshairs(sight)
  // The curved exit pupil reflects a defocused, inverted image of the
  // current platform. Fade that coating away as the eye lines up with
  // the magnified camera. No extra world draw or environment capture.
  const pupil = { value: new THREE.Vector3() }
  if (reflection)
    surface.material.onBeforeCompile = (shader) => {
      shader.uniforms.sceneColor = reflection
      shader.uniforms.pupil = pupil
      shader.fragmentShader =
        'uniform sampler2D sceneColor; uniform vec3 pupil;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        vec2 q=vMapUv*2.-1.;
        float r2=dot(q,q);
        vec2 uv=clamp(vec2(.50,.61)-q*(.37-.085*r2)+pupil.xy, .01,.99);
        vec2 k=vec2(.009,.016);
        vec3 detail=texture2D(sceneColor,uv).rgb*2.;
        detail+=texture2D(sceneColor,uv+k).rgb+texture2D(sceneColor,uv-k).rgb;
        detail+=texture2D(sceneColor,uv+vec2(k.x,-k.y)).rgb+texture2D(sceneColor,uv+vec2(-k.x,k.y)).rgb;
        float glare=pupil.z*(1.-smoothstep(.72,1.,r2));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006,.013,.024)+.097*min(detail,vec3(3.))*vec3(.73,.92,1.),.8*glare);
        diffuseColor.a=max(diffuseColor.a,.73*glare);`,
        )
    }
  const pistol = createPistol(scene, metal, fabric)
  const knife = createKnife(scene, metal, fabric)
  // The title pass links before update() selects the carried weapon.
  // Hide both stowed roots so their point lights do not add a second
  // muzzle light to the opening rifle programs.
  pistol.root.visible = knife.root.visible = false
  const discharge = createDischarge(scene, body, pistol.root)
  let walk = 0

  let lowReady = 0
  let tuck = 0
  let velocity = 0

  // Critically damp the shoulder, then rotate the entire receiver and
  // both glove rigs as one. Only the free hip pose can use the full arc.
  let firingTime = 0
  let braced = 0
  function compression(s: WeaponState) {
    const goal = s.wallPressure ?? 0
    const spring = goal > tuck ? 32 : 22
    const decay = Math.exp(-spring * s.dt)
    const speed = velocity + spring * (tuck - goal)
    tuck = THREE.MathUtils.clamp(goal + (tuck - goal + speed * s.dt) * decay, 0, 1)
    velocity = (velocity - spring * speed * s.dt) * decay
    const ready = THREE.MathUtils.smoothstep(s.ready ?? 1, 0.7, 1)
    const access = THREE.MathUtils.smoothstep(s.reload, 0, 0.18) - THREE.MathUtils.smoothstep(s.reload, 0.7, 1)
    const hip = 1 - THREE.MathUtils.smoothstep(s.aim, 0, 0.82)
    firingTime = s.shot ? 0.38 : Math.max(0, firingTime - s.dt)
    // Hold through automatic fire and follow the first impulse without a
    // one-frame snap. The visible recoil still starts on the trigger frame.
    braced = THREE.MathUtils.damp(braced, THREE.MathUtils.smoothstep(firingTime, 0.03, 0.25), 38, s.dt)
    return (
      tuck * hip * ready * (1 - s.sprint * 0.92) * (1 - access) * (1 - lowReady) * (1 - Math.sin(pi * s.grenade))
    )
  }
  function update(s: WeaponState) {
    holdAppearance(scene, !!(s.reload || s.grenade || s.slash || s.wrist || (s.ready && s.ready < 1)))
    const lum = (s.light ?? 1) * (1 - 0.18 * (s.wallPressure ?? 0))
    scene.environmentIntensity = lum * 0.78
    scene.environmentRotation.y = s.yaw
    illumination.value = lum
    rim.value.copy(s.rim)
    key.color.copy(sky).multiply(s.tint)
    edge.color.copy(horizon).multiply(s.rim)
    bounce.color.copy(warm).multiply(s.tint).lerp(s.rim, 0.28)
    fill.color.copy(ambient).multiply(s.tint)
    key.intensity = 2.15 * lum
    edge.intensity = 3.2 * lum
    bounce.intensity = 1.5 * lum
    fill.intensity = 0.85 * lum
    print.material.opacity = 0.72 * lum
    surface.material.color.setScalar(lum)
    const ready = s.ready ?? 1
    // Use the existing shoulder pivot to dip the muzzle, retaining hand
    // contact. Combat input takes precedence on the same render frame.
    const active =
      s.weapon === 'knife' || s.aim > 0.001 || s.shot || s.kick > 0.025 || s.flash > 0 || s.reload > 0 || ready < 1
    if (!s.grenade) {
      lowReady = active ? 0 : THREE.MathUtils.damp(lowReady, s.friendlyNear ? 1 : 0, s.friendlyNear ? 11 : 22, s.dt)
    }
    const dip = THREE.MathUtils.smootherstep(lowReady, 0.003, 1) * (s.weapon === 'rifle' ? 0.41 : 0.31) * (1 - s.sprint)
    grenade.update(s)
    receiver?.update(s.wrist ?? 0, s.time, s.aspect, s.ko ?? true)
    const holster = THREE.MathUtils.smoothstep(s.grenade, 0, 0.148) - THREE.MathUtils.smoothstep(s.grenade, 0.72, 1)
    const raise = 1 - THREE.MathUtils.smootherstep(ready, 0.04, 0.91) + THREE.MathUtils.lerp(dip, 0.68, holster)
    const settle = Math.sin(Math.PI * THREE.MathUtils.smoothstep(ready, 0.63, 1))
    if (camera.aspect !== s.aspect) {
      camera.aspect = s.aspect
      camera.fov = 55 + 18 * Math.max(0, 1 - s.aspect)
      camera.updateProjectionMatrix()
    }
    walk += s.dt * (9.8 + s.sprint * 4.1) * s.move
    rifle.visible = s.weapon === 'rifle' && !s.wrist
    pistol.root.visible = s.weapon === 'pistol'
    knife.root.visible = s.weapon === 'knife'
    const fired = s.shot
    if (!rifle.visible) eject(false, s.dt)
    if (pistol.root.visible) {
      const amount = compression(s)
      pistol.update(s, walk, raise, settle, fired, amount, amount * braced)
      discharge.update(s, lum)
      return
    }
    if (knife.root.visible) {
      braced = firingTime = tuck = velocity = 0
      // Clear the free guard hand before the EMP reaches the camera.
      knife.root.position.y = -205 * holster
      knife.update(s, walk, raise, settle)
      discharge.update(s, lum)
      return
    }
    equip(s.parts, s.aim)
    const dot = s.parts.optic === 'reflex'
    const a = THREE.MathUtils.smoothstep(s.aim, 0, 1)
    const hip = 1 - a
    const phase = (start: number, end: number) => THREE.MathUtils.smoothstep(s.reload, start, end)
    const lift = phase(0, 0.236) - phase(s.empty ? 0.744 : 0.682, 1)
    const check = phase(0.11, 0.295) - phase(0.326, 0.49)
    const present = phase(0.331, 0.472) - phase(0.481, 0.604)
    const recover = phase(0.766, 0.928) - phase(0.928, 1)
    const seat = phase(0.565, 0.602) - phase(0.602, 0.643)
    const lock = s.empty ? phase(0.718, 0.749) - phase(0.749, 0.812) : 0
    const rock = phase(0.17, 0.363) - phase(0.39, 0.56)
    const retained = s.empty ? 0 : phase(0.614, 0.687) - phase(0.687, 0.738)
    const rack = s.empty ? phase(0.68, 0.718) - phase(0.718, 0.757) : 0
    const shot = firing.update(fired, raise > 0.9 ? 1 : s.dt, s.kick, s.parts.muzzle)
    const pulse = shot.pitch
    const throwArc = Math.sin(pi * s.grenade)
    const stride = s.move * hip
    const drift = Math.sin(walk) * stride
    const breath = Math.sin(s.time * 1.8) * hip
    const lower = s.sprint * hip
    const narrow = Math.min(1, s.aspect / 1.45)
    // Swing the stock into the shoulder before rolling the sights level.
    // Both directions of a weapon switch pass through the same poses.
    const shoulder = Math.sin(pi * THREE.MathUtils.smootherstep(ready, 0.08, 1))
    const close = 1 - narrow
    // Shift the eye relief to keep the reticle clear of the front rail in ADS.
    sight.scale.z = 1 - 0.36 * a
    body.rotation.x = dot ? 0 : -0.073 * a
    const x =
      (-71 * raise + 130 * hip + 7 * drift - 12 * s.swayX * hip + 14 * lift + 28 * throwArc) * narrow +
      (181 * lift + 43 * present) * close +
      31 * shoulder +
      11 * check +
      7 * present +
      4 * shot.drive -
      6 * seat +
      6 * lock
    const y =
      (-62 + (dot ? 9 : 0) - 52 * (1 - narrow) + 2 * breath - 8 * s.swayY + s.crouch * 4) * hip -
      6 * Math.cos(2 * walk) * stride -
      66 * lower -
      165 * throwArc +
      (8 * hip - 3.4 * a) * pulse +
      83 * lift +
      8 * present +
      6 * check -
      4 * recover +
      13 * seat -
      5 * retained -
      5 * lock -
      7 * rock -
      18 * rack -
      245 * raise +
      9 * settle +
      21 * shoulder -
      (dot ? reflexHeight.rifle * a : 0)
    rifle.position.set(
      x,
      y,
      -351 +
        (dot ? 162 : 213) * a +
        14 * shot.drive +
        27 * hip * pulse +
        34 * lower -
        (24 + 417 * close) * lift +
        13 * check +
        8 * present +
        15 * shoulder -
        58 * raise +
        8 * settle,
    )
    rifle.rotation.set(
      hip * (0.105 + breath * 0.003 - s.swayY * 0.04) +
        pulse * (0.044 + 0.026 * hip) -
        0.22 * lower +
        0.134 * lift +
        0.046 * present -
        0.026 * check -
        0.012 * recover +
        0.027 * seat -
        0.018 * lock -
        0.31 * throwArc -
        0.52 * raise +
        0.057 * shoulder,
      hip * (0.14 * narrow - 0.05 * s.swayX) +
        0.42 * lower +
        0.253 * lift +
        0.051 * check -
        0.042 * present +
        0.27 * raise -
        0.083 * shoulder +
        hip * 0.013 * pulse,
      hip * (0.038 + 0.022 * drift - 0.035 * s.swayX) -
        0.55 * lower -
        1.112 * lift -
        0.064 * present +
        0.041 * check +
        0.026 * recover +
        0.23 * throwArc -
        0.76 * raise -
        0.148 * shoulder +
        0.022 * pulse +
        shot.bank +
        0.047 * rock +
        0.034 * seat -
        0.022 * lock,
      'YXZ',
    )
    // Apply before the skinned sleeves and muzzle solve their world pose.
    // Sighting, switching magazines and throwing retain their authored arcs.
    const load = (s.jumpLoad ?? 0) * hip * (1 - lift) * (1 - holster) * (1 - lower * 0.48)
    rifle.position.y -= 19 * load
    rifle.position.z += 11 * load
    rifle.rotation.x -= 0.033 * load
    rifle.rotation.z -= 0.073 * load
    const amount = compression(s)
    const brace = amount * braced
    rifle.position.x += (8 * amount - 34 * brace) * narrow
    rifle.position.y += amount * 5 - brace * 8
    rifle.position.z += amount * 38
    rifle.rotation.x -= 0.129 * amount - 0.162 * brace
    rifle.rotation.y += (0.361 * amount - 0.381 * brace) * (0.42 + 0.58 * narrow)
    rifle.rotation.z -= 0.57 * amount - 0.19 * brace
    exchange(s.reload, s.empty)
    // The charging handle locks rearward after the last round. Release
    // only after seating the replacement. A chambered round stays put.
    const heldOpen = s.empty ? (1 - phase(0.718, 0.757)) * 0.86 + 0.14 * rack : 0
    bolt.position.z = Math.max(47 * heldOpen, 40 * shot.cycle)
    if (gloves) gloves.update(s, mag, bolt, shot.trigger)
    else {
      // The rigid proxy uses the same contact targets as the skinned rig.
      const reach = phase(0.03, s.empty ? 0.277 : 0.186)
      const hook = s.empty ? phase(0.605, 0.685) : 0
      const release = phase(s.empty ? 0.719 : 0.662, s.empty ? 0.942 : 0.901)
      const arc = Math.sin(pi * reach) + Math.sin(pi * release)
      carrier.set(-39, -247, -132).applyQuaternion(mag.quaternion).add(mag.position)
      arm.position.copy(anchor).lerp(carrier, reach)
      arm.position.lerp(carrier.set(-89, -111, -116 + bolt.position.z), hook).lerp(anchor, release)
      arm.position.x -= 105 * arc + 148 * throwArc
      arm.position.y -= 98 * arc + 67 * throwArc
      arm.quaternion.copy(mag.quaternion).multiply(sideways).slerp(sideways, hook)
      arm.quaternion.slerp(rest, 1 - reach + release)
      rotated.copy(anchor).applyQuaternion(arm.quaternion)
      arm.position.sub(rotated)
    }
    pupil.value.set(0.09 * s.swayX + 0.035 * drift + 0.12 * lift, -0.04 * breath + 0.09 * s.kick - 0.21 * lift, hip)
    surface.material.opacity = 1 - 0.38 * a
    reticle.visible = a > 0.35
    reticle.material.opacity = THREE.MathUtils.smoothstep(a, 0.35, 0.95)

    eject(fired, s.dt)
    discharge.update(s, lum)
  }
  // A retry can reuse this rig without ever playing the holster animation.
  function clear() {
    holdAppearance(scene, false)
    braced = firingTime = tuck = velocity = walk = lowReady = 0
    firing.clear()
    clearCases()
    debris?.clear()
    bolt.position.z = 0
    exchange(0, false)
    pistol.clear()
    discharge.clear()
  }
  let complete = false
  const ready = Promise.all([receiverReady, handsReady, pistol.ready, knife.ready, grenade.ready, receiver?.ready])
  void ready.then(() => {
    complete = !hasMissingParts(scene)
  })
  return {
    scene,
    camera,
    update,
    clear,
    pack() {
      if (!complete) return false
      clear()
      scene.add(debris!.group)
      grenade.park()
      receiver?.stow()
      rifle.visible = true
      pistol.root.visible = knife.root.visible = false
      return true
    },
    reflect(color: THREE.Texture) {
      if (reflection) reflection.value = color
    },
    brass: debris!,
    flash: discharge.flash,
    prepareSidearms(renderer: THREE.WebGLRenderer, includeRifle = false) {
      // During normal play there is one muzzle light on each gun and
      // none on the knife. Match both configurations when linking.
      if (pistol.root.visible || knife.root.visible) return
      const visible = rifle.visible
      try {
        rifle.visible = true
        if (includeRifle) {
          // Compiling the entire rifle as its own root gathers its lamp
          // twice, once from the scene and once from the subtree.
          const kit = new THREE.Group()
          rifle.traverse((o) => {
            if (o instanceof THREE.Mesh && !o.children.length) kit.children.push(o)
          })
          kit.children.push(discharge.flash)
          renderer.compile(kit, camera, scene)
        }
        renderer.compile(pistol.root, camera, scene)
        rifle.visible = false
        renderer.compile(knife.root, camera, scene)
      } finally {
        rifle.visible = visible
      }
    },
    projectiles: grenade.projectiles,
    ready,
  }
}
