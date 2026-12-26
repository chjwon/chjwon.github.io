import { Art } from './cinema-art'
import {
  adjacent,
  boards,
  controlSide,
  directions,
  faces,
  forecast,
  goalFace,
  isDream,
  order,
  roadCodes,
  roofPlan,
  space,
  splitControls,
  stationAt,
  wheel,
  type State,
  type Face,
} from './puzzle'

const paper = '#fff4d8',
  amber = '#ffc767',
  mint = '#7fead2'
const muted = '#8baab1',
  rose = '#ff9c80',
  ink = '#102634',
  rule = '#405b66'
const compass: Record<Face, string> = { D: '↓', R: '→', U: '↑', L: '←' }

function header(a: Art, title: string, status: string, color = mint) {
  a.c.textAlign = 'left'
  a.c.fillStyle = paper
  a.c.font = '600 30px sans-serif'
  a.c.fillText(title, 27, 38, 276)
  a.c.textAlign = 'right'
  a.c.fillStyle = color
  a.c.fillText(status, 573, 38, 262)
  a.path(rule, 2, 25, 65, 575, 65)
}

function envelope(a: Art, x: number, y: number, r: number) {
  a.box(x - r, y - r * 0.72, r * 2, r * 1.44, amber, 4)
  a.path(ink, 3, x - r, y - r * 0.61, x, y + r * 0.08, x + r, y - r * 0.61)
  a.circle(x, y + r * 0.11, r * 0.15, ink)
}

function slot(a: Art, x: number, y: number, r: number) {
  a.box(x - r, y - r, 2 * r, 2 * r, '#184a4a', 5)
  a.path(mint, 4, x - r, y - r, x - r, y + r, x + r, y + r, x + r, y - r)
  a.star(x, y, r * 0.85, mint)
}

function trail(a: Art, x: number, y: number, fx: number, fy: number, margin: number, color = mint) {
  const d = Math.hypot(fx - x, fy - y) - margin
  if (d < 10) return
  a.at(x, y, 1, Math.atan2(fy - y, fx - x), () => {
    a.c.setLineDash([10, 10])
    a.path(color, 5, 0, 0, d, 0)
    a.c.setLineDash([])
    a.path(color, 5, d - 12, -10, d, 0, d - 12, 10)
  })
}

function wheels(a: Art, p: State) {
  const { index, target } = wheel(p)
  if (p.stage === 2) {
    header(a, a.l('별관 회전', 'Annex'), '+90°', amber)
    for (const [x, dial, color, text] of [
      [159, index, amber, a.l('현재', 'Now')],
      [441, target, mint, a.l('목표', 'Goal')],
    ] as const) {
      a.at(x, 184, 1, (-Math.PI * dial) / 2, () => {
        a.circle(0, 0, 98, rule)
        a.circle(0, 0, 93, ink)
        a.box(-45, -60, 90, 120, color, 4)
        a.box(-35, -49, 70, 103, ink)
        a.circle(18, 9, 6, color)
        a.path(color, 9, -64, 57, 64, 57)
      })
      a.text(text, x, 315, 30, color)
    }
    a.path(muted, 5, 275, 186, 325, 186, 313, 174)
    a.path(muted, 5, 325, 186, 313, 198)
    return
  }

  const code = roadCodes[index],
    goal = roadCodes[target]
  const dual = splitControls(p)
  const selected = dual && stationAt(p)?.type === 'wheel' ? controlSide(p) : 0
  const n = Number(code[0] === goal[0]) + Number(code[1] === goal[1])
  header(
    a,
    dual ? a.l('좌우 손잡이', 'Two wheels') : a.l('도로 양끝', 'Road ends'),
    a.l('연결 ', 'Linked ') + n + ' / 2',
    n ? mint : muted,
  )
  a.text(a.l('목표', 'Goal'), 94, 144, 31, paper)
  a.text(a.l('현재', 'Now'), 94, 266, 31, amber)
  function symbol(cx: number, cy: number, mark: string, color: string) {
    if (mark === '○') {
      a.circle(cx, cy, 29, color)
      a.circle(cx, cy, 22, ink)
    } else a.path(color, 7, cx, cy - 30, cx + 30, cy + 24, cx - 30, cy + 24, cx, cy - 30)
  }
  for (let i = 0; i < 2; i++) {
    const x = 236 + i * 203,
      match = goal[i] === code[i]
    a.box(x - 76, 88, 152, 235, match ? '#11453f' : '#0f2632', 15)
    if (selected === (i === 0 ? -1 : 1)) a.box(x - 66, 332, 132, 8, amber, 3)
    a.path(match ? mint : rule, 3, x - 64, 205, x + 64, 205)
    a.circle(x, 205, 19, match ? mint : rule)
    if (match) a.path(ink, 5, x - 9, 205, x - 2, 212, x + 10, 198)
    else a.path(paper, 4, x - 7, 205, x + 7, 205)
    symbol(x, 144, goal[i], mint)
    symbol(x, 266, code[i], amber)
  }
}

