import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { painted } from './decor'

type Ink = CanvasRenderingContext2D
const blue = '#24476b',
  red = '#c73929',
  black = '#352a29',
  mint = '#216952'
const sans = '"Apple SD Gothic Neo","Malgun Gothic",sans-serif'
const serif = '"AppleMyungjo","Batang",serif'
const mono = 'Menlo,Consolas,monospace'

// Both the press artwork and the relief use millimetres. Each new room gets
// the same worn corners, fibre noise and gaps in the wax as the previous one.
function print(w: number, h: number, art: (c: Ink) => void, wax = false) {
  return painted(w * 6, h * 6, (c) => {
    let seed = 1103
    const rand = () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296
    c.scale(6, 6)
    c.fillStyle = '#f6eccf'
    c.fillRect(0, 0, w, h)
    c.save()
    art(c)
    c.restore()
    for (let i = 0; i < 48; i++) {
      const x = rand() * w,
        y = rand() * h,
        r = 2 + rand() ** 2 * 42
      const fade = c.createRadialGradient(x, y, 0, x, y, r)
      fade.addColorStop(0, i % 2 ? '#70320a1f' : '#fffedc2d')
      fade.addColorStop(1, '#604c2a00')
      c.fillStyle = fade
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    for (let i = 0; i < 24; i++) {
      c.strokeStyle = '#572d0809'
      c.lineWidth = 0.45
      c.strokeRect(i / 6, i / 6, w - i / 3, h - i / 3)
    }
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = i % 3 ? '#432a151c' : '#fff8e95e'
      c.fillRect(rand() * w, rand() * h, 0.1 + rand() ** 7 * 0.89, rand() * 0.45)
    }
    const pixels = c.getImageData(0, 0, c.canvas.width, c.canvas.height)
    const rgba = pixels.data
    // Draw both grain and the unprinted spots from one sample per texel.
    let noise = seed | 0
    for (let i = 0; i < rgba.length; i += 4) {
      noise = (Math.imul(1664525, noise) + 1013904223) | 0
      const grit = ((noise >>> 24) + ((noise >>> 16) & 255) - 255) * 0.12
      const gap = (noise >>> 8) & 255
      const tooth = gap < 11 ? 0.47 : wax && gap < 46 ? 0.75 : 0
      for (let channel = i; channel < i + 3; channel++) {
        rgba[channel] += grit + (221 - rgba[channel]) * tooth
      }
    }
    c.putImageData(pixels, 0, 0)
  })
}

function lettering(c: Ink, text: string, x: number, y: number, size: number, ink: string, font = sans) {
  c.font = 'bold ' + size + 'px ' + font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = ink
  c.fillText(text, x, y)
}

