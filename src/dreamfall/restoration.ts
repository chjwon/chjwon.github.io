import { Art, ease } from './cinema-art'

export const restorationDuration = 4.8

// A line from the courier's notebook between the last puzzle and the next shot.
const captions = [
  ['벽 너머에도 길이 있었다.', 'The route went on, beyond the wall.'],
  ['별관이 바로 서자 바다가 보였다.', 'The annex turned upright. Beyond it, the sea.'],
  ['다리 끝에 엽서 한 장이 놓여 있었다.', 'A postcard lay at the far end of the bridge.'],
  ['엽서 속 길이 내 발밑까지 이어졌다.', 'The road on the card ran right to my feet.'],
  ['분류실에 다시 불이 들어왔다.', 'The sorting room lit up again.'],
  ['드디어 반송함을 빠져나왔다.', 'At last, the letter was free.'],
  ['승강기가 멈춘 층에서 집 냄새가 났다.', 'The lift stopped. It smelled like home.'],
  ['셔터 너머로 낯익은 지붕들이 보였다.', 'Beyond the shutters, roofs I knew by heart.'],
  ['이제 손을 뻗으면 저 창에 닿는다.', 'I could reach out and touch that window.'],
  ['이번엔 내가 편지가 될 차례다.', 'This time, I’ll be the letter.'],
]

const ink = '#0c2637',
  deep = '#071925',
  gold = '#ffca72',
  paper = '#fff0cc'
type Point = [number, number]
type Project = (x: number, y: number, z: number) => Point
const noise = (n: number) => (1 + Math.sin(n * 27.89 + Math.cos(45.12 * n))) / 2

// The far shore sits behind two rows of rooflines. Their different rates of
// travel keep the horizon stationary as the camera cranes over the new road.
function harbor(a: Art, stage: number, pan: number) {
  const last = stage === 10
  a.at(stage === 10 ? 190 : stage === 6 ? -90 : 0, -88, 1.16, 0, () => a.city(36 * pan, 0, true))
  a.box(
    -1800,
    -1500,
    3600,
    3000,
    a.gradient(-310, 280, [
      [0, last ? '#fff7da00' : '#0d355aba'],
      [
        0.36,
        [
          '#e952291a',
          '#37427563',
          '#b9745724',
          '#ffdb7960',
          '#12546858',
          '#2d356062',
          '#32467352',
          '#12546842',
          '#ffc88040',
          '#fff39f30',
        ][stage - 1],
      ],
      [0.68, '#21445f73'],
      [1, '#0a2438c2'],
    ]),
  )
  if (last) return
  for (let layer = 0; layer < 2; layer++) {
    const tone = layer ? '#183749' : '#4a6575'
    const spacing = layer ? 135 : 79
    for (let j = -11; j <= 11; j++) {
      const x = j * spacing - (layer ? 103 : 46) * pan
      if (Math.abs(x) > 1100) continue
      const seed = 43 * stage + j + layer * 113
      const upside = layer && Math.abs(j) > 2 && j % 3 === 0
      const y = upside
        ? -90 - noise(seed) * 110
        : (layer ? 230 : 115) - noise(seed) * Math.min(305, Math.abs(x) * 0.6)
      const w = spacing * (0.64 + 0.32 * noise(seed + 15))
      a.at(x, y, 1, upside ? Math.PI : 0, () => {
        a.box(-w / 2, 0, w, 1190, tone)
        a.box(-w / 2, 0, w * 0.28, 1190, '#0822365e')
        a.box(-w / 2 - 2, 0, w + 4, 2, '#fed698aa')
        a.box(-w * 0.31, -13, w * 0.37, 13, tone)
        a.box(-w / 4, -47, 2, 36, tone)
        a.box(-w / 4 - 9, -39, 20, 1.5, tone)
        for (let i = 0; i < 32; i++) {
          const lit = noise(31 * seed + i) < 0.14
          a.box(
            w * (-0.13 + (i % 4) * 0.15),
            11 + Math.floor(i / 4) * 19,
            w * 0.091,
            8,
            lit ? '#ffd17f' : '#0a203757',
          )
        }
      })
    }
  }
  a.box(
    -1600,
    -340,
    3200,
    1420,
    a.gradient(-340, 280, [
      [0, '#517c9400'],
      [0.55, '#fdc49621'],
      [1, '#11283bc2'],
    ]),
  )
  if (stage === 2) {
    const x = -246 - 86 * pan
    const beam = -106 + 108 * Math.cos(a.drift * 1.05)
    a.path('#fff6a873', 0, x, -116, 950, beam - 196, 950, beam + 145)
    a.path(ink, 0, x - 50, 490, x - 16, -98, x + 16, -98, x + 50, 490)
    a.path('#f0b88a', 0, x - 19, -44, x + 19, -44, x + 21, -11, x - 21, -11)
    a.box(x - 25, -101, 50, 6, ink)
    a.box(x - 14, -129, 28, 28, paper)
    a.path(ink, 0, x - 22, -129, x, -151, x + 22, -129)
    a.glow(x, -116, 93, '#ffe995db')
  }
}

