import {
  adjacent,
  atCrossing,
  boards,
  checkpoints,
  controlSide,
  edgeAt,
  gateS,
  goalFace,
  isDream,
  markCount,
  order,
  pathAt,
  roadCodes,
  route,
  space,
  splitControls,
  stationAt,
  wheel,
  type Face,
  type Point,
  type State,
} from './puzzle'
import { groupOf } from './levels'

const goals = [
  ['금빛 띠를 모두 지나 별 문을 열자.', 'Cross every gold band to open the star gate.'],
  ['편지가 들어간 별관의 문을 열자.', 'Open a passage through the turning annex.'],
  ['끊어진 우편로의 양끝을 잇자.', 'Reconnect both ends of the mail route.'],
  ['엽서 안에서 가려진 표식을 확인하자.', 'Find the hidden markings inside the postcards.'],
  ['유리관 속 표찰을 치워 편지를 보내자.', 'Move the tags out of the letter’s path.'],
  ['편지를 별이 붙은 투입구로 보내자.', 'Slide the letter into the starred mail slot.'],
  ['고래 그림이 있는 승강기로 건너가자.', 'Ride the lift toward the drawing of a whale.'],
  ['편지를 가로막은 셔터를 열자.', 'Open the shutters blocking the letter.'],
  ['골목을 이어 마지막 편지를 배달하자.', 'Fold the street and deliver the last letter.'],
  ['아홉 살의 나에게 답장을 보내자.', 'Send a reply to your nine-year-old self.'],
]
const clues = [
  [
    '분류기는 주소가 없다고 했지만, 저 창의 별은 아직 빛나고 있다.',
    'The machine says the address is gone. But I can still see that star.',
  ],
  [
    '벽을 걸어도 바깥의 등대는 그대로였다. 저 손잡이는 무얼 돌리는 걸까?',
    'The lighthouse stayed still when I walked on the wall. What turns with that handle?',
  ],
  [
    '다리 하나에 걸쇠가 두 개. 어느 한쪽이라도 열려 있으면 편지는 건너지 못한다.',
    'Two latches on every bridge. Both must catch to let the letter through.',
  ],
  ['“별을 붙여 두면 멀리서도 보이겠지?”', '“With a star on it, you’ll see it from far away, right?”'],
  ['엽서와 표찰에 같은 금빛 소인이 찍혀 있다.', 'The brass tag and the postcard carry the same gold mark.'],
  ['유리 너머로 봉투가 두드리는 소리가 들린다.', 'The envelope is tapping on the other side of the glass.'],
  [
    '봉투 뒤에 그린 고래. 키를 쟀던 자리에도 똑같은 고래가 있다.',
    'A little whale on the envelope. The same one by the height marks where I grew up.',
  ],
  ['엽서 안 우표에서 연필 소리가 난다.', 'I hear a pencil moving inside the stamp on the postcard.'],
  ['“이사 가면 우리 집은 누가 기억해?”', '“When we move away, who’ll remember this house?”'],
  [
    '“어른이 되면 우리 집이 어디였는지 한 번만 찾아와 줘.”',
    '“When you grow up, come find our house. Just once.”',
  ],
]
export function goal(level: number, ko: boolean, p?: State) {
  if (p && !isDream(p)) {
    const layout = space(p)
    if (layout.exit) {
      if (p.stage === 10)
        return ko ? '별 문 앞에서 마지막 엽서를 펼치자.' : 'Open the last postcard by the star gate.'
      return ko ? '별이 켜졌다. 문을 통과하자.' : 'The star is lit. Reach the gate.'
    }
    if (p.stage === 10)
      return ko ? '표식을 모두 모아 마지막 엽서를 찾자.' : 'Collect every mark to reveal the last postcard.'
    if (layout.fixtures.some((f) => f.type === 'wheel')) {
      return p.stage === 2
        ? ko
          ? '청록색 손잡이로 별관을 돌리자.'
          : 'Turn the annex with the cyan wheels.'
        : ko
          ? '청록색 손잡이로 길을 잇자.'
          : 'Connect the road with the cyan wheels.'
    }
    if (!layout.fixtures.length && p.stage > 1)
      return ko ? '남은 표식을 모아 별 문을 열자.' : 'Collect the remaining marks to open the star gate.'
  }
  return goals[groupOf(level) - 1][ko ? 0 : 1]
}
export const clue = (level: number, ko: boolean) => clues[groupOf(level) - 1][ko ? 0 : 1]
export const arrow = { D: '↓', R: '→', L: '←', U: '↑' }
const surface = {
  D: ['바닥', 'Floor'],
  U: ['천장', 'Ceiling'],
  R: ['오른쪽 벽', 'Right wall'],
  L: ['왼쪽 벽', 'Left wall'],
}
export const faceName = (face: Face, ko: boolean) => arrow[face] + ' ' + surface[face][ko ? 0 : 1]
export function hint(p: State, ko: boolean, tier: number) {
  const l = (k: string, e: string) => (ko ? k : e)
  const layout = space(p)
  const fixture = stationAt(p, layout)
  const inTransit = (p.stage === 7 && p.part < 2) || (p.stage === 9 && p.lift !== order(p).length)
  if (!isDream(p) && !fixture) {
    if (inTransit) {
      if (tier === 1) return l('승강기가 닿은 발판을 확인하세요.', 'Check which platform touches the lift.')
      if (p.stage === 7 && p.part === 1 && p.lift === 2)
        return l('벽 엽서에서 빈 승강기를 불러오세요.', 'Recall the empty lift using the wall card.')
      return l('승강기 안의 고래 엽서를 펼치세요.', 'Open the whale card in the lift.')
    }
    if (tier === 1) {
      if (layout.exit)
        return p.stage === 10
          ? l('별 문 앞의 엽서가 깨어났어요.', 'The postcard at the star gate is awake.')
          : l(
              '지도에서 별이 있는 바닥까지 길을 거꾸로 따라가 보세요.',
              'Trace the route back from the star on your map.',
            )
      if (layout.fixtures.some((f) => f.type === 'wheel'))
        return l(
          '지도에서 청록색 톱니가 손잡이예요. 길이 이어지면 막혀 있던 곳에 발자국이 생겨요.',
          'The cyan cog on the map marks the wheel. When a crossing opens, footprints appear.',
        )
      if (layout.fixtures.length)
        return l(
          '지도에서 금색 봉투를 찾으세요. 엽서 속에서 한 일이 바깥길을 바꿔요.',
          'Look for the gold envelope on the map. Actions inside the postcard change the streets outside.',
        )
      return l(
        '지도에서 금색 동그라미가 남은 표식이에요. 그 면에서 금빛 띠를 지나면 자동으로 모여요.',
        'Gold circles on the map are missing marks. Walk across each gold band on its own surface to collect it.',
      )
    }
    return streetHint(p, ko)
  }
  if (fixture?.type === 'wheel') {
    if (splitControls(p)) {
      if (tier === 1)
        return l(
          '좌우 손잡이는 각각 한쪽 기호만 바꿔요. 다른 기호 쪽으로 걸어가 돌리세요.',
          'Each wheel changes one symbol. Walk to the side that does not match and turn it.',
        )
      const { index, target } = wheel(p)
      return roadCodes[index][0] !== roadCodes[target][0]
        ? l('왼쪽으로 이동해 왼쪽 손잡이를 돌리세요.', 'Move left and turn the left wheel.')
        : l('오른쪽으로 이동해 오른쪽 손잡이를 돌리세요.', 'Move right and turn the right wheel.')
    }
    if (tier > 1) {
      const { index, target } = wheel(p),
        turns = (target - index + 4) % 4
      return l(
        '손잡이를 ' + turns + '번 더 돌리면 길이 열려요.',
        'Turn the wheel ' + turns + ' more time' + (turns === 1 ? '' : 's') + ' to open the route.',
      )
    }
    if (p.stage === 9)
      return l('길 양끝의 기호 두 개를 모두 맞추세요.', 'Match the two marks at the ends of the road.')
  }
  if (p.stage === 6 && p.part === 0)
    return tier === 1
      ? l('작은 관의 모서리에서 방향을 바꿔야 해요.', 'Change direction at the elbow of the little tube.')
      : p.x === 0
        ? l('먼저 오른쪽 벽에서 깨어나세요.', 'Wake on the right wall first.')
        : l('이번에는 천장에서 깨어나세요.', 'This time wake on the ceiling.')
  if (p.stage === 6 && p.part === 1) {
    if (tier === 1)
      return l('편지는 모서리나 선반에 닿아야 멈춰요.', 'A letter stops only when it hits a wall or a shelf.')
    const path = route(p.x, p.y, boards[p.v])
    return tier === 2
      ? l('다음에 깨어날 면 ', 'Wake on this surface next ') + faceName(path[0] as Face, ko)
      : l('가장 짧은 경로  ', 'Shortest route  ') + [...path].map((f) => arrow[f as Face]).join('  ')
  }
  const target = goalFace(p)
  if (target) {
    const nested = p.stage === 8 || p.stage === 9
    if (tier > 1) {
      if (p.stage === 7 && p.part === 1 && p.lift === 2)
        return (
          l('빈 승강기를 다시 불러오세요. ', 'Recall the empty car. ') + faceName(adjacent(target, 2), ko)
        )
      if (nested && p.layer === 1 && p.bridge === (target === 'R' ? 1 : -1))
        return l('다리를 건너 이 면에서 깨세요. ', 'Cross the bridge and wake here. ') + faceName(target, ko)
      if (nested)
        return (
          l(
            '우표의 발판을 옮긴 뒤 엽서에서 다시 깨세요. ',
            'Shift the bridge in the stamp, then wake from the postcard. ',
          ) +
          (target === 'R' ? '→' : '←') +
          '   /   ' +
          arrow[target]
        )
      return l('이 면을 발밑에 두고 깨세요. ', 'Wake with your feet here. ') + faceName(target, ko)
    }
  }
  if (p.level === 23)
    return l('별이 있는 발판으로 승강기를 보내세요.', 'Guide the lift to the platform with the star.')
  return [
    l('은빛 발자국까지 걸어가서 벽을 디디세요.', 'At the silver footprints, step onto the adjoining wall.'),
    l('별관의 문과 고정된 문틀의 방향을 맞추세요.', 'Rotate the door on the annex to match the fixed frame.'),
    l(
      '길 양끝의 기호를 목표와 맞추세요. 두 걸쇠가 맞으면 길이 열려요.',
      'Match both ends of the road to the two symbols. Both latches must catch.',
    ),
    l('그림 속 별이 있는 면에 서서 돌아오세요.', 'Return while standing on the side with the star.'),
    l(
      '시선과 관계없이 발밑 방향으로 표찰이 떨어져요.',
      'The tag drops toward your feet, whichever way you look.',
    ),
    l('먼저 오른쪽으로 보낸 뒤 위쪽으로 보내세요.', 'First slide right, then up.'),
    l(
      '벽의 엽서는 빈 승강기만 움직여요. 함께 타려면 안에 있는 엽서로 들어가세요.',
      'The fixed card moves only the empty lift. Enter the card inside the lift to ride along.',
    ),
    l(
      '우표는 엽서 속의 발판을, 엽서는 바깥 셔터를 움직여요.',
      'The stamp moves the inner bridge. The postcard moves the shutters.',
    ),
    l(
      '왼쪽 다리는 천장까지 이어져요. 지도에서 별까지 이어지는 지붕을 찾아보세요.',
      'The left bridge gives access to the ceiling. Trace the roofs to the star on the map.',
    ),
    l(
      '내 소매에도 같은 소인이 있어요. 별을 향해 나 자신을 보내세요.',
      'The same mark is on my sleeve. Send yourself to the star.',
    ),
  ][p.stage - 1]
}
// Only a requested second clue names a crossing. Search from the current
// island so even a detour or a return from a locked door yields a useful hint.
function streetHint(p: State, ko: boolean) {
  const layout = space(p)
  const l = (a: string, b: string) => (ko ? a : b)
  const targets: Point[] = [...checkpoints(p).filter((_, i) => !(p.marks & (1 << i))), ...layout.fixtures]
  if (layout.exit && p.stage !== 10) targets.push({ face: 'D', s: gateS(p) })
  const first = pathAt(p, layout)
  const queue: [typeof first, Point?][] = [[first]]
  const seen = new Set([first])
  for (const [path, via] of queue) {
    const onPath = (a: Point) => a.face === path.face && a.s >= path.start && a.s <= path.end
    const target = targets.find(onPath)
    if (target) {
      // Cite a position relative to the map, since the player can look backwards.
      const gap = (via ?? target).s - p.s
      const metres = Math.round(Math.abs(gap))
      const where =
        Math.abs(gap) < 1.35
          ? l('현재 위치에서 ', 'Here, ')
          : gap < 0
            ? l('지도 왼쪽으로 약 ' + metres + 'm 가서 ', 'About ' + metres + ' m to the left on the map, ')
            : l(
                '지도 오른쪽으로 약 ' + metres + 'm 가서 ',
                'About ' + metres + ' m to the right on the map, ',
              )
      if (via) return where + l('이 면을 디뎌 보세요. ', 'step onto this face. ') + faceName(via.face, ko)
      if ('type' in target)
        return (
          where +
          (target.type === 'wheel'
            ? l('청록색 손잡이에 다가가세요.', 'approach the cyan wheel.')
            : l('엽서에 다가가세요.', 'approach the postcard.'))
        )
      return (
        where +
        (layout.exit
          ? l('문 가운데로 들어가세요.', 'walk through the middle of the gate.')
          : l('금빛 띠를 지나세요.', 'walk across the gold band.'))
      )
    }
    for (const q of layout.paths) {
      if (
        !seen.has(q) &&
        q.face === path.face &&
        q.x === path.x &&
        q.y === path.y &&
        q.start <= path.end &&
        path.start <= q.end
      ) {
        seen.add(q)
        queue.push([q, via])
      }
    }
    for (const e of layout.edges.filter(onPath)) {
      const face = adjacent(e.face, e.dir)
      const next = layout.paths.find((q) => q.face === face && e.s >= q.start && e.s <= q.end)
      if (next && !seen.has(next)) {
        seen.add(next)
        queue.push([next, via ?? { face, s: e.s }])
      }
    }
  }
  return l('지도에서 끊어진 길을 확인하세요.', 'Check the missing links on your map.')
}