function postcard(c: Ink) {
  c.lineCap = c.lineJoin = 'round'
  c.fillStyle = '#7e9eaf55'
  for (let i = 13; i < 150; i += 10) c.fillRect(0, i, 217, 0.18)
  c.fillStyle = '#ae62565c'
  c.fillRect(12, 0, 0.22, 150)
  let seed = 142
  const wobble = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296 - 0.5
  const stroke = (color: string, weight: number, ...points: number[]) => {
    c.strokeStyle = color
    for (let j = 0; j < 3; j++) {
      c.globalAlpha = j === 0 ? 0.87 : 0.36
      c.lineWidth = (1 + wobble() * 0.55) * weight
      c.beginPath()
      c.moveTo(points[0], points[1])
      for (let i = 2; i < points.length; i += 2) {
        const dx = points[i] - points[i - 2],
          dy = points[i + 1] - points[i - 1]
        const n = Math.ceil(Math.hypot(dx, dy) / 2.9)
        for (let k = 1; k <= n; k++) {
          c.lineTo(points[i - 2] + (dx * k) / n + wobble() * 0.8, points[i - 1] + (dy * k) / n + wobble() * 0.8)
        }
      }
      c.stroke()
    }
    c.globalAlpha = 1
  }
  function loop(color: string, weight: number, x: number, y: number, rx: number, ry = rx) {
    const path = []
    for (let i = 0; i <= 18; i++) {
      const a = (i * Math.PI) / 9
      path.push(x + rx * Math.cos(a), y + ry * Math.sin(a))
    }
    stroke(color, weight, ...path)
  }
  const gold = '#e89c16',
    sky = '#407cbe',
    violet = '#644988',
    peach = '#cb7440'
  // A deliberately uneven hand-lettered 아빠랑 나, with a heart.
  loop(blue, 1.7, 63, 16, 4, 4.7)
  stroke(blue, 1.8, 71, 9, 70, 26)
  stroke(blue, 1.6, 71, 16, 76, 15)
  for (const x of [80, 86]) {
    stroke(red, 1.6, x, 11, x + 0.4, 21, x + 4, 21, x + 4, 10)
    stroke(red, 1.4, x, 16, x + 4, 16)
  }
  stroke(red, 1.6, 94, 9, 94.8, 25)
  stroke(red, 1.6, 95, 16, 99, 16)
  stroke(mint, 1.6, 103, 10, 111, 9, 111, 13, 104, 13, 104, 17, 112, 17)
  stroke(mint, 1.7, 115, 8, 115, 18)
  stroke(mint, 1.7, 115, 13, 120, 13)
  loop(mint, 1.5, 110, 23, 4.7, 3)
  stroke(violet, 1.8, 130, 11, 130, 21, 139, 20)
  stroke(violet, 1.8, 142, 9, 142, 25)
  stroke(violet, 1.8, 142, 16, 147, 16)
  stroke(red, 1.9, 158, 16, 154, 12, 151, 13, 151, 16, 159, 23, 165, 14, 164, 11, 161, 11, 158, 16)
  // Crescent, winter stars and a fir tree.
  for (let i = 0; i < 8; i++) {
    stroke(
      gold,
      1.8,
      36,
      13,
      30 - i * 0.6,
      21,
      31 - i * 0.7,
      27,
      36 - i * 0.5,
      32 + i * 0.7,
      42,
      36 + i * 0.5,
      52,
      34,
    )
  }
  for (const [x, y, r] of [
    [45, 50, 6],
    [179, 53, 7],
    [126, 43, 4],
    [187, 17, 5],
    [22, 68, 3],
    [154, 37, 3],
  ]) {
    stroke(
      gold,
      1.8,
      x,
      y - r,
      x + r * 0.58,
      y + r,
      x - r,
      y - r * 0.26,
      x + r,
      y - r * 0.27,
      x - r * 0.68,
      y + r,
      x,
      y - r,
    )
  }
  for (let i = 0; i < 25; i++) {
    const x = 110 + wobble() * 192,
      y = 76 + wobble() * 80
    if (x < 54 || x > 164) stroke(sky, 1.5, x, y - 1, x, y + 1, x - 1, y, x + 1, y)
  }
  stroke('#805231', 3, 32, 91, 31, 123)
  for (let i = 0; i < 13; i++) {
    const y = 78 + i * 2.9
    stroke(i % 3 ? mint : '#619342', 2.4, 31 - 3 - i, y, 32, y - 6, 36 + i, y - 1)
  }
  stroke(sky, 1.7, 4, 125, 32, 122, 53, 126, 75, 123, 105, 126, 138, 124, 168, 124, 208, 120)
  // Winter coats, mittens, scarves and the hands joined between them.
  for (const child of [false, true]) {
    c.save()
    c.translate(child ? 132 : 76, child ? 79 : 54)
    const coat = child ? red : blue,
      trim = child ? gold : red,
      hem = child ? 32 : 49
    loop(peach, 1.8, 0, 0, 15, 14)
    if (child)
      for (const s of [-1, 1]) {
        loop(black, 4, 16 * s, 1, 3, 4)
        stroke(black, 3, 15 * s, 0, 22 * s, 1, 24 * s, 9, 17 * s, 3)
        stroke(red, 2.4, 15 * s, -4, 16 * s, 3)
      }
    for (let i = -14; i <= 14; i++) {
      const u = (i / 15) ** 2
      stroke(black, 2.1, i, -14 + 7 * u + wobble() * 3, i - 2, -6 + 4 * u + wobble() * 3)
    }
    for (const s of [-1, 1]) {
      stroke(black, 2.5, s * 6, -0.5, s * 6, 1)
      stroke('#df7d66', 1.7, s * 7, 5, s * 11, 4)
      const foot = child ? 43 : 68
      stroke(black, 3, s * 6, hem - 2, s * 8, foot, s * 13, foot - 1)
      const x = child && s < 0 ? -25 : !child && s > 0 ? 31 : s * 22
      const y = child ? (s < 0 ? 13 : 22) : s > 0 ? 38 : 37
      stroke(coat, 5, s * 9, 18, x, y)
      loop(trim, 3.9, x, y, 1.5)
    }
    stroke(black, 1.2, -5, 6, -2, 8, 2, 8, 5, 5)
    for (let i = -9; i <= 9; i++) stroke(coat, 2.2, i, 16, i * (child ? 1.57 : 1.29), hem + wobble() * 3)
    stroke(trim, 3.6, -11, 14, 1, 16, 12, 14, 8, 18, 9, 26)
    for (let i = 21; i < hem; i += 8) stroke('#f9db95', 2, 0, i, 1, i)
    if (!child) stroke('#fcf6dc', 2, 14, 24, 19, 21)
    c.restore()
  }
  // Two taps, then three. The right-hand edge can slide under the time slip.
  for (const x of [135, 144, 163, 172, 181]) loop(x < 150 ? red : blue, 3.4, x, 135 + wobble(), 1.4)
  stroke(black, 1.1, 150, 135, 157, 135, 154, 132)
  stroke(black, 1.1, 157, 135, 154, 138)
  // 은서
  c.save()
  c.translate(-8, 0)
  loop(violet, 1.4, 178, 98, 4, 3)
  stroke(violet, 1.4, 170, 104, 186, 103)
  stroke(violet, 1.5, 173, 107, 173, 111, 185, 110)
  stroke(violet, 1.6, 194, 96, 192, 102, 188, 108)
  stroke(violet, 1.6, 193, 101, 198, 107)
  stroke(violet, 1.6, 197, 100, 202, 100)
  stroke(violet, 1.7, 202, 94, 203, 111)
  c.restore()
  c.fillStyle = '#66442d13'
  c.fillRect(107, 0, 0.64, 150)
  c.fillStyle = '#fffbe877'
  c.fillRect(107.65, 0, 0.75, 150)
}