// The landmark anchors the high end of the causeway. Its light comes on
// only when the envelope reaches the far landing.
function destination(a: Art, stage: number, light: number) {
  const home = stage === 9
  const lift = stage === 7
  const terminal = stage === 10
  const annex = stage === 1 || stage === 2
  if (terminal) {
    a.glow(0, -74, 235, '#ffe9acbd')
    a.star(0, -74, 65, '#bb7830')
    a.star(0, -74, 54, '#fff6cb')
    return
  }
  // Mast, water tank, and a row of clerestory windows.
  a.path('#122c42', 0, 92, -145, 154, -166, 154, 1060, 92, 1060)
  a.box(-92, -145, 184, 1200, home ? '#724b46' : '#204454')
  a.path('#567687', 0, -96, -147, -34, -169, 159, -169, 96, -147)
  a.box(-48, -187, 46, 36, ink)
  a.box(-47, -186, 8, 34, '#3a6677')
  a.path(ink, 3, -24, -187, -24, -225)
  a.circle(-24, -225, 3, '#ff8058')
  a.box(-96, -147, 192, 6, '#f8c587')
  for (let j = 0; j < 22; j++) {
    const y = -129 + j * 44
    a.box(-92, y + 25, 183, 6, '#0a213769')
    for (let k = 0; k < 6; k++) {
      const lit = noise(j * 6 + k + stage * 45) < 0.09 + light * 0.42
      a.box(-82 + 28 * k, y, 22, 22, lit ? '#f8bd72' : '#102838')
    }
  }
  a.box(-69, -97, 138, 100, '#c19865')
  a.box(-64, -92, 128, 92, deep)
  a.box(-66, -137, 132, 34, home ? '#724b46' : '#204454')
  if (home) {
    a.box(-58, -86, 116, 81, '#f99951')
    a.box(-56, -83, 99, 78, '#ffc982')
    a.path('#6f493a', 2, 23, -87, 23, -43)
    a.whale(23, -42, 0.32, true)
    a.star(-20, -49, 19, paper)
    a.box(-95, 0, 189, 9, '#382b30')
    a.text('17', 0, -117, 24, gold, 60, 'Georgia')
  } else if (stage === 4 || stage === 5) {
    a.seal(0, -49, 1.25, gold)
    a.text(a.l('분 류 실', 'SORTING'), 0, -118, 16, paper, 104)
  } else if (stage === 6 || lift) {
    a.box(-55, -86, 110, 86, '#f2cb92')
    a.whale(0, -42, 0.76)
    if (lift) {
      for (const x of [-1, 1]) a.box(63 * x, -90, -x * (1 - light) * 61, 90, '#365766')
      a.text('↑   17', 0, -118, 19, gold, 128, 'monospace')
      for (const x of [-76, 76]) {
        a.box(x, -1250, 4, 1250, ink)
        a.box(x, -1250, 1, 1250, gold)
      }
    }
  } else if (annex) {
    a.text(a.l('별 관', 'ANNEX'), 0, -49, 20, gold, 98)
  } else {
    a.text(a.l('수 평 동', 'SUPYEONG'), 0, -118, 19, paper, 116)
    a.text('1 9 9 7', 0, -59, 15, gold, 105, 'Georgia')
  }
  if (light) {
    a.c.save()
    a.c.globalAlpha = light
    a.glow(0, home ? -9 : -47, 142, home ? '#ffbd5360' : '#ffc15ca8')
    a.c.restore()
  }
}

