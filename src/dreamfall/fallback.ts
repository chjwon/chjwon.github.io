import { drawDiagram } from './diagram'
import type { Settings } from './interface'
import {
  adjacent,
  atlas,
  checkpoints,
  controlSide,
  edgeAt,
  faces,
  gateS,
  isDream,
  pathAt,
  roadCodes,
  space,
  splitControls,
  stationAt,
  wheel,
  type Event,
  type Face,
  type State,
} from './puzzle'

type Vertex = [number, number, number]
const tone = ['#68f0de', '#ffbf74', '#ff9687', '#a9c5ff']
const quarter = Math.PI / 2
const brass = '#ffc172',
  chalk = '#fff5d7',
  ink = '#17303e'

// Canvas renderer for machines without WebGL. The same path surfaces, distances
// and camera convention keep doors and interactions in sync with the 3D view.
export class Fallback {
  private c: CanvasRenderingContext2D
  private city = new Image()
  private screen = document.createElement('canvas')
  private panelKey = ''
  private clock = 0
  private impact = 0
  private last?: Event
  private angle = 0
  private level = 0
  private open = 0

  constructor(canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!
    this.city.src = '/games/dreamfall/supyeong.webp'
    this.screen.width = 600
    this.screen.height = 360
  }

  trigger(event: Event) {
    this.last = event
    this.impact = 1
  }
  dispose() {
    this.screen.width = this.screen.height = 0
    this.city.removeAttribute('src')
  }