function attendance(c: Ink) {
  const ink = '#332f32',
    stamp = '#a32019',
    form = '#86573c'
  c.fillStyle = '#ebd5a7'
  c.fillRect(0, 0, 117, 217)
  c.strokeStyle = form
  c.lineWidth = 0.48
  c.strokeRect(9, 7, 99, 202)
  c.fillStyle = '#86573c'
  c.fillRect(9, 7, 99, 21)
  lettering(c, '야 간 근 무 표', 58.5, 18, 10.5, '#faebcc', serif)
  lettering(c, '1998.12.23', 58.5, 39, 9, ink, mono)
  lettering(c, '문 태 경', 59, 56, 12, ink, serif)
  c.fillStyle = form
  for (const y of [46, 66, 117, 128, 145, 176, 199]) c.fillRect(9, y, 99, 0.39)
  for (const x of [12, 105]) {
    for (let y = 32; y < 206; y += 2) c.fillRect(x, y, 0.22, 0.85)
  }
  c.save()
  c.translate(60, 91)
  c.rotate(-0.104)
  c.strokeStyle = stamp
  c.lineWidth = 1.4
  c.strokeRect(-41, -15, 82, 30)
  c.lineWidth = 0.46
  c.strokeRect(-38.8, -12.8, 77.6, 25.6)
  c.fillStyle = stamp
  c.fillRect(-8, -13, 0.5, 26)
  lettering(c, '퇴근', -23, 1, 12.8, stamp, serif)
  lettering(c, '02:12', 15, 1, 13, stamp, mono)
  for (let i = 0; i < 10; i++) {
    c.fillStyle = '#efd9a754'
    c.fillRect(-42 + i, 7 + i * 0.27, 50, 0.38)
  }
  c.restore()
  lettering(c, '전 산 처 리 기 록', 58.5, 123, 5.7, form)
  for (const [i, line] of ['시험 047', '초기화'].entries()) {
    const y = 138 + i * 16
    lettering(c, i ? '02:18' : '02:13', 33, y, 10.2, ink, mono)
    lettering(c, line, 79, y, 10.7, ink)
  }
  c.fillStyle = '#86573c19'
  c.fillRect(10, 161, 97, 14)
  c.fillStyle = form
  c.fillRect(52, 128, 0.27, 48)
  for (let x = 23; x < 94; x += 1.2) {
    const k = Math.sin(x * x)
    c.fillStyle = ink
    c.fillRect(x, 181, k > 0.21 ? 0.83 : 0.31, 11 + (k > 0.8 ? 2 : 0))
  }
  lettering(c, 'S R I T    9 4 - 0 3 1    /    B 3', 58, 204, 4.65, form, mono)
  // Tractor-feed holes and two creases where the receipt was folded.
  for (const x of [4.1, 112.9]) {
    for (let y = 7; y <= 210; y += 12.7) {
      c.fillStyle = '#fff5cf'
      c.beginPath()
      c.arc(x, y + 0.54, 2.03, 0, Math.PI * 2)
      c.fill()
      c.fillStyle = '#694126'
      c.beginPath()
      c.arc(x, y, 2.01, 0, Math.PI * 2)
      c.fill()
      c.save()
      c.globalCompositeOperation = 'destination-out'
      c.beginPath()
      c.arc(x, y + 0.18, 1.83, 0, Math.PI * 2)
      c.fill()
      c.restore()
    }
  }
  for (const y of [69, 160]) {
    c.fillStyle = '#66380722'
    c.fillRect(8, y, 101, 0.84)
    c.fillStyle = '#fff7bb77'
    c.fillRect(8, y + 1, 101, 0.65)
  }
}