// Project each moving deck in its own frame, including its underside. The
// seven sections settle at regular intervals between 1.15 s and 2.7 s.
function section(a: Art, stage: number, project: Project, i: number, travel: number) {
  const fixed = i < 0 || i > 6
  const z = (i - 3) * 100
  const sign = i % 2 ? -1 : 1
  const order = stage === 3 ? Math.min(i, 6 - i) / 3 : i / 6
  const end = 1.15 + 1.55 * order
  const gap = fixed ? 0 : 1 - ease(a.t, end - 0.87, end)
  const tube = stage === 5 || stage === 6
  const roof = stage === 7 || stage === 8 || stage === 9
  const card = stage === 4 || stage === 10
  const bright = travel >= z - 50
  // The same mechanism just operated by the player moves the street.
  const dx = gap * (tube ? sign * 166 : stage === 8 ? sign * 122 : 0)
  const dy = gap * (stage === 7 ? 280 - i * 27 : stage === 9 ? 42 : stage === 3 ? 132 : sign * 97)
  const roll = gap * (stage <= 2 ? Math.PI / 2 : stage === 9 ? 1.16 : 0) * sign
  const pitch = gap * (card ? 1.41 : stage === 3 ? 0.44 : 0) * sign
  const c = Math.cos(roll),
    s = Math.sin(roll),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const p: Project = (x, y, d) => {
    const up = y * cp - d * sp
    return project(dx + x * c - up * s, dy + up * c + x * s, z + d * cp + y * sp)
  }
  const depth = card ? 6 : roof ? 36 + 1164 * (1 - ease(Math.abs(roll), 0, 0.18)) : 32
  const top = card ? '#e9cf99' : stage === 6 ? '#984a43' : roof ? '#426476' : '#366573'
  const side = card ? '#966445' : '#152d40'
  const drawFace = (color: string, a0: Point, a1: Point, a2: Point, a3: Point) => {
    const d = (a1[0] - a0[0]) * (a2[1] - a0[1]) - (a1[1] - a0[1]) * (a2[0] - a0[0])
    if (d > 0) a.path(color, 0, ...a0, ...a1, ...a2, ...a3)
    return d > 0
  }
  const nw = p(-62, 0, 50),
    ne = p(62, 0, 50),
    se = p(62, 0, -50),
    sw = p(-62, 0, -50)
  const b = (x: number, d: number) => p(x, depth, d)
  drawFace(ink, b(-62, -50), b(62, -50), b(62, 50), b(-62, 50))
  drawFace(side, ne, nw, b(-62, 50), b(62, 50))
  drawFace(side, sw, se, b(62, -50), b(-62, -50))
  drawFace(side, nw, sw, b(-62, -50), b(-62, 50))
  if (drawFace(ink, se, ne, b(62, 50), b(62, -50))) {
    a.path(bright ? gold : '#5a7a84', 2, ...p(62, 4, -50), ...p(62, 4, 50))
    if (depth > 100) {
      for (let j = 0; j < 10 && j * 34 + 34 < depth; j++) {
        const y = 19 + j * 34
        for (let k = 0; k < 4; k++) {
          const d = 30 - k * 22
          const lit = noise(i * 224 + j * 4 + k) < 0.07 + 0.38 * Number(bright)
          a.path(
            lit ? '#ffd181' : '#264659',
            0,
            ...p(62, y, d),
            ...p(62, y, d + 14),
            ...p(62, y + 15, d + 14),
            ...p(62, y + 15, d),
          )
        }
      }
    }
  }
  if (!drawFace(top, nw, ne, se, sw)) return
  a.path(card ? '#ffedbb' : '#a0b6ad', 1.8, ...sw, ...nw, ...ne, ...se)
  a.path(ink, 1.45, ...sw, ...se)
  for (const side of [-1, 1]) {
    const x = side * 51
    a.path(bright ? '#ffe693' : card ? '#a75f41' : '#609193', 3, ...p(x, 0, -50), ...p(x, 0, 50))
    if (card) {
      for (let j = -43; j <= 45; j += 14) a.circle(...p(side * 60, 0, j), 2.4, ink)
    } else {
      for (const d of [-42, 8]) {
        a.path(ink, 3, ...p(x, 0, d), ...p(x, -17, d))
      }
      a.path(bright ? gold : '#284454', 2.5, ...p(x, -17, -50), ...p(x, -17, 50))
    }
  }
  if (tube) {
    a.path('#82c4d28a', 0, ...p(-23, -24, 50), ...p(23, -24, 50), ...p(23, -24, -50), ...p(-23, -24, -50))
    a.path('#dcffffae', 4, ...p(-17, -24, 50), ...p(-17, -24, -50))
    a.path('#d7a45f', 5, ...p(-22, -24, -44), ...p(23, -24, -44))
  } else if (card) {
    a.path('#9f6546', 1.6, ...p(-50, 0, -48), ...p(0, 0, 10), ...p(50, 0, -48))
  } else {
    for (let d = -40; d < 50; d += 30) a.path(bright ? paper : '#a3c9b5', 4, ...p(0, 0, d), ...p(0, 0, d + 12))
  }
  if (fixed || a.reduced) return
  const flash = 1 - ease(Math.abs(a.t - end), 0, 0.38)
  if (flash) {
    a.c.save()
    a.c.globalAlpha = flash
    a.path(paper, 3, ...sw, ...se)
    a.glow(...p(0, 0, -50), 95, '#ffcf75bc')
    a.c.restore()
  }
}