  draw(p: State | null, options: Settings, dt: number) {
    const c = this.c,
      canvas = c.canvas
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const pixel = Math.min(
      devicePixelRatio,
      Math.sqrt((options.quality === 'low' ? 700000 : 1480000) / (w * h)),
    )
    if (canvas.width !== Math.round(w * pixel) || canvas.height !== Math.round(h * pixel)) {
      canvas.width = Math.round(w * pixel)
      canvas.height = Math.round(h * pixel)
    }
    this.clock += options.reduced ? 0 : dt
    this.impact = options.reduced ? 0 : Math.max(0, this.impact - dt * 2.7)
    const roll = p ? faces.indexOf(p.face) * quarter : 0
    if (this.last === 'step' && this.impact > 0) {
      const arc = roll - this.angle
      this.angle += Math.atan2(Math.sin(arc), Math.cos(arc)) * Math.min(1, dt * 13)
    } else this.angle = roll
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, canvas.width / 2, canvas.height / 2)
    const focal = h / (2 * Math.tan(((w < h ? 82 : 68) * Math.PI) / 360))
    const size = Math.hypot(w, h)
    c.fillStyle = '#324d63'
    c.fillRect(-w / 2, -h / 2, w, h)
    if (this.city.naturalWidth) {
      const scale = p ? size * 1.22 : Math.max(w / 1.92, h)
      c.save()
      c.rotate(this.angle)
      const x = p ? Math.sin(p.yaw) * scale * 0.2 : Math.max(0, (scale * 1.92 - w) * 0.16)
      c.drawImage(
        this.city,
        -scale * 0.96 - x,
        -scale * 0.5 + Math.sin(p?.pitch ?? 0) * scale * 0.1,
        scale * 1.92,
        scale,
      )
      c.restore()
    }
    if (!p) {
      this.level = 0
      return
    }
    c.fillStyle = p.layer === 2 ? '#cadfe5bb' : p.layer === 1 ? '#f6d49e99' : '#183d5355'
    c.fillRect(-w / 2, -h / 2, w, h)
    if (!options.reduced && p.layer === 0) {
      c.save()
      c.rotate(this.angle)
      c.beginPath()
      for (let i = 0; i < 185; i++) {
        const x = (((i * 0.618) % 1) - 0.5) * size
        const y = (((i * 0.27 + this.clock * (0.36 + 0.023 * (i % 13))) % 1) - 0.5) * size
        c.moveTo(x, y)
        c.lineTo(x + 1, y - 11)
      }
      c.strokeStyle = '#dbf1ff44'
      c.lineWidth = 1
      c.stroke()
      c.restore()
    }
    const layout = space(p),
      here = pathAt(p, layout),
      dream = isDream(p)
    const gate = gateS(p)
    const entrance = layout.paths.find((q) => q.face === 'D' && q.end === gate + 1)
    if (!dream) {
      const snap = this.level !== p.level || options.reduced || !layout.exit
      this.open = snap ? Number(layout.exit) : Math.min(1, this.open + dt / 0.86)
      this.level = p.level
    }
    const rot = faces.indexOf(p.face),
      cy = Math.cos(p.yaw),
      sy = Math.sin(p.yaw)
    const cp = Math.cos(p.pitch),
      sp = Math.sin(p.pitch)
    const active = edgeAt(p, layout),
      station = stationAt(p, layout)
    const locked = dream
      ? []
      : atlas(p).edges.filter(
          (e) => !layout.edges.some((q) => q.face === e.face && q.s === e.s && q.dir === e.dir),
        )
    const prompts = [...layout.edges, ...locked]
    // Transform into camera space first. Each face owns a separate floor basis.
    function at(face: Face, u: number, y: number, s: number, ox = 0, oy = 0): Vertex {
      const a = (faces.indexOf(face) - rot) * quarter
      const x =
        u * Math.cos(a) -
        (y - 4) * Math.sin(a) -
        p!.u +
        (ox - here.x) * Math.cos(roll) +
        (oy - here.y) * Math.sin(roll)
      const dy =
        u * Math.sin(a) +
        (y - 4) * Math.cos(a) +
        2.4 -
        (ox - here.x) * Math.sin(roll) +
        (oy - here.y) * Math.cos(roll)
      const z = s - p!.s,
        d = x * sy + z * cy
      return [x * cy - z * sy, dy * cp - d * sp, d * cp + dy * sp]
    }
    // Clip at the near plane before projecting, including when looking across
    // a corner at a perpendicular walkway.
    function polygon(color: string | CanvasGradient, ...pts: Vertex[]) {
      let a = pts[pts.length - 1]
      const near = 0.06
      c.beginPath()
      for (const b of pts) {
        if (a[2] < near !== b[2] < near) {
          const f = (near - a[2]) / (b[2] - a[2])
          c.lineTo(((a[0] + (b[0] - a[0]) * f) * focal) / near, (-(a[1] + (b[1] - a[1]) * f) * focal) / near)
        }
        if (b[2] >= near) c.lineTo((b[0] * focal) / b[2], (-b[1] * focal) / b[2])
        a = b
      }
      c.fillStyle = color
      c.fill()
    }