function badge(c: Ink) {
  const navy = '#1f4550'
  c.fillStyle = navy
  c.fillRect(0, 0, 116, 15)
  c.fillStyle = '#d2a056'
  c.fillRect(0, 15, 116, 0.94)
  lettering(c, '서림산업기술원', 46, 8, 8.6, '#fbf6dc')
  lettering(c, '사 원 증', 96, 8.4, 6, '#e9c790')
  c.fillStyle = '#f1dfad'
  for (let i = 0; i < 3; i++) c.fillRect(7 + 2.5 * i, 6 - i * 1.3, 1.8, 4 + i * 1.3)
  c.fillStyle = navy
  c.fillRect(6, 20, 39, 39)
  c.fillStyle = '#fff7de'
  c.fillRect(6.4, 20.4, 38.2, 38.2)
  c.fillStyle = '#143c491a'
  for (let y = 21; y < 65; y += 1.1) {
    c.strokeStyle = '#24536515'
    c.lineWidth = 0.26
    c.beginPath()
    for (let i = 45; i <= 116; i++) c.lineTo(i, y + Math.sin(i * 0.3 + y * 0.1) * 1.4)
    c.stroke()
  }
  lettering(c, '문태경', 78, 33, 16.4, '#242c29', serif)
  c.fillStyle = '#283c3a'
  c.fillRect(50, 44, 57, 0.38)
  lettering(c, '설비과 / 시설기사', 79, 53, 6.7, navy)
  c.fillStyle = '#47635f'
  c.fillRect(0, 64, 116, 13)
  lettering(c, 'ID  94-031', 30, 70.5, 7.9, '#f9efda', mono)
  lettering(c, 'SEO RIM    /    B3', 84, 70.5, 4.5, '#f9efda', mono)
  c.strokeStyle = '#a0292388'
  c.lineWidth = 0.54
  c.beginPath()
  c.arc(103, 57, 7.2, 0, Math.PI * 2)
  c.stroke()
  c.strokeRect(98.5, 53, 9, 8)
  lettering(c, '서림', 103, 57.5, 4.1, '#a02923be', serif)
}