function sorter(a: Art, p: State, next: Partial<State> | null) {
  if (p.part === 0) {
    const x = p.x ? 422 : 178
    a.path(rule, 24, 178, 262, 422, 262, 422, 142)
    a.path(ink, 10, 178, 262, 422, 262, 422, 142)
    slot(a, 422, 135, 34)
    if (next) trail(a, x, 262, next.part === 1 || next.x === 1 ? 422 : 178, next.part === 1 ? 135 : 262, 38)
    envelope(a, x, 262, 33)
    return
  }

  const bx = boards[p.v]
  const x = (i: number) => 300 + (i - 4) * 57,
    y = (j: number) => 100 + j * 54
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 9; i++) {
      const cx = x(i),
        cy = y(j)
      if (bx[j][i] === '#') {
        a.box(cx - 27, cy - 25, 54, 50, '#698591', 4)
        a.box(cx - 19, cy - 15, 38, 31, '#26414c', 3)
        a.box(cx - 9, cy - 5, 18, 6, muted, 2)
      } else if (bx[j][i] === '*') slot(a, cx, cy, 22)
      else a.circle(cx, cy, 3, rule)
    }
  if (next?.x !== undefined && next.y !== undefined) {
    trail(a, x(p.x), y(p.y), x(next.x), y(next.y), 15)
    a.circle(x(next.x), y(next.y), 7, mint)
  }
  envelope(a, x(p.x), y(p.y), 24)
}

function bridge(a: Art, p: State, next: Partial<State> | null, goal: Face) {
  const target = p.stage === 9 ? 0 : goal === 'R' ? 1 : -1,
    landing = next?.bridge
  for (const side of [-1, 1]) {
    const x = 300 + side * 137
    a.box(300 + side * 244 - 25, 144, 50, 135, rule, 5)
    if (side === target) a.star(300 + side * 244, 116, 23, mint)
    if (p.bridge === side) {
      a.box(x - 77, 225, 154, 34, amber, 3)
      for (let i = -2; i <= 2; i++) a.box(x + i * 27 - 4, 229, 8, 26, ink)
    } else {
      a.c.setLineDash([9, 9])
      a.path(side === target ? mint : rule, 4, x - 75, 245, x + 75, 245)
      a.c.setLineDash([])
    }
  }
  a.box(245, 225, 110, 65, muted, 5)
  a.star(300, 183, 22, amber)
  if (landing)
    trail(a, 300 + landing * 34, 183, 300 + landing * 201, 183, 6, !target || landing === target ? mint : rose)
  a.text(a.l('발판', 'Bridge'), 300, 318, 28, paper)
}

function compassMap(a: Art, p: State, next: Partial<State> | null, goal: Face) {
  const cx = 300,
    cy = 211
  for (const f of faces) {
    const [dx, dy] = directions[f]
    const x = cx + dx * 148,
      y = cy + dy * 98
    a.path(rule, 4, cx, cy, x, y)
    if (f === goal) slot(a, x, y, 27)
    else {
      a.circle(x, y, 23, rule)
      a.circle(x, y, 18, ink)
    }
    if (f === p.face && isDream(p)) {
      if (next) trail(a, cx, cy, x, y, 34, goal === f ? mint : amber)
      else {
        a.path(rose, 5, x - 9, y - 9, x + 9, y + 9)
        a.path(rose, 5, x - 9, y + 9, x + 9, y - 9)
      }
    }
  }
  if (p.stage === 7 || p.stage === 9) {
    a.box(cx - 32, cy - 32, 64, 64, amber, 6)
    a.box(cx - 26, cy - 26, 52, 52, ink)
    if (p.riding) {
      a.circle(cx, cy - 12, 8, amber)
      a.box(cx - 9, cy, 18, 23, amber, 4)
    } else a.path(amber, 5, cx, cy - 25, cx, cy + 25)
  } else if (p.stage === 4 || p.stage === 10) {
    a.circle(cx, cy - 16, 12, amber)
    a.box(cx - 16, cy + 1, 32, 28, amber, 8)
    if (p.stage === 10) a.star(cx, cy + 14, 11, ink)
  } else envelope(a, cx, cy, 31)
}