    const paths = [...layout.paths].sort(
      (a, b) => Math.abs((b.start + b.end) / 2 - p.s) - Math.abs((a.start + a.end) / 2 - p.s),
    )
    for (const path of paths) {
      const { face, start, end, x, y } = path
      const tint = tone[faces.indexOf(face)]
      const pt = (u: number, t: number, h = 0) => at(face, u, h, t, x, y)
      // The long mazes contain many decks entirely behind the player.
      if ([start, end].every((s) => [-4, 4].every((u) => pt(u, s)[2] < -6))) continue
      function strip(color: string | CanvasGradient, l: number, r: number, a = start, b = end) {
        polygon(color, pt(l, a), pt(r, a), pt(r, b), pt(l, b))
      }
      const narrow = p.layer === 1 && face === 'D' && (p.stage === 8 || p.stage === 9)
      const left = narrow && p.bridge !== -1 ? -1 : -4
      const right = narrow && p.bridge !== 1 ? 1 : 4
      const deck = p.layer === 2 ? '#b6ccd5' : p.layer ? '#cbae8a' : face === p.face ? '#445967' : '#344857'
      const shade = c.createLinearGradient(0, -h / 2, 0, h / 2)
      shade.addColorStop(0, p.layer ? '#efd8b3' : '#2c445a')
      shade.addColorStop(0.49, p.layer ? '#fff0d4' : '#638690')
      shade.addColorStop(1, deck)
      strip(shade, left, right)
      polygon(ink, pt(left, start), pt(right, start), pt(right, start, -0.25), pt(left, start, -0.25))
      if (narrow && p.bridge) strip('#bb8654', p.bridge, p.bridge * 4)
      for (let i = start; i < end; i += 1.25) {
        strip('#10243655', left, right, i, i + 0.024)
        strip(tint, -0.038, 0.038, i, Math.min(i + 0.62, end))
        if (i + 1.2 < end && !dream) {
          for (const side of [-1, 1]) {
            if (prompts.some((e) => e.face === face && e.dir === side && Math.abs(e.s - i - 0.625) < 1.8))
              continue
            const a = side * 3.9,
              b = a + side * 0.04
            polygon('#152836', pt(a, i), pt(b, i), pt(b, i, 0.79), pt(a, i, 0.79))
            polygon('#e0a368', pt(a, i, 0.75), pt(a, i + 1.25, 0.75), pt(a, i + 1.25, 0.81), pt(a, i, 0.81))
          }
        }
      }
      for (let i = left; i < right; i++) strip('#19334240', i, i + 0.016)
      for (const side of [left, right]) strip(tint, side * 0.97, side * 0.991)
      if (!dream) {
        for (const s of [start, end]) {
          if (path === entrance && s === end) continue
          if (
            paths.some(
              (q) =>
                q !== path && q.face === face && x === q.x && y === q.y && (q.start === s || q.end === s),
            )
          )
            continue
          const lip = s === start ? s + 0.2 : s - 0.2
          strip(ink, -4, 4, s, lip)
          for (let i = -6; i <= 6; i++) strip('#ff917a', 0.58 * i - 0.19, 0.58 * i + 0.19, s, lip)
        }
      }
      for (const edge of prompts) {
        if (edge.face !== face || edge.s < start || edge.s > end) continue
        const d = edge.dir
        if (locked.includes(edge)) {
          const a = edge.s - 1.17,
            b = edge.s + 1.17
          const bar = (s: number, height: number) => pt(d * (4 - height), s, height)
          polygon(ink, bar(a, 0), bar(b, 0), bar(b, 1.2), bar(a, 1.2))
          polygon('#ff917a', bar(a, 1.1), bar(b, 1.1), bar(b, 1.2), bar(a, 1.2))
          continue
        }
        for (let j = 0; j < 7; j++) {
          const mark = edge.s + (j % 2 ? 0.15 : -0.15)
          const u = d * (0.65 + j * 0.48)
          strip(chalk, u, u + d * 0.29, mark - 0.086, mark + 0.086)
        }
        for (const k of [-1, 1]) {
          const z = edge.s + k * 1.17
          strip(tint, 1.4 * d, 3.97 * d, z, z + 0.047)
        }
      }
      if (path.partition) {
        const z = end + 0.13
        const panel = (l: number, r: number, bottom: number, top: number, color: string) =>
          polygon(color, pt(l, z, bottom), pt(r, z, bottom), pt(r, z, top), pt(l, z, top))
        panel(-2, 2, 0, 2, ink)
        for (let i = -2; i <= 2; i++) {
          const x = i * 0.76
          for (let j = 0; j < 3; j++) {
            const y = 0.38 + 0.56 * j
            panel(x - 0.36, x + 0.36, y - 0.26, y + 0.26, '#355364')
            panel(x - 0.26, x + 0.26, y + 0.08, y + 0.13, brass)
          }
          panel(x - 0.28, x + 0.28, 1.85, 1.91, '#ff917a')
        }
        panel(-2, 2, 1.96, 2.02, tint)
      }
      if (path === entrance) {
        const lip = 5 * this.open
        if (lip < 5)
          polygon(ink, pt(-2.45, gate, lip), pt(2.45, gate, lip), pt(2.45, gate, 5), pt(-2.45, gate, 5))
        for (const u of [-2.45, 2.45])
          polygon(ink, pt(u - 0.12, gate), pt(u + 0.12, gate), pt(u + 0.12, gate, 5), pt(u - 0.12, gate, 5))
        polygon(brass, pt(-2.58, gate, 5), pt(2.58, gate, 5), pt(2.58, gate, 5.25), pt(-2.58, gate, 5.25))
        strip(chalk, -2.4, 2.4, gate - 1.09, gate - 1)
      }
    }

