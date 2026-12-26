import { drawDiagram } from './diagram'
import type { Settings } from './interface'
import {
  afterglow,
  arrival,
  dreamStreet,
  footprints,
  liveStreet,
  releaseLights,
  sameEdge,
  shutterHeight,
  type Street,
} from './release'
import {
  adjacent,
  atlas,
  checkpoints,
  controlSide,
  edgeAt,
  faces,
  gateS,
  isDream,
  markCount,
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
  ink = '#122735',
  gold = '#ffda79',
  mint = '#84ead2',
  cyan = '#6cfcff',
  coral = '#ff785b'
const stopRadius = 3.91,
  stopHeight = 2.65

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
  private street?: Street
  private lighting?: { start: number; strips: ReturnType<typeof releaseLights> }

  constructor(canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!
    this.city.src = '/games/dreamfall/supyeong.webp'
    this.screen.width = 600
    this.screen.height = 360
  }

  trigger(event: Event) {
    this.last = event
    this.impact = 1
    if (event === 'undo' || event === 'enter') this.lighting = undefined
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
      this.street = this.lighting = undefined
      return
    }
    // Keep the warm horizon fixed to the city as the player rolls.
    const dusk = p.level === 16
    const dx = Math.cos(this.angle - 0.55) * size * 0.53
    const dy = Math.sin(this.angle - 0.55) * size * 0.53
    const sky = c.createLinearGradient(-dx, -dy, dx, dy)
    sky.addColorStop(0, dusk ? '#051127ea' : '#051831ac')
    sky.addColorStop(0.58, dusk ? '#0a2546bb' : '#14354d5c')
    sky.addColorStop(1, dusk ? '#90b6d73a' : '#ffc17575')
    c.fillStyle = p.layer === 2 ? '#cadfe5bb' : p.layer === 1 ? '#f6d49e99' : sky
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
    const gate = gateS(p),
      marks = checkpoints(p)
    const entrance = layout.paths.find((q) => q.face === 'D' && q.end === gate + 1)
    if (dream) this.street = dreamStreet(p, this.street)
    else {
      const prior = this.street
      if (!prior || prior.level !== p.level || prior.part !== p.part || prior.lift !== p.lift) {
        const strips = prior && !options.reduced ? releaseLights(p, layout, prior) : []
        this.lighting = strips.length ? { start: this.clock, strips } : undefined
        this.street = liveStreet(p, layout)
      }
      const snap = this.level !== p.level || options.reduced || !layout.exit
      this.open = snap ? Number(layout.exit) : Math.min(1, this.open + dt / 0.86)
      this.level = p.level
    }
    const age = this.lighting ? this.clock - this.lighting.start : Infinity
    if (options.reduced || dream || !afterglow(age)) this.lighting = undefined
    const consoleUnit = dream ? undefined : this.street?.station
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
    let stopBack = -Infinity,
      stopFront = Infinity
    // Transform into camera space first. Each face owns a separate floor basis.
    function at(face: Face, u: number, y: number, s: number, ox = 0, oy = 0, occlude = false): Vertex {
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
      // Billboards are drawn last. Don't let a distant item appear painted
      // onto the solid panel of the player's current dead end.
      if (occlude && (s < stopBack || s > stopFront)) {
        const f = ((z < 0 ? stopBack : stopFront) - p!.s) / z
        const height = 1.6 + dy * f
        if (Math.abs(p!.u + x * f) < stopRadius && height >= 0 && height <= stopHeight) return [0, 0, -1]
      }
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

    // Upright shutters appear on the active face only, so a wall on an
    // adjoining lane cannot cut across a clear path as gravity changes.
    function shutter(point: (u: number, y: number) => Vertex, radius: number, mail = false) {
      const panel = (l: number, r: number, bottom: number, top: number, color: string) =>
        polygon(color, point(l, bottom), point(r, bottom), point(r, top), point(l, top))
      panel(-radius, radius, 0, stopHeight, '#0c1b29')
      for (let j = 0; j < 6; j++)
        panel(-radius + 0.06, radius - 0.06, 0.12 + j * 0.4, 0.49 + j * 0.4, j % 2 ? '#304555' : '#273a4c')
      if (mail) {
        for (const u of [-2.95, -1.82, 1.82, 2.95]) {
          for (let j = 0; j < 3; j++) {
            const y = 0.43 + 0.66 * j
            panel(u - 0.53, u + 0.53, y, y + 0.6, '#405769')
            panel(u - 0.36, u + 0.36, y + 0.29, y + 0.39, ink)
            panel(u - 0.38, u + 0.38, y + 0.39, y + 0.43, brass)
          }
        }
      }
      panel(-radius, radius, 0.21, 0.33, coral)
      panel(-radius, radius, 2.47, 2.62, coral)
      panel(-0.67, 0.67, 0.87, 2.21, '#0e1d2a')
      for (const d of [-1, 1])
        polygon(
          coral,
          point(-0.51 * d, 1.15),
          point(-0.39 * d, 1.03),
          point(0.51 * d, 1.93),
          point(0.39 * d, 2.05),
        )
    }

    const paths = [...layout.paths].sort(
      (a, b) =>
        Number(a === here) - Number(b === here) ||
        Math.abs((b.start + b.end) / 2 - p.s) - Math.abs((a.start + a.end) / 2 - p.s),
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
      const deck = p.layer === 2 ? '#b6ccd5' : p.layer ? '#cbae8a' : face === p.face ? '#2a4155' : '#192b42'
      const shade = c.createLinearGradient(0, -h / 2, 0, h / 2)
      shade.addColorStop(0, p.layer ? '#efd8b3' : '#0e1e32')
      shade.addColorStop(0.49, p.layer ? '#fff0d4' : dusk ? '#31465e' : '#566e79')
      shade.addColorStop(1, deck)
      strip(shade, left, right)
      // Angled shafts of light are anchored to the slabs, not the viewport.
      if (!dream) {
        const light = dusk ? '#93d3ff33' : '#ffbd6b43'
        for (let s = start + 0.5; s + 3.8 < end; s += 8.5) {
          polygon(light, pt(left, s), pt(right, s + 2.2), pt(right, s + 3.8), pt(left, s + 1.6))
          polygon('#0a152c4a', pt(left, s + 0.9), pt(right, s + 3.1), pt(right, s + 3.3), pt(left, s + 1.1))
        }
      }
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
            polygon('#152836', pt(a, i), pt(b, i), pt(b, i, 1.63), pt(a, i, 1.63))
            polygon('#e0a368', pt(a, i, 1.57), pt(a, i + 1.25, 1.57), pt(a, i + 1.25, 1.65), pt(a, i, 1.65))
          }
        }
      }
      for (let i = left; i < right; i++) strip('#19334240', i, i + 0.016)
      for (const side of [left, right]) strip(tint, side * 0.97, side * 0.991)
      if (!dream) {
        for (const [i, mark] of marks.entries()) {
          if (mark.face !== face || mark.s < start || mark.s > end) continue
          const taken = p.marks & (1 << i)
          const color = taken ? mint : gold
          strip(taken ? '#84ead229' : '#ffd46a52', -3.9, 3.9, mark.s - 0.74, mark.s + 0.74)
          for (const d of [-1, 1]) {
            const z = mark.s + d * 0.69
            strip(ink, -3.9, 3.9, z - 0.12, z + 0.12)
            strip(color, -3.9, 3.9, z - 0.065, z + 0.065)
          }
        }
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
          for (let i = -6; i <= 6; i++) strip(coral, 0.58 * i - 0.19, 0.58 * i + 0.19, s, lip)
          const recessed = s === start ? s - 0.68 : s + 0.68
          if (path === here) {
            if (s === start) stopBack = recessed
            else stopFront = recessed
          }
          if (p.face === face && x === here.x && y === here.y && (s === start ? p.s > s : p.s < s)) {
            strip(ink, -stopRadius, stopRadius, s, recessed)
            shutter((u, h) => pt(u, recessed, h), stopRadius, s === end && path.partition)
          }
        }
      }
      for (const edge of prompts) {
        if (edge.face !== face || edge.s < start || edge.s > end) continue
        const d = edge.dir
        if (locked.includes(edge)) {
          if (p.face === face) shutter((u, h) => pt(d * 3.9, edge.s + u, h), 1.61)
          continue
        }
        const stripLight = this.lighting?.strips.find((link) => sameEdge(link.edge, edge))
        if (stripLight && path === here) {
          const { lamps, color } = stripLight
          const visible = Math.ceil(lamps.length * Math.min(1, age / arrival))
          c.globalAlpha = afterglow(age)
          for (let i = 0; i < visible; i++) {
            const { u, s, w, d } = lamps[i]
            strip(color, u - w / 2, u + w / 2, s - d / 2, s + d / 2)
          }
          c.globalAlpha = 1
          const height = shutterHeight(age)
          if (height > 0) shutter((u, h) => pt(d * 3.9, edge.s + u, height * h), 1.61)
        }
        for (const foot of footprints) {
          const mark = edge.s + foot.s
          const u = d * foot.u
          strip(chalk, u - d * 0.15, u + d * 0.15, mark - 0.086, mark + 0.086)
        }
        for (const k of [-1, 1]) {
          const z = edge.s + k * 1.17
          strip(tint, 1.4 * d, 3.97 * d, z, z + 0.047)
        }
      }
      if (consoleUnit?.rail !== undefined && path === here) {
        const s = consoleUnit.rail
        const bar = (u: number, width: number, y: number, height: number, color: string) =>
          polygon(color, pt(u, s, y), pt(u + width, s, y), pt(u + width, s, y + height), pt(u, s, y + height))
        bar(-3.92, 7.84, 0.4, 0.24, ink)
        bar(-3.73, 7.46, 0.53, 0.07, consoleUnit.color)
        for (const u of [-3.76, -1.94, 1.94, 3.76]) bar(u - 0.07, 0.14, 0, 0.64, ink)
      }
      if (path === entrance) {
        const lip = 5 * this.open
        if (lip < 5) {
          polygon(ink, pt(-2.45, gate, lip), pt(2.45, gate, lip), pt(2.45, gate, 5), pt(-2.45, gate, 5))
          for (let y = lip; y < 4.9; y += 0.48) {
            const color = y === lip ? coral : '#365261'
            const bar = y === lip ? 0.1 : 0.026
            polygon(
              color,
              pt(-2.45, gate, y),
              pt(2.45, gate, y),
              pt(2.45, gate, y + bar),
              pt(-2.45, gate, y + bar),
            )
          }
        }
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
    function disk(r: number, color: string | CanvasGradient) {
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.fillStyle = color
      c.fill()
    }
    const pulse = 0.05 * Math.sin(this.clock * 2.5)
    function halo(color: string) {
      const spread = 0.91 + pulse
      const glow = c.createRadialGradient(0, 0, 0.36, 0, 0, spread)
      glow.addColorStop(0, color + 'dc')
      glow.addColorStop(0.48, color + '40')
      glow.addColorStop(1, color + '00')
      disk(spread, glow)
    }
    if (entrance) {
      marker(at('D', 0, layout.exit ? 3.9 : 1.9, gate, entrance.x, entrance.y, true), 3.9, () => {
        const count = markCount(p)
        const closed = options.ko ? '잠김' : 'LOCKED'
        const progress = marks.length ? '   ⊙ ' + count + '/' + marks.length : ''
        label(layout.exit ? '★  17' : closed + progress, layout.exit ? mint : gold)
        if (!layout.exit) {
          for (let i = 0; i < marks.length; i++) {
            const got = p.marks & (1 << i)
            c.save()
            c.translate((i - (marks.length - 1) / 2) * 0.18, 0.31)
            disk(0.07, got ? mint : gold)
            if (!got) disk(0.046, ink)
            c.restore()
          }
        }
      })
    }
    for (const [i, m] of marks.entries()) {
      const taken = p.marks & (1 << i)
      const path = paths.find((q) => q.face === m.face && m.s >= q.start && m.s <= q.end)!
      const pos = at(m.face, 0, taken ? 0.38 : 1.55, m.s, path.x, path.y, true)
      marker(pos, taken ? 0.78 : 1.75, () => {
        if (taken) {
          disk(0.5, mint)
          disk(0.43, ink)
          c.beginPath()
          c.moveTo(-0.26, -0.03)
          c.lineTo(-0.06, 0.19)
          c.lineTo(0.26, -0.19)
          c.lineWidth = 0.1
          c.strokeStyle = mint
          c.stroke()
        } else {
          halo('#ffae36')
          disk(0.5, gold)
          disk(0.47, ink)
          disk(0.4, gold)
          disk(0.34, '#432812')
          disk(0.17, gold)
          disk(0.12, '#fff4ba')
        }
      })
    }
    const sorter = p.stage === 6 && layout.fixtures.find((f) => f.type === 'card')
    if (dream || sorter) {
      const compact = w < 760 || h < 550 || w < h
      const anchor = sorter
        ? at(sorter.face, -2.05, 3.82, sorter.s + 0.7, 0, 0, true)
        : at(p.face, 0, 2.95, 11.1)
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
      const crank = f.type === 'wheel'
      const split = crank && splitControls(p)
      const reply = p.stage === 10 && f.type === 'card'
      const practice = consoleUnit?.rail !== undefined && consoleUnit.face === f.face && consoleUnit.s === f.s
      const inset = practice ? consoleUnit.inset : reply ? 2.45 : 0.7
      const loc = (x: number, y: number, occlude = false) =>
        at(f.face, x, y, f.s + inset, path.x, path.y, occlude)
      for (const side of split
        ? [-1, 1]
        : [reply ? 0 : f.type === 'fixed' || (crank && f.face === 'L') ? 1 : -1]) {
        const u =
          side *
          Math.min(
            practice ? Math.abs(consoleUnit.x) : 1.8,
            split ? Math.max(0.62, (1.2 * w) / h) : (1.38 * w) / h,
          )
        const selected = station === f && (!split || controlSide(p) === side)
        const center = loc(u, crank ? 2.05 : 1.85 + 0.067 * Math.sin(this.clock * 2), true)
        if (center[2] < 0.06) continue
        const metal = crank ? cyan : selected ? tone[0] : brass
        polygon(ink, loc(u - 0.34, 0), loc(u + 0.34, 0), loc(u + 0.34, 1.65), loc(u - 0.34, 1.65))
        polygon(metal, loc(u - 0.57, 1.4), loc(u + 0.57, 1.4), loc(u + 0.57, 1.54), loc(u - 0.57, 1.54))
        if (crank) {
          polygon(cyan, loc(u - 0.64, 0.08), loc(u + 0.64, 0.08), loc(u + 0.64, 0.24), loc(u - 0.64, 0.24))
          polygon(cyan, loc(u - 0.05, 0.24), loc(u + 0.05, 0.24), loc(u + 0.05, 1.4), loc(u - 0.05, 1.4))
        }
        // A wheel on a wall can sit just above the vertical field of view.
        // Keep a small dial visible at the edge until the player looks up.
        const edgeHeight = (center[2] * h * 0.27) / focal
        const badge = crank && Math.abs(center[1]) > edgeHeight
        if (badge) center[1] = Math.sign(center[1]) * edgeHeight
        marker(
          center,
          badge ? (center[2] * h * 0.13) / focal : crank ? 1.95 : 1.66,
          () => {
            if (f.type === 'wheel') {
              const { index } = wheel(p)
              const code = roadCodes[index][side < 0 ? 0 : 1]
              const dial = split ? Number(code === '△') : index
              halo('#16edff')
              disk(0.43, '#082136')
              c.save()
              const delta = split && !dial ? -1 : 1
              c.rotate(-quarter * (dial - (selected && this.last === 'turn' ? delta * this.impact : 0)))
              c.strokeStyle = cyan
              c.lineWidth = 0.055
              c.beginPath()
              c.arc(0, 0, 0.355, 0, Math.PI * 2)
              for (let j = 0; j < 6; j++) {
                const a = (j * Math.PI) / 3
                c.moveTo(0, 0)
                c.lineTo(0.355 * Math.cos(a), 0.355 * Math.sin(a))
              }
              c.stroke()
              disk(0.105, cyan)
              disk(0.065, ink)
              c.fillStyle = chalk
              c.fillRect(-0.054, 0.28, 0.108, 0.18)
              c.restore()
              c.strokeStyle = selected ? chalk : cyan
              c.lineWidth = 0.055
              c.beginPath()
              c.arc(0, 0, 0.51, -0.22, -Math.PI, true)
              c.stroke()
              c.fillStyle = selected ? chalk : cyan
              c.beginPath()
              c.moveTo(-0.63, -0.06)
              c.lineTo(-0.51, 0.14)
              c.lineTo(-0.39, -0.06)
              c.fill()
              if (split) {
                c.translate(0, 0.65)
                c.scale(0.78, 0.92)
                const left = options.ko ? '좌' : 'L'
                const right = options.ko ? '우' : 'R'
                label((side < 0 ? left : right) + '  ' + code, selected ? ink : cyan, selected ? cyan : ink)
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
          badge || (crank && station === f && (selected || !controlSide(p))),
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