// The central hangers tighten over the last pair of locks. Paint the two
// cables separately so the near one passes in front of the moving deck.
function suspension(a: Art, project: Project, x: number, settled: number) {
  const color = x > 0 ? ink : '#355264'
  const yy = (z: number) => -161 + (1 - (z / 264) ** 2) * (156 - 34 * settled)
  const cable: number[] = []
  for (let z = -264; z <= 264; z += 11) {
    cable.push(...project(x, yy(z), z))
    if (z % 44 === 0) a.path(color, 1.8, ...project(x, yy(z), z), ...project(x, -3 + 63 * (1 - settled), z))
  }
  a.path(color, 4, ...cable)
  for (const z of [-264, 264]) {
    a.path(color, 10, ...project(x, 1200, z), ...project(x, -173, z))
    a.path('#ffda81', 1.5, ...project(x, -166, z), ...project(x, 34, z))
    a.circle(...project(x, -177, z), 3.5, '#ffa65f')
  }
}

function street(a: Art, stage: number) {
  const pan = a.reduced ? 0 : ease(a.t, 0, restorationDuration) - 0.5
  const settled = ease(a.t, 1.4, 2.7)
  const light = ease(a.t, 3.45, 3.87)
  const reverse = stage === 2 || stage === 5 || stage === 7
  if (reverse) a.c.scale(-1, 1)
  harbor(a, stage, pan)
  const angle = [0.77, 0.55, 1.11, 0.51, 0.92, 0.7, 0.65, 1, 0.43, 0.3][stage - 1]
  const yaw = (a.wide ? angle : Math.min(0.83, angle)) - 0.31 * pan
  const elevation = 0.43 - pan * 0.13
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    cp = Math.cos(elevation),
    sp = Math.sin(elevation)
  const project: Project = (x, y, z) => {
    const into = z * c - x * s
    const k = 1130 / (1130 + into * cp + y * sp)
    return [35 - 40 * pan + k * (x * c + z * s), 32 + k * (y * cp - into * sp)]
  }
  const travel = -435 + 812 * ease(a.t, 1.75, 3.9)
  const [tx, ty] = project(0, 0, 429)
  const tilt = stage === 1 ? -0.48 : stage === 2 ? -1.33 * (1 - settled) : 0
  a.at(tx, ty, 0.73, tilt, () => {
    if (reverse) a.c.scale(-1, 1)
    destination(a, stage, light)
  })
  if (stage === 3) suspension(a, project, -61, settled)
  for (let i = 7; i >= -2; i--) section(a, stage, project, i, travel)
  if (stage === 5) {
    for (const j of [-1, 0, 1]) {
      const rise = 1 - ease(a.t, 1 + 0.35 * j, 2 + 0.35 * j)
      const [x, y] = project(0, -480 + rise * 403, j * 210)
      a.at(x, y, 0.85 - j * 0.13, 0.07 * Math.sin(a.drift * 3 + j), () => {
        a.box(-3, -1300, 6, 1274, ink)
        a.path('#e3b064', 0, -41, -32, -16, -57, 16, -57, 41, -32, 41, 57, -41, 57)
        a.circle(0, -44, 5, ink)
        a.box(-37, -32, 74, 85, ink)
        a.seal(0, 10, 1, gold)
      })
    }
  }
  if (stage !== 10) {
    const envelope = project(0, -36 + light * 18, travel)
    a.glow(...envelope, 86, stage === 9 ? '#ffaf3c59' : '#ffaf3cce')
    const flip = stage === 6 ? Math.cos(Math.PI * ease(a.t, 2.34, 2.99)) : 1
    a.at(...envelope, 0.123 - 0.045 * ease(a.t, 1.75, 3.9), -0.13 + 0.08 * Math.sin(a.drift * 4), () => {
      a.c.scale(1, Math.max(0.015, Math.abs(flip)))
      a.letter(0, 0, 1, 0, stage >= 7 || flip < 0 ? 'whale' : 'back')
    })
  } else {
    a.glow(tx, ty - 63, 212 + 400 * light, '#fff1ba71')
    for (let i = 0; i < 20; i++) {
      const progress = ease(a.t, 1.2 + noise(33 + i), 4.1 + noise(i))
      const point = project((1 - progress) * (noise(i) * 440 - 220), -20 - progress * 53, -355 + 770 * progress)
      a.star(...point, 6 - progress * 4, '#fff5bc')
    }
  }
  if (stage === 3) suspension(a, project, 61, settled)
  if (stage < 9) a.rain(125)
  a.motes()
}

