import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type WeaponState = {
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
  ready?: number
  light?: number
}

const pi = Math.PI
const black = 0x101318,
  oxide = 0x24282b,
  gunmetal = 0x45484a,
  steel = 0x878982
const sand = 0x907c60,
  amber = 0xff9635,
  bone = 0xf3e8ce

function texture(size: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function finish(fabric: boolean, illumination: THREE.IUniform<number>) {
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
      shader.fragmentShader =
        'uniform float platformLight;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
      vec3 eye = normalize(vViewPosition);
      vec3 reflected = reflect(-eye, normal);
      float rim = pow(1.0 - clamp(dot(eye,normal),0.,1.), 3.);
      float tube = smoothstep(.71,.94,reflected.y) + .6*smoothstep(.88,.99,abs(reflected.x));
      vec3 hue = mix(vec3(.42,.81,1.),vec3(1.,.58,.29),smoothstep(.25,.9,reflected.x));
      float wear = smoothstep(.84,1.,sampledDiffuseColor.r);
      outgoingLight += platformLight * (.018 * wear + (.065 * tube + .039 * rim) * hue * (.62 + wear));
      #include <opaque_fragment>
      `,
        )
    }
  return mat
}

// Each moving part is batched once. Local units are millimetres, with the
// origin centred on the eye-side aperture and the bore facing down -Z.
function batch() {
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
  function build(parent: THREE.Group, material: THREE.Material) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material)
    parent.add(mesh)
    parts.length = 0
    return mesh
  }
  return { piece, box, cylinder, bulb, build }
}

function receiver(parts: ReturnType<typeof batch>) {
  const { box, cylinder } = parts
  // Upper, dust cover, lower, mag well and telescoping stock.
  box(gunmetal, 0, -99, -38, 47, 65, 288, 9)
  box(sand, 0, -82, -48, 52, 39, 268, 8)
  box(oxide, 0, -136, -37, 45, 32, 261, 6)
  box(0x6d5c49, 0, -142, -123, 51, 66, 90, 6, 0.09)
  box(gunmetal, 0, -173, -127, 55, 14, 93, 3, 0.09)
  box(black, 0, -192, 14, 37, 110, 51, 9, -0.29)
  cylinder(oxide, 0, -99, 167, 22, 154)
  box(oxide, 0, -108, 162, 51, 71, 120, 10)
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
  cylinder(0x333739, 0, -100, -563, 24, 128, 'z', 32)
  cylinder(sand, 0, -100, -502, 25, 15)
  for (let i = 0; i < 6; i++) cylinder(black, 0, -100, -523 - i * 6, 25, 3)
  cylinder(oxide, 0, -100, -619, 25, 14)
  // Offset light on the left rail.
  box(oxide, -42, -88, -409, 23, 25, 40, 5)
  cylinder(black, -57, -88, -404, 16, 100)
  cylinder(gunmetal, -57, -88, -356, 17, 11)
  cylinder(oxide, -57, -88, -348, 13, 8)
  cylinder(sand, -57, -88, -450, 21, 32)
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
    c.fillStyle = '#c7cbbe'
    c.font = 'bold 200px monospace'
    c.fillText('AR-08', 34, 233, 435)
    c.font = 'bold 118px monospace'
    c.fillText('HANEUL    //    0815', 35, 429, 430)
    c.strokeStyle = '#a1a596'
    c.lineWidth = 5
    c.strokeRect(8, 10, 496, 490)
  })
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(62, 17), new THREE.MeshPhongMaterial({ map }))
  plate.rotation.y = -pi / 2
  plate.position.set(-28.15, -121, -34)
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
  for (const x of [-7, 7]) {
    parts.cylinder(0xca9a48, x, -151, -115, 6, 43)
    parts.cylinder(0x9d5634, x, -151, -142, 5, 12, 'z', 14, 0.9)
  }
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

function glass(parent: THREE.Group) {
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
  return { surface, reticle }
}

function muzzle(parent: THREE.Group) {
  const map = texture(256, (c) => {
    const glow = c.createRadialGradient(128, 128, 0, 128, 128, 127)
    glow.addColorStop(0, '#fffbd0')
    glow.addColorStop(0.22, '#ffb553c0')
    glow.addColorStop(0.55, '#ff822720')
    glow.addColorStop(1, '#ed360000')
    c.fillStyle = glow
    c.fillRect(0, 0, 256, 256)
    c.translate(128, 128)
    c.fillStyle = '#ffdd8d68'
    for (let i = 0; i < 26; i++) {
      c.rotate(Math.random() * pi)
      c.beginPath()
      c.moveTo(-9, 0)
      c.lineTo(0, 14 + Math.random() * 106)
      c.lineTo(9, 0)
      c.fill()
    }
  })
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false }))
  flash.position.set(0, -100, -667)
  const light = new THREE.PointLight(0xffb465, 0, 1160, 0)
  light.position.set(-115, 100, -465)
  parent.add(flash, light)
  return { flash, light }
}

function smokePuffs(body: THREE.Group) {
  const map = texture(128, (c) => {
    for (let i = 0; i < 45; i++) {
      const x = 36 + Math.random() * 56,
        y = 35 + Math.random() * 56,
        r = 8 + Math.random() * 24
      const cloud = c.createRadialGradient(x, y, 0, x, y, r)
      cloud.addColorStop(0, '#e5f6ff3c')
      cloud.addColorStop(1, '#bbc4d000')
      c.fillStyle = cloud
      c.fillRect(x - r, y - r, r * 2, r * 2)
    }
  })
  const puffs = Array.from({ length: 4 }, () => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }))
    sprite.visible = false
    body.add(sprite)
    return sprite
  })
  let index = 0
  return (fire: boolean, time: number, light: number) => {
    if (fire) {
      const puff = puffs[index++ % puffs.length]
      puff.visible = true
      puff.userData.birth = time
      puff.userData.wind = Math.random() - 0.7
    }
    for (const puff of puffs) {
      if (!puff.visible) continue
      const t = (time - puff.userData.birth) / 0.48
      puff.visible = t >= 0 && t < 1
      if (!puff.visible) continue
      puff.position.set(t * 180 * puff.userData.wind, -95 + 175 * t, -676 - 216 * t)
      puff.material.rotation = 1.5 * t + 2 * puff.userData.wind
      puff.material.opacity = 0.45 * (1 - t) * (0.48 + 0.52 * light)
      puff.scale.setScalar(116 + 290 * t)
    }
  }
}

export function createWeapon() {
  const scene = new THREE.Scene()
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
  scene.add(fill, key, edge, bounce)

  const metal = finish(false, illumination),
    parts = batch()
  const body = new THREE.Group(),
    sight = new THREE.Group()
  rifle.add(body, sight)
  receiver(parts)
  parts.build(body, metal)
  serialPlate(body)
  movingBolt(parts)
  const bolt = parts.build(body, metal)
  optic(parts)
  parts.build(sight, metal)
  magazine(parts)
  const mag = parts.build(body, metal)
  supportArm(parts)
  const fabric = finish(true, illumination)
  const arm = parts.build(body, fabric)
  const anchor = new THREE.Vector3(-55, -140, -290)
  const rotated = new THREE.Vector3()
  triggerHand(parts)
  parts.build(body, fabric)
  const print = markings(sight)
  const smoke = smokePuffs(body)
  const { surface, reticle } = glass(sight)
  const { flash, light } = muzzle(body)
  parts.cylinder(0xd09247, 0, 0, 0, 5, 40)
  parts.cylinder(0xffcf76, 0, 0, 20, 6, 3)
  parts.cylinder(0xb87a3b, 0, 0, -21, 4, 5)
  const casing = parts.build(body, metal)
  let walk = 0,
    eject = 1,
    previousKick = 0

  function update(s: WeaponState) {
    const lum = s.light ?? 1
    illumination.value = lum
    key.intensity = 2.15 * lum
    edge.intensity = 3.2 * lum
    bounce.intensity = 1.5 * lum
    fill.intensity = 0.85 * lum
    print.material.opacity = 0.72 * lum
    surface.material.color.setScalar(lum)
    const ready = s.ready ?? 1
    const raise = 1 - THREE.MathUtils.smootherstep(ready, 0.04, 0.91)
    const settle = Math.sin(Math.PI * THREE.MathUtils.smoothstep(ready, 0.63, 1))
    if (camera.aspect !== s.aspect) {
      camera.aspect = s.aspect
      camera.fov = 55 + 18 * Math.max(0, 1 - s.aspect)
      camera.updateProjectionMatrix()
    }
    walk += s.dt * (9.8 + s.sprint * 4.1) * s.move
    const a = THREE.MathUtils.smoothstep(s.aim, 0, 1)
    const hip = 1 - a
    const phase = (start: number, end: number) => THREE.MathUtils.smoothstep(s.reload, start, end)
    const lift = phase(0, 0.25) - phase(0.73, 1)
    const seat = Math.sin(pi * phase(0.52, 0.64))
    const rack = phase(0.69, 0.76) - phase(0.76, 0.8)
    const pulse = s.kick * (1 + 0.32 * s.kick)
    const fired = s.kick > previousKick + 0.02
    smoke(fired, s.time, lum)
    const throwArc = Math.sin(pi * s.grenade)
    const stride = s.move * hip
    const drift = Math.sin(walk) * stride
    const breath = Math.sin(s.time * 1.8) * hip
    const lower = s.sprint * hip
    const narrow = Math.min(1, s.aspect / 1.45)
    // Shift the eye relief to keep the reticle clear of the front rail in ADS.
    sight.scale.z = 1 - 0.36 * a
    body.position.y = -22
    body.rotation.x = -0.073 * a
    const x = (-62 * raise + 130 * hip + 7 * drift - 12 * s.swayX * hip - 25 * lift + 28 * throwArc) * narrow
    const y =
      (-62 - 52 * (1 - narrow) + 2 * breath - 8 * s.swayY + s.crouch * 4) * hip -
      6 * Math.cos(2 * walk) * stride -
      66 * lower -
      165 * throwArc +
      (8 * hip - 3.4 * a) * pulse +
      37 * lift +
      11 * seat -
      18 * rack -
      245 * raise +
      9 * settle
    rifle.position.set(x, y, -351 + 213 * a + 27 * hip * pulse + 34 * lower - 42 * lift - 58 * raise + 8 * settle)
    rifle.rotation.set(
      hip * (0.105 + breath * 0.003 - s.swayY * 0.04) +
        pulse * (0.044 + 0.026 * hip) -
        0.22 * lower +
        0.155 * lift -
        0.31 * throwArc -
        0.52 * raise,
      hip * (0.14 * narrow - 0.05 * s.swayX) + 0.42 * lower + 0.29 * lift + 0.27 * raise + hip * 0.013 * pulse,
      hip * (0.038 + 0.022 * drift - 0.035 * s.swayX) -
        0.55 * lower -
        1.02 * lift +
        0.23 * throwArc -
        0.76 * raise +
        0.022 * pulse,
      'YXZ',
    )
    // Release, pull, seat the new magazine and reach forward to rack the bolt.
    const reach = phase(0.035, 0.19) - phase(0.59, 0.69)
    const rackGrip = phase(0.59, 0.69) - phase(0.795, 0.95)
    const out = phase(0.19, 0.35)
    const back = phase(0.4, 0.575)
    const swap = out - back
    const swing = Math.sin(pi * (out + back))
    mag.position.set(-38 * swap + 36 * swing, -310 * swap + 2 * seat, -44 * swap + 19 * swing)
    mag.rotation.x = -0.093 * swap
    mag.rotation.z = 0.18 * swing
    arm.rotation.z = 0.18 * swing + 0.62 * rackGrip + 0.35 * reach
    arm.position.set(
      11 * reach - 42 * swap + 50 * swing - 148 * throwArc - 47 * rackGrip,
      -92 * reach - 310 * swap + 2 * seat - 67 * throwArc + 9 * rackGrip,
      165 * reach - 44 * swap + 19 * swing + 203 * rackGrip + 47 * rack,
    )
    // Keep the palm seated as the forearm rotates around it.
    rotated.copy(anchor).applyQuaternion(arm.quaternion)
    arm.position.add(anchor).sub(rotated)
    bolt.position.z = 47 * rack + 34 * s.kick * s.kick
    surface.material.opacity = 1 - 0.38 * a
    reticle.visible = a > 0.35
    reticle.material.opacity = THREE.MathUtils.smoothstep(a, 0.35, 0.95)

    if (fired) eject = 0
    eject += s.dt * 4.5
    previousKick = s.kick
    casing.visible = eject < 1
    if (casing.visible) {
      casing.position.set(28 + 368 * eject, -82 + 302 * eject - 334 * eject * eject, -90 - 120 * eject)
      casing.rotation.set(eject * 14, eject * 9, eject * 5)
    }
    flash.visible = s.flash > 0.01
    light.intensity = s.flash * 6
    if (flash.visible) {
      flash.scale.setScalar(255 + Math.random() * 123)
      flash.material.opacity = s.flash
      flash.material.rotation = Math.random() * 2 * pi
    }
  }
  return { scene, camera, update }
}