function paper(map: T.Texture, roughness = 0.82) {
  return new T.MeshStandardMaterial({
    map,
    roughness,
    emissiveMap: map,
    emissive: 0xffffff,
    emissiveIntensity: 0.14,
    bumpMap: map,
    bumpScale: 0.000022,
  })
}

type Finish = T.MeshStandardMaterial | T.MeshBasicMaterial
function flat(group: T.Group, w: number, h: number, y: number, material: Finish, curl = 0) {
  const geo = new T.PlaneGeometry(w, h, curl ? 20 : 1, curl ? 24 : 1)
  if (curl) {
    const a = geo.attributes.position
    for (let i = 0; i < a.count; i++) {
      const u = (a.getX(i) * 2) / w,
        v = (a.getY(i) * 2) / h
      const rise = u ** 8 * (0.3 + 0.23 * v) + v ** 12 * (0.4 - 0.3 * u) + 0.09 * Math.sin(6 * u + v) ** 2
      a.setZ(i, rise * curl)
    }
    geo.computeVertexNormals()
  }
  const plane = new T.Mesh(geo, material)
  plane.rotation.x = -Math.PI / 2
  plane.position.y = y
  plane.receiveShadow = true
  group.add(plane)
  return plane
}

// Cloth strap bends around the folded postcard. Its two woven edges are
// lighter than the worn, almost black webbing in the centre.
function lanyard(parent: T.Group) {
  const path = new T.CatmullRomCurve3(
    [
      [-151, 4, 70],
      [-162, 4, 66],
      [-170, 3, 49],
      [-169, 2, 28],
      [-165, 2, -3],
      [-168, 2, -44],
      [-172, 2, -85],
      [-161, 2, -111],
      [-130, 2, -121],
      [-93, 2, -120],
      [-69, 2, -110],
      [-67, 1, -99],
      [-78, 1, -97],
      [-115, 1, -108],
      [-144, 1, -100],
      [-164, 1, -83],
      [-166, 1, -13],
      [-157, 1, 56],
      [-150, 3, 70],
    ].map((v) => new T.Vector3(...v)),
  )
  const vertices: number[] = [],
    faces: number[] = [],
    colors: number[] = []
  const tangent = new T.Vector3(),
    pos = new T.Vector3()
  for (let i = 0; i <= 108; i++) {
    path.getPoint(i / 108, pos)
    path.getTangent(i / 108, tangent)
    for (const [j, offset] of [-4.3, -3.7, 0, 3.7, 4.3].entries()) {
      vertices.push(
        pos.x + offset * tangent.z,
        pos.y + (0.47 * Math.sin(i * 0.27) * offset) / 4.3,
        pos.z - offset * tangent.x,
      )
      const shade = (j === 0 || j === 4 ? 1.42 : 0.77) + 0.25 * Math.cos(i * 0.71)
      colors.push(0.031 * shade, 0.064 * shade, 0.091 * shade)
      if (i && j) {
        const k = i * 5 + j
        faces.push(k - 6, k - 5, k, k - 6, k, k - 1)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const weave = painted(128, 32, (ctx) => {
    ctx.fillStyle = '#fcfcfc'
    ctx.fillRect(0, 0, 128, 32)
    ctx.fillStyle = '#a9a9a9'
    for (let y = 0; y < 32; y += 2) {
      for (let x = y % 4; x < 128; x += 4) ctx.fillRect(x, y, 2, 2)
    }
  })
  weave.wrapS = T.RepeatWrapping
  const uv = []
  for (let i = 0; i < vertices.length / 3; i++) uv.push(Math.floor(i / 5) / 6, (i % 5) / 4)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const ribbon = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ map: weave, vertexColors: true, side: T.DoubleSide }),
  )
  parent.add(ribbon)
  const metal = new T.MeshStandardMaterial({ metalness: 0.67, roughness: 0.35, color: 0xafa68f })
  const buckle = new T.Mesh(new RoundedBoxGeometry(14, 3.4, 9, 2, 1.1), metal)
  buckle.position.set(-154, 4.4, 70.8)
  buckle.rotation.y = -0.16
  parent.add(buckle)
  const rivet = new T.Mesh(new T.CylinderGeometry(2.25, 2.6, 0.85, 20), metal)
  rivet.position.set(-152, 6.48, 71)
  parent.add(rivet)
}