export function drawRestoration(
  c: CanvasRenderingContext2D,
  stage: number,
  elapsed: number,
  ko: boolean,
  reduced: boolean,
) {
  const { width: w, height: h } = c.canvas
  const caption = captions[stage - 1]
  if (!w || !h || !caption) return
  const a = new Art(c, ko, reduced ? 4 : elapsed, reduced)
  const unit = Math.min(w / 760, h / 600)
  c.save()
  c.resetTransform()
  c.globalAlpha = 1
  c.lineJoin = 'round'
  c.lineCap = 'round'
  a.box(0, 0, w, h, deep)
  a.at(w / 2, h / 2, unit, 0, () => street(a, stage))
  if (stage === 4) {
    const border = unit * 18
    for (const x of [0, w]) {
      a.box(x - border, 0, border * 2, h, paper)
      for (let y = 0; y < h; y += border * 1.4) a.circle(x, y, border * 0.42, ink)
    }
    a.at(w * 0.15, h * 0.23, unit, -0.28, () => {
      a.box(-55, -62, 110, 124, paper, 4)
      a.box(-49, -56, 98, 112, '#bd5b40')
      a.seal(0, 0, 1.46, gold)
      for (let j = -1; j <= 1; j++) a.path('#7e4029', 3, 44, j * 10, 116, j * 10)
    })
  } else if (stage === 8) {
    const edge = h * (0.78 - ease(a.t, 0, 1.13))
    for (let y = edge; y > 0; y -= unit * 35) {
      a.box(0, y - unit * 36, w, unit * 36, '#254255')
      a.box(0, y - unit * 7, w, unit * 7, '#112b38')
      a.box(0, y - unit * 5, w, unit * 2, '#48616b')
    }
    a.box(0, edge, w, 7 * unit, deep)
  }
  const edge = c.createRadialGradient(w / 2, h * 0.45, unit * 122, w / 2, h * 0.45, Math.max(w, h) * 0.64)
  edge.addColorStop(0, '#04152700')
  edge.addColorStop(1, '#020b1ada')
  a.box(0, 0, w, h, edge)
  a.box(
    0,
    0.63 * h,
    w,
    h * 0.37,
    a.gradient(0.63 * h, h, [
      [0, '#02132300'],
      [0.58, '#031522e8'],
      [1, deep],
    ]),
  )
  const bar = Math.min(h * 0.054, w * 0.065)
  a.box(0, 0, w, bar, '#050e17')
  a.box(0, h - bar, w, bar, '#050e17')
  c.globalAlpha = ease(elapsed, 1.17, 1.52)
  const y = h * 0.849,
    size = Math.min(h * 0.042, w * (ko ? 0.042 : 0.036))
  a.text(caption[ko ? 0 : 1], w / 2, y, size, paper, w * 0.88, '"AppleMyungjo", "Batang", Georgia, serif', 500)
  c.globalAlpha = 1 - ease(Math.min(elapsed, restorationDuration - elapsed), 0, 0.35)
  a.box(0, 0, w, h, deep)
  c.restore()
}