// Only the opening crossing gets explicit coaching. Derive each cue from
// the same interaction zones as the simulation, so undo and either fork work.
export function firstLesson(p: State, stepped: boolean, mapSeen: boolean, layout = space(p)) {
  if (p.level !== 1 || p.done) return null
  if (!stepped) {
    const edge = edgeAt(p, layout)
    if (edge) return edge.dir < 0 ? 'left' : 'right'
    return atCrossing(p, layout) ? 'choose' : 'walk'
  }
  if (!p.marks && p.face === 'L' && p.s < checkpoints(p)[0].s) return 'band'
  if (!mapSeen && markCount(p) < checkpoints(p).length && !edgeAt(p, layout)) {
    // The right fork bypasses both marks. Offer the map up to its next junction.
    if (p.face === 'R' && !p.marks && layout.edges.some((e) => e.face === 'R' && e.s > p.s && !e.back))
      return 'map'
    if (p.marks && !atCrossing(p, layout) && p.face !== 'D') return 'map'
  }
  return null
}

export function guidance(p: State, ko: boolean, touch: boolean, layout = space(p)) {
  const l = (k: string, e: string) => (ko ? k : e)
  const device = stationAt(p, layout),
    edge = edgeAt(p, layout)
  const inside = isDream(p)
  const dual = device?.type === 'wheel' && splitControls(p)
  const side = controlSide(p)
  const names = {
    wheel: p.stage === 2 ? l('별관 회전', 'Turn annex') : l('도로 회전', 'Rotate road'),
    stamp: l('우표로 들어가기', 'Enter stamp'),
    fixed: l('벽 엽서', 'Wall card'),
    lift: l('탑승 엽서', 'Lift card'),
    card: l('엽서로 들어가기', 'Enter postcard'),
  }
  const name = dual
    ? side < 0
      ? l('왼쪽 손잡이', 'Left wheel')
      : side > 0
        ? l('오른쪽 손잡이', 'Right wheel')
        : ''
    : device
      ? names[device.type]
      : inside
        ? l('깨어나기', 'Wake up')
        : ''
  // Describe what is underfoot, not the move that solves it. Controls remain
  // available in the HUD; the letter holds opt-in, progressive clues.
  let message = ''
  let action = ''
  const crossing = atCrossing(p, layout)
  if (!inside && p.face === 'D' && p.s >= gateS(p) - 3.1 && !layout.exit) {
    const left = checkpoints(p).length - markCount(p)
    const pending = layout.fixtures[0]
    const needs = []
    if (left) needs.push(l(`표식 ${left}개`, `${left} mark${left === 1 ? '' : 's'}`))
    if (pending) needs.push(pending.type === 'wheel' ? l('손잡이', 'wheel') : l('엽서', 'postcard'))
    message = l('별 문 잠김 · ', 'Gate locked · ') + needs.join(' + ') + l(' 필요', ' needed')
  } else if (device) {
    message = name || l('좌우로 이동해 손잡이 선택', 'Move left or right to choose a wheel')
    if (device.type === 'wheel' && !dual) message = l('손잡이 · ', 'Wheel · ') + name
  } else if (!inside && crossing && !edge) message = l('중력 전환 지점', 'Gravity crossing')
  else if (p.stage === 1 && p.s < 1.6)
    message = touch
      ? l('지도에서 경로를 살펴보세요', 'Tap the map to plan a route')
      : l('Tab   전체 경로 지도', 'Tab   Full route map')
  else if (!inside && !edge) {
    // Identify nearby objects without pointing through a wall or naming the next turn.
    const path = pathAt(p, layout)
    const nearby = (q: Point) =>
      q.face === p.face && q.s >= path.start && q.s <= path.end && Math.abs(p.s - q.s) < 4
    if (checkpoints(p).some((q, i) => !(p.marks & (1 << i)) && nearby(q)))
      message = l('금빛 띠를 지나면 표식 수집', 'Cross the gold band to collect the mark')
    else if (layout.fixtures.some((q) => q.type === 'wheel' && nearby(q)))
      message = l('청록색 손잡이', 'Cyan wheel')
  }
  if (edge) action = faceName(adjacent(p.face, edge.dir), ko)
  const showMap = inside || !!device
  return {
    message,
    action,
    showMap,
    canStep: !!edge,
    canUse: !!name,
    atWheel: device?.type === 'wheel',
    name,
    inside,
  }
}