export function createEvidence() {
  const root = new T.Group()
  const stack = new T.Group()
  root.add(stack)
  stack.scale.setScalar(0.001)
  const occlusion = painted(256, 256, (c) => {
    c.fillStyle = '#100b06'
    c.shadowBlur = 12
    c.shadowColor = 'black'
    c.fillRect(11, 11, 234, 234)
  })
  const shadow = new T.MeshBasicMaterial({ map: occlusion, transparent: true, depthWrite: false, opacity: 0.62 })
  function sheet(name: string, x: number, z: number, a: number, w: number, h: number, level: number) {
    const group = new T.Group()
    group.name = name
    group.position.set(x, level, z)
    group.rotation.y = a
    stack.add(group)
    flat(group, w * 1.11, h * 1.11, -0.06, shadow).position.z = 0.95
    return group
  }
  const note = sheet('은서', -47, -24, 0.1, 217, 150, 0.12)
  flat(note, 217, 150, 0.1, paper(print(217, 150, postcard, true)), 0.94)
  const roll = sheet('야간 근무표', 108, 6, -0.048, 117, 217, 1.36)
  const stock = paper(print(117, 217, attendance))
  stock.alphaTest = 0.55
  flat(roll, 117, 217, 0.1, stock, 2.6)
  const sleeve = sheet('사원증', -93, 78, -0.122, 119, 80, 1.53)
  const shell = new T.Mesh(
    new RoundedBoxGeometry(119, 2.6, 80, 3, 1.2),
    new T.MeshStandardMaterial({
      color: 0x8d927e,
      roughness: 0.33,
      metalness: 0.14,
    }),
  )
  shell.position.y = 1.3
  sleeve.add(shell)
  flat(sleeve, 116, 77, 2.7, paper(print(116, 77, badge), 0.49))
  const portrait = new T.TextureLoader().load('/games/one-more/id.webp')
  portrait.colorSpace = T.SRGBColorSpace
  portrait.anisotropy = 4
  const photo = flat(sleeve, 36.4, 36.4, 2.81, paper(portrait, 0.43))
  photo.position.x = -32.5
  photo.position.z = 1
  lanyard(stack)
  return {
    root,
    dispose() {
      const textures = new Set<T.Texture>()
      const finishes = new Set<Finish>()
      root.traverse((item) => {
        if (!(item instanceof T.Mesh)) return
        item.geometry.dispose()
        const m: Finish = item.material
        if (m.map) textures.add(m.map)
        finishes.add(m)
      })
      textures.forEach((t) => t.dispose())
      finishes.forEach((m) => m.dispose())
      root.removeFromParent()
    },
  }
}