    function marker(pos: Vertex, width: number, draw: () => void, pin = false) {
      const [x, y, z] = pos
      if (z < 0.21) return
      const k = focal / z
      const scale = Math.min(
        h * (width > 4 ? 0.5 : 0.36),
        w * (width < 2 ? 0.27 : 0.7),
        Math.max(10, width * k),
      )
      const margin = w / 2 - scale * 0.56
      c.save()
      c.translate(pin ? Math.min(margin, Math.max(-margin, k * x)) : k * x, -k * y)
      c.scale(scale, scale)
      draw()
      c.restore()
    }
    function label(text: string, color: string, back = ink) {
      c.fillStyle = back
      c.fillRect(-0.5, -0.19, 1, 0.38)
      c.strokeStyle = color
      c.lineWidth = 0.016
      c.strokeRect(-0.485, -0.175, 0.97, 0.35)
      c.font = '600 .23px sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = color
      c.fillText(text, 0, 0.012, 0.89)
    }
    if (entrance) {
      marker(at('D', 0, 3, gate, entrance.x, entrance.y), 2.8, () =>
        label(layout.exit ? '★  17' : options.ko ? '잠김' : 'LOCKED', chalk),
      )
    }
    for (const [i, m] of checkpoints(p).entries()) {
      if (p.marks & (1 << i)) continue
      const path = paths.find((q) => q.face === m.face && m.s >= q.start && m.s <= q.end)!
      marker(at(m.face, 0, 1.28, m.s, path.x, path.y), 1.18, () => {
        for (const [size, color] of [
          [0.5, brass],
          [0.46, ink],
          [0.38, brass],
          [0.35, ink],
          [0.15, brass],
        ] as const) {
          c.beginPath()
          c.arc(0, 0, size, 0, 2 * Math.PI)
          c.fillStyle = color
          c.fill()
        }
      })
    }
    const sorter = p.stage === 6 && layout.fixtures.find((f) => f.type === 'card')
    if (dream || sorter) {
      const compact = w < 760 || h < 550 || w < h
      const anchor = sorter ? at(sorter.face, -2.05, 3.82, sorter.s + 0.7) : at(p.face, 0, 2.95, 11.1)
      if (compact) {
        marker(anchor, 1.22, () => {
          c.fillStyle = ink
          c.strokeStyle = brass
          c.lineWidth = 0.045
          c.beginPath()
          c.arc(0, 0, 0.45, 0, Math.PI * 2)
          c.fill()
          c.stroke()
          c.fillStyle = brass
          c.font = 'bold .62px sans-serif'
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText('★', 0, 0.03)
        })
      } else {
        const id = [
          p.level,
          p.layer,
          p.face,
          p.part,
          p.dial,
          p.second,
          p.x,
          p.y,
          p.lift,
          p.bridge,
          p.riding,
          station?.type,
          controlSide(p),
          options.ko,
        ].join('/')
        if (id !== this.panelKey) {
          drawDiagram(this.screen.getContext('2d')!, p, options.ko)
          this.panelKey = id
        }
        marker(anchor, sorter ? 2.44 : 4.2, () => {
          c.fillStyle = brass
          c.fillRect(-0.512, -0.312, 1.024, 0.624)
          c.drawImage(this.screen, -0.5, -0.3, 1, 0.6)
        })
      }
    }
    for (const e of prompts) {
      if (e.face !== p.face || e.s < here.start || e.s > here.end) continue
      const blocked = locked.includes(e)
      const color = blocked ? '#ff957b' : tone[faces.indexOf(adjacent(e.face, e.dir))]
      const z = dream ? 9.8 : e.s + (cy < 0 ? -1.1 : 1.1)
      const right = cy * e.dir > 0
      const distance = Math.round(e.s) + 'm'
      let text = right ? distance + '  ›' : '‹  ' + distance
      if (dream) text = right ? '›   ›   ›' : '‹   ‹   ‹'
      else if (blocked) text = '×  ' + distance
      marker(
        at(e.face, e.dir * 2.6, 1.05, z, here.x, here.y),
        1.68,
        () => label(text, active === e ? ink : color, active === e ? chalk : ink),
        true,
      )
    }
    for (const f of layout.fixtures) {
      const path = paths.find((a) => a.face === f.face && a.start <= f.s && a.end >= f.s)!
      const split = f.type === 'wheel' && splitControls(p)
      const reply = p.stage === 10 && f.type === 'card'
      const loc = (x: number, y: number) => at(f.face, x, y, f.s + (reply ? 2.45 : 0.7), path.x, path.y)
      for (const side of split ? [-1, 1] : [reply ? 0 : f.type === 'fixed' ? 1 : -1]) {
        const u = side * Math.min(1.8, split ? Math.max(0.62, (1.2 * w) / h) : (1.38 * w) / h)
        const selected = station === f && (!split || controlSide(p) === side)
        const metal = selected ? tone[0] : brass
        polygon(ink, loc(u - 0.34, 0), loc(u + 0.34, 0), loc(u + 0.34, 1.65), loc(u - 0.34, 1.65))
        polygon(metal, loc(u - 0.57, 1.4), loc(u + 0.57, 1.4), loc(u + 0.57, 1.54), loc(u - 0.57, 1.54))
        marker(
          loc(u, 1.85 + 0.067 * Math.sin(this.clock * 2)),
          1.66,
          () => {
            if (f.type === 'wheel') {
              const { index } = wheel(p)
              const code = roadCodes[index][side < 0 ? 0 : 1]
              const dial = split ? Number(code === '△') : index
              c.save()
              const delta = split && !dial ? -1 : 1
              c.rotate(-quarter * (dial - (selected && this.last === 'turn' ? delta * this.impact : 0)))
              c.strokeStyle = metal
              c.lineWidth = 0.066
              c.beginPath()
              c.arc(0, 0, 0.39, 0, Math.PI * 2)
              c.fillStyle = ink
              c.fill()
              for (let j = 0; j < 6; j++) {
                c.moveTo(0, 0)
                c.lineTo(0.39, 0)
                c.rotate(Math.PI / 3)
              }
              c.stroke()
              c.fillStyle = chalk
              c.fillRect(-0.054, 0.28, 0.108, 0.18)
              c.restore()
              if (split) {
                c.scale(0.78, 0.92)
                label((side < 0 ? 'L  ' : 'R  ') + code, selected ? ink : metal, selected ? metal : ink)
              }
            } else {
              c.fillStyle = chalk
              c.fillRect(-0.5, -0.32, 1, 0.64)
              c.lineWidth = 0.017
              c.strokeStyle = '#b26d56'
              c.setLineDash([0.04, 0.027])
              c.strokeRect(-0.46, -0.28, 0.92, 0.56)
              c.setLineDash([])
              const names = {
                stamp: options.ko ? '우표' : 'Stamp',
                lift: options.ko ? '탑승' : 'Ride',
                fixed: options.ko ? '벽' : 'Wall',
                card: '★   17',
              }
              label(names[f.type], ink, station === f ? brass : chalk)
            }
          },
          split && station === f && (selected || !controlSide(p)),
        )
      }
    }
    if (this.impact > 0) {
      c.globalAlpha = this.impact * 0.24
      c.fillStyle = this.last === 'blocked' ? '#ae4138' : chalk
      c.fillRect(-w / 2, -h / 2, w, h)
      c.globalAlpha = 1
    }
  }
}
