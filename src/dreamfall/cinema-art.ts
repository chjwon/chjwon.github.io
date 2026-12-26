// All illustrations share a 760 × 600 safe area. Extra space reveals the
// surrounding landscape, including the sea below and inverted roofs above.
type Paint = string | CanvasGradient
type Stops = [number, string][]
const paper = '#f9e9c9',
  ink = '#163543',
  teal = '#276574',
  brass = '#d69d57'
const tau = 2 * Math.PI
const fract = (n: number) => n - Math.floor(n)
const noise = (n: number) => fract(Math.sin(n * 245.71 + 87.1) * 3253.67)
export function ease(t: number, from: number, to: number) {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)))
  return x * x * (3 - 2 * x)
}

export class Art {
  constructor(
    public c: CanvasRenderingContext2D,
    public ko: boolean,
    public t: number,
    public reduced: boolean,
  ) {}

  get drift() {
    return this.reduced ? 0 : this.t
  }
  get wide() {
    return this.c.canvas.width > this.c.canvas.height * 1.4
  }
  get portrait() {
    return this.c.canvas.width < this.c.canvas.height
  }
  l(k: string, e: string) {
    return this.ko ? k : e
  }

  at(x: number, y: number, scale: number, angle: number, paint: () => void) {
    const c = this.c
    c.save()
    c.translate(x, y)
    c.scale(scale, scale)
    if (angle) c.rotate(angle)
    paint()
    c.restore()
  }
  box(x: number, y: number, w: number, h: number, color: Paint, round = 0) {
    const c = this.c
    c.fillStyle = color
    if (round && c.roundRect) {
      c.beginPath()
      c.roundRect(x, y, w, h, round)
      c.fill()
    } else c.fillRect(x, y, w, h)
  }
  gradient(a: number, b: number, stops: Stops, horizontal = false) {
    const g = horizontal ? this.c.createLinearGradient(a, 0, b, 0) : this.c.createLinearGradient(0, a, 0, b)
    for (const [pos, fill] of stops) g.addColorStop(pos, fill)
    return g
  }
  circle(x: number, y: number, r: number, color: Paint) {
    const c = this.c
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    c.fillStyle = color
    c.fill()
  }
  glow(x: number, y: number, r: number, color: string) {
    const g = this.c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    this.box(x - r, y - r, r * 2, r * 2, g)
  }
  path(color: Paint, width: number, ...points: number[]) {
    const c = this.c
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    if (width) {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    } else {
      c.fillStyle = color
      c.fill()
    }
  }
  text(str: string, x: number, y: number, size: number, color: Paint, max = 1500, family = 'sans-serif', weight = 600) {
    const c = this.c
    c.font = weight + ' ' + size + 'px ' + family
    c.fillStyle = color
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, x, y, max)
  }
  star(x: number, y: number, r: number, color: Paint) {
    const pts: number[] = []
    for (let i = 0; i < 10; i++) {
      const d = i % 2 ? r * 0.43 : r
      pts.push(x + d * Math.sin((i * tau) / 10), y - d * Math.cos((i * tau) / 10))
    }
    this.path(color, 0, ...pts)
  }
  // The same whale appears in three forms: on the envelope, on the lift,
  // and as a folded-paper mobile above the child's sill.
  whale(x: number, y: number, s: number, folded = false) {
    this.at(x, y, s, Math.sin(this.drift * 1.4) * (folded ? 0.075 : 0), () => {
      if (folded) {
        this.path('#eafae9', 0, -55, 2, -29, -26, 12, -16, 39, 0, -10, 29)
        this.path('#96c4cd', 0, -55, 2, 39, 0, 64, -24, 48, 12, -10, 29)
        this.path('#427796', 0, -55, 2, 7, -3, -10, 29)
        this.path('#6e9daf', 0, -29, -26, 7, -3, -55, 2)
        this.path('#e3f3e6', 0, 7, -3, 28, 35, -11, 13)
        this.path('#73aaba', 0, 41, 4, 36, -24, 54, -6)
      } else {
        const c = this.c
        c.beginPath()
        c.moveTo(-56, 3)
        c.bezierCurveTo(-54, -67, 22, 6, 41, 0)
        c.lineTo(34, -20)
        c.lineTo(49, -14)
        c.lineTo(64, -26)
        c.bezierCurveTo(60, 38, -52, 40, -56, 3)
        c.strokeStyle = teal
        c.lineWidth = 4
        c.stroke()
        this.path(teal, 3, 8, 3, 15, 23, -7, 11)
        this.path(teal, 3, -55, 7, -46, 13, -32, 10)
        this.path(teal, 3, -25, -26, -30, -44, -37, -43)
        this.path(teal, 3, -24, -26, -16, -40, -11, -38)
      }
      this.circle(-38, 1, 3.5, ink)
    })
  }
  rain(drops = 115) {
    const c = this.c
    c.beginPath()
    for (let i = 0; i < drops; i++) {
      const y = fract(noise(i) + this.drift * (0.33 + noise(i + 100) * 0.39)) * 1560 - 780
      const x = noise(i + 200) * 1920 - 960 - 0.14 * y
      c.moveTo(x, y)
      c.lineTo(x + 2, y - 14)
    }
    c.lineWidth = 1
    c.strokeStyle = '#e5f2ff55'
    c.stroke()
  }
  motes() {
    for (let i = 0; i < 96; i++) {
      const x = (noise(i + 181) - 0.5) * 1410 + Math.sin(this.drift * 0.7 + i) * 9
      const y = fract(noise(i) - this.drift * 0.022) * 886 - 443
      this.circle(x, y, 0.5 + noise(i + 63) * 1.3, '#fff6d579')
    }
  }
  private block(x: number, y: number, width: number, h: number, wall: string, seed: number) {
    const shadow = '#152b4440'
    this.box(x, y, width, h, wall)
    this.box(x + width * 0.75, y, width * 0.25, h, shadow)
    this.box(x, y, width, 2, '#ffd49b6b')
    this.box(x - 2, y + 2, width + 4, 4, shadow)
    this.box(x + width * 0.12, y - 12, width * 0.38, 12, wall)
    this.box(x + width * 0.33, y - 12, width * 0.17, 12, shadow)
    const mast = x + width * 0.25
    this.box(mast, y - 31, 1.5, 20, wall)
    this.box(mast - 6, y - 27, 17, 1.5, wall)
    for (let j = 0; j < Math.min(10, Math.floor(h / 23)); j++) {
      const level = y + j * 22 + 13
      this.box(x, level + 10, width * 0.73, 2, shadow)
      for (let i = 0; i < 3; i++) {
        const lit = noise(seed + j * 5 + i)
        this.box(
          x + width * (0.09 + i * 0.22),
          level,
          width * 0.13,
          8,
          lit < 0.12 ? '#ffd391' : lit < 0.23 ? '#e49d7477' : shadow,
        )
      }
    }
  }
  city(pan: number, light = 1, vacant = false) {
    const c = this.c
    // The final push-in only sees a single window. Avoid drawing entire
    // streets beyond the frame, particularly on portrait screens.
    const view = c.getTransform()
    const pad = (Math.abs(view.c) * c.canvas.height) / view.d + 10
    const left = (-view.e - pad) / view.a
    const right = (c.canvas.width - view.e + pad) / view.a
    const air = vacant
      ? this.gradient(-470, 90, [
          [0, '#5293b0'],
          [0.58, '#f5c49f'],
          [1, '#ffe7ab'],
        ])
      : this.gradient(-420, 85, [
          [0, '#143449'],
          [0.55, '#68899a'],
          [0.86, '#edaa89'],
          [1, '#ffe2a0'],
        ])
    this.box(-1700, -1500, 3400, 1600, air)
    const sun = -118 - pan * 0.03
    this.glow(sun, -26, 300, '#ffb46bc4')
    this.circle(sun, -26, 48, '#ffebbc')
    this.glow(sun, -26, 72, '#fff4baba')
    for (let i = 0; i < 18; i++) {
      const x = (noise(142 + i) - 0.5) * 1540 + this.drift * 1.8
      const y = noise(341 + i) * 210 - 218
      this.path('#e3c6b426', 0, x - 144, y, x + 23, y - 10, x + 165, y)
    }
    for (let j = 0; j < 2; j++) {
      const peaks = [-1400, 130]
      for (let i = -18; i <= 18; i++) peaks.push(i * 76 - pan * 0.11, 69 - noise(i * 7 + j) * 61 + j * 18)
      this.path(j ? '#787d8a' : '#b29790', 0, ...peaks, 1400, 130)
    }
    this.box(
      -1400,
      86,
      2800,
      1300,
      this.gradient(86, 330, [
        [0, '#d8af9c'],
        [0.45, '#588597'],
        [1, '#19384c'],
      ]),
    )
    for (let i = 0; i < 95; i++) {
      const y = noise(i) * 200
      const x = sun + (noise(i + 800) - 0.5) * (90 + y * 0.8)
      this.box(x + Math.sin(i + this.drift * 2) * 4, 88 + y, 6 + noise(i + 420) * 20, 1.8, '#ffdf9f90')
    }
    for (let i = -13; i < 14; i++) {
      if (Math.abs(i + 1.5) < 2) continue
      const x = i * 74 - pan * 0.15
      if (x + 68 < left || x - 2 > right) continue
      const h = noise(34 + i) * 84
      this.block(x, 66 - h, 66, h + 37, '#687687', 300 + i * 35)
    }
    if (!vacant) {
      // Foreground houses grow down from a second street in the sky.
      for (let i = -10; i <= 10; i++) {
        const x = i * 114 - pan * 0.35
        if (x + 112 < left || x - 109 > right) continue
        const h = 85 + 239 * noise(237 + i) + (Math.abs(i) > 3 ? 130 : 0)
        if (Math.abs(i + 1) > 1) this.block(x, 191 - h, 109, h + 340, '#344f65', i * 71)
        this.at(x, -211 + noise(44 + i) * 61, 1, Math.PI, () => this.block(0, 0, 106, 520, '#263e54', i * 31))
      }
      this.box(
        -1400,
        -88,
        2800,
        600,
        this.gradient(-88, 265, [
          [0, '#e7bd9500'],
          [0.56, '#ddb3a327'],
          [1, '#0e2b4b89'],
        ]),
      )
      this.at(112 - pan * 0.72, -28, 1, 0, () => {
        this.block(-79, -79, 225, 810, '#273f53', 127)
        this.box(-46, -145, 24, 71, ink)
        this.box(-50, -145, 32, 3, '#0d2836')
        this.box(-34, -184, 2, 44, ink)
        this.circle(-33, -184, 2.4, '#ff8048')
        this.box(-51, -34, 101, 75, '#132938')
        this.box(-45, -28, 89, 61, '#32566b')
        if (light > 0) {
          c.save()
          c.globalAlpha = light
          this.glow(0, 0, 174, '#ff833c99')
          this.box(
            -45,
            -28,
            89,
            61,
            this.gradient(-28, 33, [
              [0, '#f99c47'],
              [1, '#ffe2a2'],
            ]),
          )
          this.box(-39, -28, 4, 61, '#d0652e99')
          this.box(28, -28, 13, 61, '#e87f4488')
          this.path('#613526', 1.2, 14, -28, 14, 16)
          this.whale(14, 12, 0.23, true)
          this.star(-13, -3, 14, '#fff6c7')
          this.glow(-13, -3, 32, '#ffeb8988')
          c.restore()
        }
        this.box(-58, 35, 116, 8, '#0c2e41')
        this.box(-57, 34, 114, 2, '#bd9d89')
      })
    }
    this.at(-pan, 0, 1, 0, () => {
      const pole = this.wide ? -402 : -301
      this.box(pole, -260, 13, 1000, '#132c3b')
      for (let i = 0; i < 3; i++) {
        const y = -241 + i * 38
        this.box(pole - 25, y, 66, 5, '#152e41')
        c.beginPath()
        c.moveTo(pole, y)
        c.quadraticCurveTo(-60, -135 + i * 59, 745, -290 + i * 40)
        c.lineWidth = 2
        c.strokeStyle = '#132c3b'
        c.stroke()
        this.path('#132c3b', 2, pole, y, -1240, y + i * 31)
      }
    })
    if (!vacant) this.rain(190)
  }

  table() {
    this.box(
      -1800,
      -1700,
      3600,
      3500,
      this.gradient(-260, 250, [
        [0, '#132c34'],
        [0.6, '#38616a'],
        [1, '#0e2833'],
      ]),
    )
    this.glow(-170, -155, 570, '#ffc58444')
    for (let i = -10; i < 10; i++) {
      this.box(-1700, i * 114, 3400, 4, '#0a243178')
      this.box(-1700, i * 114 + 3, 3400, 1, '#fbe3c719')
      for (let j = 1; j < 28; j++) {
        const k = i * 31 + j
        this.box(-1000 + noise(k) * 1550, i * 114 + 2 + j * 4, noise(k + 85) * 620, 0.9, '#dfa88816')
      }
    }
    this.box(-860, -430, 534, 900, '#1123314d', 12)
    this.box(-855, -440, 522, 900, '#102a34', 12)
    this.box(-855, -431, 510, 880, '#163a44', 8)
    for (let i = 0; i < 15; i++) this.box(-419, -404 + i * 55, 49, 29, '#081d26', 6)
    this.box(338, -450, 95, 900, ink)
    this.box(338, -450, 4, 900, '#9a876a')
    for (let i = 0; i < 28; i++) {
      this.box(
        352,
        -422 + i * 30,
        63,
        23,
        this.gradient(-422 + i * 30, -399 + i * 30, [
          [0, '#0c2730'],
          [0.25, '#879392'],
          [1, '#203949'],
        ]),
        6,
      )
    }
  }
  seal(x: number, y: number, s: number, color: string) {
    this.at(x, y, s, 0, () => {
      for (let j = 0; j < 28; j++) {
        const a = (j * tau) / 28
        this.path(color, 2.5, 24 * Math.cos(a), 24 * Math.sin(a), 28 * Math.cos(a), 28 * Math.sin(a))
      }
      this.circle(0, 0, 21, color)
      this.star(0, 0, 15, '#744131')
    })
  }
  letter(x: number, y: number, s: number, angle: number, face: 'front' | 'back' | 'whale' | 'reply' = 'back') {
    this.at(x, y, s, angle, () => {
      this.box(-277, -128, 566, 303, '#000c1955', 5)
      this.box(
        -280,
        -150,
        560,
        300,
        this.gradient(-150, 150, [
          [0, '#fff7de'],
          [1, '#eace99'],
        ]),
        4,
      )
      if (face === 'back' || face === 'whale') {
        this.path('#d7b884', 0, -280, 150, 0, -40, 280, 150)
        this.path('#fceac2', 0, -280, 150, 0, -34, 280, 150)
        this.path('#46240c31', 0, -280, -150, 0, 60, 280, -150)
        this.path('#ffecc3', 0, -280, -150, 0, 42, 280, -150)
        if (face === 'whale') this.whale(0, -56, 1.7)
        this.circle(0, 32, 30, '#d08c4b')
        this.star(0, 32, 21, '#fff2c4')
        return
      }
      for (const sign of [-1, 1])
        for (let x0 = -255; x0 < 250; x0 += 24)
          this.path(
            (x0 + 255) % 48 === 0 ? '#bd5144' : '#1d655e',
            0,
            x0,
            sign * 143,
            x0 + 12,
            sign * 143,
            x0 + 18,
            sign * 134,
            x0 + 6,
            sign * 134,
          )
      this.star(-218, -91, 29, brass)
      this.text('S U P Y E O N G', -116, -100, 12, teal, 140, 'monospace')
      this.text(this.l('수 평 동 우 체 국', 'POST OFFICE'), -117, -81, 13, ink, 140)
      this.box(177, -119, 80, 82, '#336375')
      this.box(182, -114, 70, 72, '#467d82')
      this.circle(218, -86, 20, '#ffe1a4')
      this.path(ink, 0, 182, -47, 182, -65, 216, -82, 232, -72, 252, -79, 252, -47)
      this.text('17', 238, -55, 13, paper, 30, 'serif')
      if (face === 'front') {
        this.text(this.l('수평동 17번지', '17, Supyeong-dong'), -49, -24, 32, ink, 342, 'serif')
        this.text(this.l('별이 있는 창', 'The window with a star'), -49, 21, 27, ink, 321, 'serif', 500)
        this.path('#9d8c72', 1, -239, 47, 250, 47)
        for (let i = 0; i < 48; i++) this.box(-230 + i * 3, 89, 1 + noise(i), 20 + noise(i + 6) * 15, ink)
      } else {
        this.text(this.l('아홉 살의 나에게', 'To my nine-year-old self'), -20, -41, 31, ink, 345, 'serif')
        this.whale(-177, 72, 0.94)
      }
    })
  }
  imprint(x: number, y: number, delta: number, reply: boolean) {
    const color = reply ? '#9c4419' : '#b23729'
    this.at(x, y, 1, -0.14, () => {
      if (delta >= 0) {
        this.c.strokeStyle = color
        this.c.lineWidth = 4
        this.c.strokeRect(-101, -33, 202, 66)
        this.c.lineWidth = 1
        this.c.strokeRect(-94, -27, 188, 54)
        this.text(
          reply ? this.l('찾았어.', 'FOUND IT.') : this.l('주소 없음', 'NO SUCH ADDRESS'),
          0,
          2,
          reply ? 33 : 27,
          color,
          171,
          'sans-serif',
          800,
        )
      }
      if (!this.reduced && delta > -0.33 && delta < 0.7) {
        const lift = delta < 0 ? 1 - ease(delta, -0.33, -0.025) : ease(delta, 0.06, 0.7)
        this.at(145 * lift, -(this.portrait ? 1190 : 575) * lift, 1 + lift * 0.42, 0, () => {
          this.box(-112, -36, 240, 114, '#31180866', 12)
          this.box(
            -120,
            -56,
            240,
            112,
            this.gradient(-56, 56, [
              [0, '#a96749'],
              [0.78, '#624038'],
              [1, '#381b1b'],
            ]),
            12,
          )
          this.box(-108, -48, 216, 81, '#834c35', 6)
          this.circle(0, 0, 41, '#411e22')
          this.circle(0, -12, 40, '#895238')
          this.glow(-12, -31, 25, '#ffdc9473')
          this.star(0, -12, 26, '#ffe3a5')
        })
      }
    })
  }
}