// Show the roofs in their actual relative positions, including dead ends.
// Only the move being previewed is highlighted; no printed solution sequence.
function roofMap(a: Art, p: State, next: Partial<State> | null) {
  const { nodes, goal } = roofPlan(p)
  const cols = nodes.map((n) => n.x),
    rows = nodes.map((n) => n.y)
  const mx = (Math.max(...cols) + Math.min(...cols)) / 2
  const my = (Math.max(...rows) + Math.min(...rows)) / 2
  const step = Math.min(138, 480 / (Math.max(...cols) - Math.min(...cols)))
  const points = nodes.map((n) => ({ x: 300 + (n.x - mx) * step, y: 210 + (n.y - my) * 106 }))
  nodes.forEach((node, i) => {
    const { x, y } = points[i]
    for (const dest of Object.values(node.links)) {
      if (dest <= i) continue
      const to = points[dest]
      a.path(rule, 14, x, y, to.x, to.y)
      a.path(ink, 5, x, y, to.x, to.y)
    }
  })
  const from = points[p.lift]
  if (next?.lift !== undefined) {
    const to = points[next.lift]
    trail(a, from.x, from.y, to.x, to.y, 24)
  }
  points.forEach(({ x, y }, i) => {
    if (i === goal) slot(a, x, y, 27)
    else if (i === p.lift) {
      a.box(x - 27, y - 27, 54, 54, amber, 5)
      a.box(x - 20, y - 20, 40, 40, ink, 3)
      a.circle(x, y, 10, amber)
    } else {
      a.circle(x, y, 16, muted)
      a.circle(x, y, 10, ink)
    }
  })
}
function diagramTitle(a: Art, p: State) {
  if (p.layer === 2) return a.l('엽서 속 다리', 'Inner bridge')
  switch (p.stage) {
    case 4:
      return a.l('별의 위치', 'Star window')
    case 6:
      return a.l('분류대', 'Sorter')
    case 7: {
      if (p.lift === 2 && p.part === 1) return a.l('승강기 회수', 'Recall lift')
      const fixed = p.lift === 1 && (p.layer ? !p.riding : stationAt(p)?.type === 'fixed')
      return fixed ? a.l('나만 남음', 'You stay here') : a.l('승강기', 'Lift')
    }
    case 8:
      return a.l('셔터', 'Shutter')
    case 9:
      return a.l('지붕 경로', 'Roof route')
    case 10:
      return a.l('답장', 'Reply')
    default:
      return a.l('배달 방향', 'Direction')
  }
}

// Both the wall display and the corner HUD sample the same live prediction.
// Only the active dream can project a motion onto its parent.
export function drawDiagram(ctx: CanvasRenderingContext2D, p: State, ko: boolean): void {
  ctx.save()
  ctx.setTransform(ctx.canvas.width / 600, 0, 0, ctx.canvas.height / 360, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.textBaseline = 'middle'
  const a = new Art(ctx, ko, 0, true)
  a.box(
    0,
    0,
    600,
    360,
    a.gradient(0, 360, [
      [0, '#203e4b'],
      [1, '#0c1f2c'],
    ]),
  )
  if (space(p).exit || p.done) {
    a.circle(300, 148, 78, mint)
    a.path(ink, 14, 260, 151, 288, 180, 342, 115)
    a.text(a.l('배달로 연결', 'Route open'), 300, 278, 36, paper)
  } else if (
    p.stage === 2 ||
    p.stage === 3 ||
    (p.stage === 4 && p.part === 2) ||
    (p.stage === 9 && p.lift === order(p).length)
  )
    wheels(a, p)
  else {
    const goal = goalFace(p) ?? 'D'
    const active = isDream(p)
    const next = active ? forecast(p) : null
    const retrieve = p.stage === 7 && p.lift === 2 && p.part === 1
    const status = p.stage === 4 ? a.l('일치', 'Aligned') : a.l('이동', 'Move')
    const state = !active
      ? a.l('★ 목표', '★ Goal')
      : compass[p.face] + '  ' + (next ? status : a.l('막힘', 'Blocked'))
    header(a, diagramTitle(a, p), state, active && !next ? rose : mint)
    if (p.stage === 4 && !active) {
      const code = roadCodes[wheel(p).target]
      for (let i = 0; i < 2; i++) {
        const x = 168 + i * 264
        a.box(x - 116, 113, 232, 151, i < p.part ? paper : rule, 9)
        a.text(i < p.part ? code[i] : '?', x, 188, 82, i < p.part ? ink : muted)
        a.text(a.l('엽서 ', 'Card ') + (i + 1), x, 305, 29, i === p.part ? amber : muted)
      }
    } else if (p.stage === 6) sorter(a, p, next)
    else if (p.layer === 2) bridge(a, p, next, goal)
    else if (p.stage === 9) roofMap(a, p, next)
    else compassMap(a, p, next, retrieve ? adjacent(goal, 2) : goal)
  }
  ctx.restore()
}
