import { sightScale, type Scope } from './sight'
import { captionLayout, captionStrip } from './captions'
import { bearing, nextShooter, impactDuration, recentImpacts } from './protection'
import { transition } from './entry'
import { Vector3, type PerspectiveCamera } from 'three'
import { partySignal, coachSignal, speaker, timedConversation, windowBeat, openings, interludes, departureLine, reunion, RadioLog, type Line } from './story'
import { chapters, hospital } from './chapters'
import { drawRoute } from './route-map'
import {
  clamp,
  transformationLength,
  phaseThresholds,
  missileAt,
  podRemaining,
  podRadius,
  distance,
  evacuationRoute,
  logbook,
  payphone,
  radio,
  rangeTargets,
  weapons,
  type Chapter,
  type Mission,
  type Notice,
  type Point,
} from './mission'

const messages: Record<Notice, [string, string]> = {
  mall: ['Shine the light into a drone lens to stun it.', '드론 렌즈에 손전등을 비추면 잠시 멈춥니다.'],
  fuse: ['Fuse secured. Follow the marker to the second fuse.', '첫 번째 퓨즈 연결 완료. 두 번째 퓨즈를 연결하세요.'],
  gate: ['Both circuits live. Find the west shelter.', '잠금 회로 복구 완료. 서쪽 대피소 문을 여세요.'],
  cross: ['Shutter open. Enter the transfer hall.', '셔터 개방. 환승홀로 이동하세요.'],
  street: ['Stay alongside the bus and protect it.', '버스 옆을 따라가며 차량을 보호하세요.'],
  escort: ['Road clear. Stay close to the bus.', '도로 확보. 버스 곁으로 이동하세요.'],
  ambush: ['Ambush! Destroy the drones attacking the bus.', '매복 공격! 버스를 공격하는 드론을 제거하세요.'],
  repair: ['Hull repaired.', '차체 수리 완료.'],
  bridge: [
    'Disable two pylons to drop the command drone’s shield.',
    '방어 장치 두 개를 꺼서 지휘 드론의 보호막을 해제하세요.',
  ],
  pylon: ['One pylon left. Move out of the red blast zone.', '남은 장치 한 곳. 붉은 폭발 범위에서 벗어나세요.'],
  unshielded: ['Shield down. Target the central eye.', '보호막 해제. 중앙의 렌즈를 노리세요.'],
  evac: ['All clear. Reach the extraction marker.', '구역 확보. 표시된 탈출 지점으로 이동하세요.'],
  intro: [
    'Hit the red optics. Keep moving when a laser locks on.',
    '붉은 렌즈를 노리세요. 레이저가 보이면 이동하세요.',
  ],
  alpha: ['Relay A online. Move north to relay B.', 'A 전력 복구 완료. 북쪽 B 배전반으로 이동하세요.'],
  bravo: ['Set switch C to route the train to Dongho.', '서쪽 C 전환기를 동호 방면으로 돌리세요.'],
  clear: ['Sector clear. Restore power at the marked relay.', '구역 확보. 표시된 배전반에서 전력을 복구하세요.'],
  secret: ['Track crew reached safety.', '선로 정비반이 안전한 곳으로 대피했습니다.'],
  supply: ['Field kit recovered  /  Health, ammo and grenade', '보급품 획득  /  체력, 탄약, 수류탄'],
  express: ['Express train passing. Use it as cover.', '통과 열차 진입. 열차를 엄폐물로 이용하세요.'],
  arriving: [
    'Last train approaching. Get to the marked door.',
    '마지막 열차가 들어옵니다. 표시된 출입문으로 이동하세요.',
  ],
  board: ['Doors open. Board the last train.', '출입문이 열렸습니다. 마지막 열차에 탑승하세요.'],
  empty: ['Out of ammo. Look for a green supply case.', '탄약 소진. 녹색 보급 상자를 찾으세요.'],
}
export const clock = (s: number) =>
  String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0')
const white = '#f3fcff',
  gold = '#ffc15e',
  red = '#ff5335',
  mint = '#66f1d3',
  dim = '#b7cbd0'
const v = new Vector3()
const markerOffsets = [0, -62, 62, -124, 124, -186, 186]
export function createHud(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  // Silhouettes in 40 x 16 logical units. Keep weapon bindings visible
  // without covering the playfield with a persistent selection wheel.
  const icons = [
    new Path2D('M0 6H8V4H14V1H21V4H30V6H39V8H28V9H19L22 14H17L14 10H12L10 15H7L8 9H5L0 12Z'),
    new Path2D('M8 2H32V6H23V10H17L15 15H9L12 6H8Z M18 6L17 9H22V6Z'),
    new Path2D('M1 7H13V4H15V7H39L32 11H15V14H13V11H1Z'),
  ]
  let w = 0,
    h = 0,
    scale = 1
  let largeCaptions = false
  let reducedFlashes = false
  let caption: ReturnType<typeof captionLayout> | undefined
  let captionKey = ''
  function setPreferences(large: boolean, reduced: boolean) {
    largeCaptions = large
    reducedFlashes = reduced
    caption = undefined
  }
  function resize(width: number, height: number) {
    caption = undefined
    const dp = Math.min(2, devicePixelRatio)
    canvas.width = width * dp
    canvas.height = height * dp
    scale = clamp(Math.min(width / 1150, height / 710), 0.75, 1.42)
    w = width / scale
    h = height / scale
    ctx.setTransform(scale * dp, 0, 0, scale * dp, 0, 0)
  }
  function text(
    t: string,
    x: number,
    y: number,
    size = 14,
    color = white,
    align: CanvasTextAlign = 'left',
    font = 'sans',
  ) {
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.font =
      font === 'title'
        ? size + 'px Anton, sans-serif'
        : 'bold ' + size + 'px ' + (font === 'mono' ? 'monospace' : 'Arial, sans-serif')
    ctx.fillStyle = color
    ctx.fillText(t, x, y)
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function line(x: number, y: number, X: number, Y: number, color: string, size = 1.5) {
    ctx.strokeStyle = color
    ctx.lineWidth = size
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.stroke()
  }
  const dialogue = timedConversation()
  const log = new RadioLog()
  let transmission: Line | undefined
  function subtitles(lineData: Line, ko: boolean, cinema: boolean, touch: boolean) {
    const body = lineData[ko ? 2 : 1]
    const label = speaker(lineData, ko)
    const key = (cinema ? 'c' : 'p') + (touch ? 't' : 'd') + label + body
    if (!caption || key !== captionKey) {
      captionKey = key
      caption = captionLayout(ctx, body, label, w, h, scale, cinema, touch, largeCaptions)
    }
    const { rows, size, labelSize, lineHeight, heading, pad, left, top, width, height } = caption
    const tone = lineData[0] === 'signal' ? gold : lineData[0] === 'log' ? '#ff9471' : mint
    ctx.save()
    ctx.shadowBlur = 0
    rect(left, top, width, height, largeCaptions ? '#020809f3' : '#040b10df')
    rect(left, top, 3, height, tone)
    text(label, left + pad + 4, top + pad + labelSize / 2, labelSize, tone)
    rows.forEach((row, i) => text(row, left + pad + 4, top + pad + heading + lineHeight * (i + 0.5), size))
    ctx.restore()
  }
  // A lock is attached to a fixed world position. This arc therefore
  // disappears as soon as the player dodges, even with their back turned.
  function lockWarnings(m: Mission, camera: PerspectiveCamera, r: number) {
    const pending = []
    for (const e of m.enemies) {
      if (e.charge < 0.07 || !m.threatensPlayer(e)) continue
      const a = Math.atan2(e.x - m.player.x, m.player.z - e.z) - m.yaw
      const projected = v.copy(e).project(camera)
      const hidden = projected.z > 1 || Math.abs(projected.x) > 0.98 || Math.abs(projected.y) > 0.98
      // In the open, rely on the telegraph on the drone itself. The
      // scope hides its head-up display, so keep the warning while aimed.
      const eta = (1 - e.charge) * m.windup(e)
      if (!hidden && m.aim < 0.55 && eta > 0.36) continue
      const sector = Math.round((a * 4) / Math.PI) & 7
      const previous = pending[sector]
      if (previous && previous.eta <= eta) continue
      pending[sector] = { a, e, hidden, eta }
    }
    for (const warning of pending) {
      if (!warning) continue
      const { a, e, hidden, eta } = warning
      const color = eta < 0.18 ? '#ff6042' : e.role === 'sniper' ? '#8bdaff' : '#ffc56a'
      ctx.save()
      ctx.translate(w / 2, h / 2)
      ctx.rotate(a)
      ctx.shadowBlur = 2
      ctx.globalAlpha = clamp(e.charge * 4) * (hidden ? 1 : 0.77)
      const arc = (span: number, width: number, tone: string) => {
        ctx.beginPath()
        ctx.arc(0, 0, r, -Math.PI / 2 - span, -Math.PI / 2 + span)
        ctx.strokeStyle = tone
        ctx.lineWidth = width
        ctx.stroke()
      }
      arc(0.216, 6, '#090d13b8')
      arc(0.209, 2, '#ffffff69')
      arc(0.209 * e.charge, 3.4, color)
      if (hidden) {
        // The double wedge identifies an incoming melee dive without
        // depending on colour vision or sound.
        for (let j = 0; j < (e.role === 'interceptor' ? 2 : 1); j++) {
          const y = -r - 11 - j * 7
          line(-6, y + 4, 0, y, color, 2.5)
          line(0, y, 6, y + 4, color, 2.5)
        }
      }
      ctx.restore()
    }
  }
  // Confirmed hits occupy a separate outer track from the thin, growing
  // lock arcs. Leave both the sight picture and the hit marker clear.
  function damageArcs(m: Mission, r: number) {
    for (const hit of recentImpacts(m)) {
      const age = (m.time - hit.at) / impactDuration
      const force = clamp(hit.amount / 32)
      const { attack, yaw } = hit
      const blast = attack === 'missile' || attack === 'strike' || attack === 'line' || attack === 'cross'
      const width = blast ? 0.26 : 0.175 + 0.067 * force
      const alpha = 1 - clamp((age - 0.24) / 0.76)
      ctx.save()
      ctx.translate(w / 2, h / 2)
      ctx.shadowBlur = 2
      ctx.globalAlpha = alpha * (reducedFlashes ? 0.78 : 1)
      // A direct blast has no azimuth. Use four short segments further
      // out instead of pointing to a fictitious attacker straight ahead.
      const radius = yaw === null ? r + 13 : r
      ctx.rotate(yaw === null ? Math.PI / 4 : yaw - m.yaw)
      for (let i = 0; i < (yaw === null ? 4 : 1); i++) {
        const half = yaw === null ? 0.099 : width
        const top = -Math.PI / 2
        const thick = 4 + 3 * force
        ctx.beginPath()
        ctx.arc(0, 0, radius, top - half, top + half)
        ctx.lineTo(6, -radius + thick)
        ctx.lineTo(0, -radius + thick + 3)
        ctx.lineTo(-6, -radius + thick)
        ctx.closePath()
        ctx.strokeStyle = '#1a080bda'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.fillStyle = '#ff4833'
        ctx.fill()
        if (attack === 'surge') {
          // Two crests for a surge, a fork for the diver, and a narrow
          // radial strike for a shot. Shapes survive reduced flashes.
          for (const dy of [2, 6]) line(-11, -radius + dy, 11, -radius + dy, '#ffedcd', 1.5)
        } else {
          const marks = blast ? 3 : attack === 'interceptor' ? 2 : 1
          const length = attack === 'sniper' ? 12 : 5
          for (let j = 0; j < marks; j++) {
            const x = (j - (marks - 1) * 0.5) * 5
            line(x, -radius - length, x, -radius + 3, '#ffedcd', attack === 'heavy' ? 4 : 2)
          }
        }
        ctx.rotate(Math.PI / 2)
      }
      ctx.restore()
    }
  }
  function campaign(m: Mission, camera: PerspectiveCamera, ko: boolean, touch: boolean) {
    const lang = (en: string, kr: string) => (ko ? kr : en)
    const x = w / 2,
      y = h / 2,
      small = w < 740 || h < 535,
      margin = small ? 17 : 33
    const {
      chapter,
      area: { supplies },
    } = m
    const scope: Scope | undefined = m.weapon === 'rifle' && m.parts.optic === 'standard'
      ? camera.userData.scope
      : undefined
    // In short landscape views, fit the boss bar and both warning rows
    // above the lens by using the centre column normally taken by the compass.
    const compactBoss = chapter === 5 && !!m.boss && h < 535 && w >= 720
    // Reserve both rows of a combined attack. A route diamond is 32 px
    // across and its distance label extends 37 px below the anchor.
    let warningTop = Infinity
    let warningBottom = -Infinity
    let warningHalfWidth = 0
    let task =
      m.power === 2
        ? m.canBoard
          ? lang('Board the train', '열차 탑승')
          : lang('Hold the platform', '승강장 방어')
        : m.clear
          ? lang('Restore relay ', '배전반 복구  ') + (m.power ? 'B' : 'A')
          : lang('Eliminate drones', '보안 드론 제거') + (m.enemies.length ? '  ·  ' + m.enemies.length : '')
    let head =
      m.power === 2
        ? 'EXTRACTION    ' + clock(Math.ceil(m.eta))
        : 'RELAY  ' + (m.power ? 'B' : 'A') + '    /    0' + (m.power + 1) + ' – 03'
    let symbol = ['A', 'B', '↑'][m.power]
    if (chapter === 1 && !m.power && (m.time < 15 || m.clear)) {
      const instruction = m.clear
        ? touch
          ? lang('Approach A and tap ◈', 'A에 접근해 ◈ 누르기')
          : lang('Move up to A and press E', 'A에 접근해 E 누르기')
        : m.enemies.some((e) => e.target && e.charge > 0.02)
          ? lang('Shoot the lens to break lock', '렌즈를 쏴서 조준 차단')
          : !m.shots
            ? touch
              ? lang('Drag to aim, tap to fire', '오른쪽 드래그로 조준 후 사격')
              : lang('Aim with your mouse  ·  Click to fire', '마우스로 조준  ·  좌클릭 사격')
            : touch
              ? lang('Step away from the warning arc', '경고 호가 사라지도록 옆으로 이동')
              : lang('A / D  ·  Break the red arc', 'A / D  ·  경고 표시를 벗어나세요')
      text(instruction, margin + 13, margin + 58, 13, mint)
    }
    if (chapter === 1 && m.power === 2) {
      if (!m.routed) {
        head = 'SIGNAL   C   /   03 – 03'
        task = lang('Set the track to Dongho', 'C 전환기에서 동호 방면으로 변경')
        symbol = 'C'
      } else if (!m.canBoard) {
        task = lang('Hold for the last train', '막차가 올 때까지 승강장 방어')
        if (m.eta > 10 && (!m.recovered || !m.logRead))
          text(
            lang('Optional  ·  ', '선택  ·  ') +
              [!m.recovered && lang('Radio', '무전 수신'), !m.logRead && lang('Recorder / kit', '기록기와 구급품')]
                .filter(Boolean)
                .join('   /   '),
            margin + 13,
            margin + 56,
            13,
            mint,
          )
      }
    }
    if (chapter === 2) {
      head = 'FUSE   ' + m.power + ' / 2     ' + (m.flashlight ? '◉ ON' : '○ OFF') + (touch ? '' : '   [L]')
      task = lang('Reconnect fuse ', '퓨즈 연결  ') + (m.power + 1)
      symbol = String(m.power + 1)
      if (m.power === 2) {
        head = 'EXIT  04    /    ' + (m.flashlight ? '◉ ON' : '○ OFF') + (touch ? '' : '   [L]')
        symbol = m.evacArrived ? '↑' : '+'
        const state = partySignal(m)
        const gap = distance(m.player, m.evacPosition)
        const alone = state === 'lost'
        const danger = state === 'cover'
        const dark = state === 'dark'
        task = !state
          ? lang('Open the west shelter', '서쪽 대피소 개방')
          : danger
            ? lang('Clear the aisle  ·  ', '통로 확보  ·  ') + m.enemies.length
            : state === 'stairs'
              ? m.eta > 0
                ? lang('Opening shutter  ', '셔터 개방 중  ') + clock(Math.ceil(m.eta))
                : lang('Enter the transfer hall', '동호 환승홀로 이동')
              : dark
                ? lang('Turn the flashlight on', '손전등 켜기')
                : alone
                  ? lang('Get closer than 9 m', '대피자에게 9m 안쪽으로 접근')
                  : gap >= 7
                    ? lang('Slow down for the group', '속도를 줄여 주세요')
                    : lang('Guide three people to Exit 4', '세 명을 4번 출구로 안내')
        if (state && !m.evacArrived) {
          const color = danger ? red : alone || dark || gap >= 7 ? gold : mint
          // The route already has a diamond. The compass keeps the party
          // in sight while aiming, with room for the checkpoint underneath.
          const y = margin + 62
          if (w < 540 || m.checkpointFlash <= 0) {
            rect(margin + 7, y - 15, 168, 30, '#03101cd1')
            bearing(ctx, margin + 24, y, m, m.evacPosition, color)
            const label = danger
              ? lang('HOLDING', '매복 경보')
              : dark || alone
                ? lang('WAITING', '대기 중')
                : lang('FOLLOWING', '동행 중')
            text(label, margin + 44, y - 2, 12, color)
            text(gap.toFixed(1) + ' m', margin + 165, y - 2, 12, white, 'right', 'mono')
            rect(margin + 44, y + 8, 121, 2, '#425265')
            rect(margin + 44, y + 8, (121 * m.evacStep) / (evacuationRoute.length - 1), 2, color)
          }
        }
      }
    }
    const doubleJump = touch ? lang('JUMP ×2', '점프 ×2') : 'SPACE ×2'
    const nextStep = String(Math.min(m.stepIndex + 2, 3))
    if (chapter === 3) {
      head =
        'EXIT  04    /    ' +
        (m.freedom === 1 ? lang('WAVE  ', '공격  ') + Math.max(1, m.wave) + ' / 3' : lang('RESCUE', '인질 구조'))
      task = !m.freedom
        ? lang('Start the manual release', '감시망 수동 해제 시작')
        : m.freedom === 2
          ? lang('Regroup at Exit 4', '4번 출구로 집결')
          : m.enemies.length
            ? lang('Defend the crew  ·  ', '구조대 보호  ·  ') + m.enemies.length
            : lang('Watch both entrances', '양쪽 출입구 경계')
      symbol = m.freedom === 2 ? '4' : m.freedom === 1 ? '+' : 'E'
    }
    if (chapter === 4) {
      head = '07    /   ' + lang('AMBUSH  ', '매복  ') + m.ambush + ' / 5     ' + lang('REPAIR  ', '수리  ') + m.repairs
      const signal = coachSignal(m)
      task =
        signal === 'finish'
          ? lang('Return to bus', '버스로 복귀')
          : signal === 'attack'
            ? lang('Clear ambush  ·  ', '매복 제거  ·  ') + m.enemies.length
            : signal === 'lane'
              ? lang('Step to either side', '버스 옆으로 비켜서기')
              : signal === 'regroup'
                ? lang('Return within 10 m', '버스 10m 이내로 복귀')
                : lang('Escort the bus', '버스 호위')
      symbol = '✚'
      if (signal === 'gate') {
        head = m.boots ? lang('JUMP BOOTS', '구조용 부츠') + '    /    ' + doubleJump : lang('ROADBLOCK', '도로 차단')
        task = !m.boots
          ? lang('Equip the jump boots', '2단 점프 부츠 장착')
          : m.stepIndex === 2
            ? lang('Use the switch', '차단기 수동 개방')
            : lang('Climb the platforms  ', '발판 오르기  ') + nextStep + ' / 3'
        symbol = !m.boots ? '↑' : m.stepIndex === 2 ? 'E' : nextStep
      }
    }
    const pod = m.pods[0]
    const detour = m.podDetour
    if (chapter === 3 || chapter === 4) {
      const hall = chapter === 3
      const health = hall ? m.hostageHP : m.busHP
      const by = margin + 85
      const bw = Math.min(360, Math.max(255, w * 0.49))
      const col = health > 55 ? mint : health > 30 ? gold : red
      const shooter = nextShooter(m)
      const signal = coachSignal(m)
      const returnToBus = signal === 'regroup' || signal === 'finish'
      const showBearing = !!pod || !!shooter || returnToBus || signal === 'lane'
      const result = m.podResult
      const hit = m.lastCoachHit
      const loss = hit && hit.at > m.repairAt && m.time - hit.at < 1.25 ? hit : undefined
      const fixed = m.repairAt >= 0 && (hit?.at ?? -1) <= m.repairAt && m.time - m.repairAt < 1.45
      const color = pod ? (pod.age < pod.flight ? gold : red)
        : shooter || result < 0 ? red : result > 0 ? mint : showBearing ? gold
        : loss ? red : fixed ? mint : white
      const label = hall
        ? m.freedom === 2
          ? lang('CREW SAFE', '구조대 확보')
          : lang('CREW ×3', '인질  3명')
        : lang('BUS 07', '구조 07호')
      if (pod) {
        if (detour) {
          task = detour.z < m.busZ ? lang('Round the front', '버스 앞으로 우회') : lang('Round the rear', '버스 뒤로 우회')
        } else if (!m.canSee(m.player, pod)) task = lang('Move around cover', '엄폐물 옆으로 이동')
        else task = m.weapon === 'knife' ? lang('Cut the pod', '칼로 파쇄기 제거') : lang('Shoot the red core', '빨간 코어 사격')
      }
      const countdown = pod ? (Math.ceil(podRemaining(pod) * 10) / 10).toFixed(1) : ''
      let status = ''
      if (pod) status = lang('POD ', '파쇄기 ') + countdown + 's'
      else if (shooter) status = lang('BREAK LOCK', '조준 차단')
      else if (result) status = result > 0 ? lang('POD CLEAR', '파쇄기 제거') : lang('POD HIT', '파쇄기 폭발')
      else if (returnToBus) status = m.busGap.toFixed(1) + ' m'
      else if (signal === 'lane') status = lang('MOVE ASIDE', '진로 확보')
      else if (loss) status = loss.x < 0 ? lang('LEFT HIT', '좌측 피격') : lang('RIGHT HIT', '우측 피격')
      else if (fixed) status = lang('PATCHED', '수리 완료')
      else if (!hall && m.busHP < 65 && m.repairs > 0) status = lang('REPAIR', '수리 필요')
      rect(x - bw / 2 - 10, by - 29, bw + 20, 48, '#030810c9')
      if (showBearing) {
        const rally =
          signal === 'lane' ? { x: m.player.x < 0 ? -3 : 3, y: 1.3, z: m.player.z } : { x: 0, y: 1.3, z: m.busZ }
        bearing(
          ctx,
          x - bw / 2 + 9,
          by - 14,
          m,
          detour ?? pod ?? shooter ?? rally,
          detour ? gold : color,
          pod ? clamp(podRemaining(pod) / pod.fuse) : shooter?.charge,
        )
      }
      text(label + (status ? '   /   ' + status : ''), x - bw / 2 + (showBearing ? 28 : 0), by - 13, 13, color)
      text(Math.ceil(health) + '%', x + bw / 2, by - 13, 15, col, 'right', 'mono')
      rect(x - bw / 2, by, bw, 7, '#491a1c')
      rect(x - bw / 2, by, (bw * health) / 100, 7, col)
      // Keep the won or lost section visible long enough to read on a
      // glance. The real health and any live pod countdown stay immediate.
      if (loss || fixed) {
        const change = loss ? loss.damage : health - m.repairFrom
        const start = loss ? health : m.repairFrom
        const age = m.time - (loss?.at ?? m.repairAt)
        ctx.save()
        ctx.globalAlpha *= clamp((1.25 - age) / 0.5)
        rect(x - bw / 2 + (bw * start) / 100, by, (bw * change) / 100, 7, loss ? red : '#ecfff7')
        ctx.restore()
      }
      for (let i = 1; i < 10; i++) rect(x + bw * (i / 10 - 0.5), by, 1.5, 7, '#09151ccc')
    }
    if (chapter === 5) {
      const relay = (m.rebootPylon >= 0 ? m.rebootPylon : m.power) === 0 ? 'A' : 'B'
      head = 'PHASE   0' + (m.bossPhase + 1) + '    /    SHIELD   ' + (2 - m.power) + ' / 2'
      symbol = m.power < 2 ? relay : '↑'
      task =
        m.power < 2
          ? (m.rebootPylon >= 0
              ? lang('Overload relay ', '재가동 장치 과부하  ')
              : lang('Disable relay ', '전력 장치 차단  ')) + relay
          : m.boss
            ? lang('Destroy command drone', '지휘 드론 격추')
            : lang('Signal bus 07 at the north end', '북단에서 07호에 신호 보내기')
      if (m.boss && m.power === 2 && m.bossPhase === 2) {
        head = 'PHASE   03    /    ' + doubleJump
        task = m.coreExposed
          ? lang('Fire at the exposed core', '노출된 코어 사격')
          : lang('Climb fallen steel  ', '무너진 철골 오르기  ') + nextStep + ' / 3'
        symbol = m.coreExposed ? '!' : nextStep
      }
      if (m.boss) {
        const by = margin + (compactBoss ? 32 : 84)
        const bw = compactBoss ? Math.min(306, w - 438) : Math.min(350, w * 0.54)
        const hp = m.boss.hp / m.boss.maxHp
        rect(x - bw / 2, by, bw, 5, '#140d0eaa')
        let trail = hp
        for (const hit of m.wardenHits) {
          if (hit.kind !== 'hull' && hit.kind !== 'core') continue
          const delay = clamp((m.time - hit.time - 0.14) / 0.39)
          trail = Math.max(trail, hp + (hit.before / m.boss.maxHp - hp) * (1 - delay * delay))
        }
        if (trail > hp) rect(x + bw * (hp - 0.5), by, bw * (trail - hp), 5, '#ffda9c')
        rect(x - bw / 2, by, bw * hp, 5, !m.coreExposed ? mint : red)
        text(
          (m.rebootPylon >= 0
            ? lang('REPAIRING', '자가 수리 중')
            : m.power < 2
              ? lang('SHIELDED', '보호막 가동')
              : !m.coreExposed
                ? lang('ARMOURED', '장갑 폐쇄')
                : m.bossPhase === 2
                  ? lang('CORE OPEN', '코어 노출')
                  : 'WARDEN') +
            '    ' +
            Math.max(1, Math.round(100 * hp)) +
            '%',
          x,
          by - 13,
          12,
          white,
          'center',
          'mono',
        )
        for (const fraction of phaseThresholds) rect(x + bw * (fraction - 0.5) - 1, by - 1, 2, 7, '#151211')
        const { active, attack, direction, vertical, pulse, eta, horizon, lead, pace } = m.evasion
        const result = !active && m.surgeResult && m.time - m.surgeTime < 0.67
        if (active || result) {
          const imminent = pace === 'stop' || eta < (pulse ? lead : 0.68)
          const color = result
            ? m.surgeResult === 'clear'
              ? mint
              : red
            : pulse
              ? pace === 'stop' ? gold : '#83f4ff'
              : attack
                ? '#ff9161'
                : gold
          const key = touch ? lang('JUMP', '점프') : 'SPACE'
          const warningLabel = () => {
            if (pace === 'stop') return touch ? lang('RELEASE STICK', '스틱 놓기') : lang('RELEASE MOVEMENT', '이동 키 놓기')
            if (pace === 'run') return lang('KEEP RUNNING', '계속 달리기')
            if (result) {
              if (m.surgeResult === 'clear') return lang('SURGE CLEARED', '충격파 회피')
              if (m.surgeResult === 'boost') return lang('USE THE SECOND JUMP', '공중에서 한 번 더 점프하세요')
              return lang('SURGE HIT', '충격파 피격')
            }
            if (pulse) {
              if (m.boosted) return lang('BOOST ENGAGED', '공중 추진 중')
              if (imminent) return m.grounded ? lang('JUMP NOW', '지금 점프') : lang('JUMP AGAIN', '한 번 더 점프')
              if (!m.grounded) return lang('WAIT TO BOOST', '추진 대기')
              return vertical ? lang('GET READY', '점프 준비') : lang('SURGE INBOUND', '충격파 접근')
            }
            if (attack === 'strike') return lang('EVADE STRIKE', '폭격 회피')
            if (attack !== 'missile') return lang('SALVO  /  KEEP MOVING', '연속 폭격  /  계속 이동')
            return m.aim >= 0.8 && m.weapon !== 'knife' && m.ammo > 0
              ? lang('SHOOT / DODGE', '요격 / 회피')
              : lang('DODGE MISSILE', '미사일 회피')
          }
          const label = warningLabel()
          const countdown = Number.isFinite(eta)
          const width = Math.min(result ? 238 : 306, w - 48)
          const inset = scope ? Math.max(0, h * scope.radius + 28 - 69) * m.aim : 0
          // Leaving this strip just above the sight hid the launch tubes
          // and the climbing rockets. Dock it below the health gauge
          // throughout the salvo so it never jumps between targets.
          const dock = by + (pulse && direction !== undefined ? 64 : 41)
          const navigating = m.rebootPylon >= 0 || (m.bossPhase === 2 && !m.coreExposed)
          const cy = m.missiles.length || navigating ? dock : Math.max(dock, y - 69 - inset)
          warningTop = cy - (pulse && direction !== undefined ? 48 : 17)
          warningBottom = cy + 23
          warningHalfWidth = width / 2
          const left = x - width * 0.5,
            right = left + width
          ctx.save()
          ctx.translate(0, cy)
          if (result) ctx.globalAlpha = clamp((0.67 - (m.time - m.surgeTime)) * 5)
          rect(left, -17, width, 34, imminent ? '#040e16fa' : '#041019de')
          rect(left, -17, 3, 34, color)
          if (pulse) {
            for (let i = 0; i < 2; i++) {
              const top = 4 - i * 9
              const c = (i === 0 ? !m.grounded : m.boosted)
                ? mint
                : imminent && (m.grounded ? i === 0 : i === 1)
                  ? white
                  : '#437489'
              line(left + 13, top + 5, left + 20, top, c, 3)
              line(left + 20, top, left + 27, top + 5, c, 3)
            }
            text(label, left + 37, 0, imminent ? 16 : 14, color)
            if (!m.boosted && !pace) {
              const tag = key + (imminent || !m.grounded ? '' : ' ×2')
              const sx = right - (countdown ? 55 : 10)
              const tw = tag.length * 7.6 + 12
              rect(sx - tw, -10, tw, 20, imminent ? color : '#123341')
              text(tag, sx - tw * 0.5, 0.5, 12, imminent ? '#021117' : white, 'center', 'mono')
            }
          }
          if (direction !== undefined) {
            ctx.save()
            if (pulse) {
              // Preserve both actions during a combined surge and barrage.
              // Anchor the escape cue to the left of the timer, away from
              // the reticle and clear of the boss health strip.
              ctx.translate(0, -34)
              rect(left, -14, touch ? 185 : 237, 28, '#1a0b07ee')
              rect(left, -14, 3, 28, '#ff9161')
            }
            ctx.save()
            ctx.translate(left + 23, 0)
            ctx.rotate(direction)
            line(0, 10, 0, -10, white, 3.3)
            line(-8, -2, 0, -10, white, 3.3)
            line(8, -2, 0, -10, white, 3.3)
            ctx.restore()
            const movement = ['W', 'W+D', 'D', 'S+D', 'S', 'S+A', 'A', 'W+A'][
              (Math.round((direction * 4) / Math.PI) + 8) % 8
            ]
            text(pulse ? lang('EVADE', '동시 회피') : label, left + 44, 0, pulse ? 14 : 16, pulse ? '#ff9161' : color)
            if (!touch) {
              rect(right - (pulse ? 130 : 108), -10, 51, 20, '#ffd6b4')
              text(movement, right - (pulse ? 104.5 : 82.5), 0.5, 14, '#1d1005', 'center', 'mono')
            }
            ctx.restore()
          } else if (!pulse) text(label, x - (countdown ? 21 : 0), 0, 15, color, 'center')
          if (countdown) {
            text(Math.max(0.1, eta).toFixed(1) + 's', right - 8, 0, 14, white, 'right', 'mono')
            rect(left, 17, width, 3, '#041018ee')
            rect(left, 17, width * clamp(eta / horizon), 3, color)
            if (pulse) rect(left + width * (lead / horizon) - 1, 14, 2, 9, white)
          }
          ctx.restore()
        }
      }
    }
    rect(margin, margin, 3, 43, gold)
    text(head, margin + 13, margin + 7, 12, gold, 'left', 'mono')
    text(task, margin + 13, margin + 32, small ? 16 : 19)
    if (m.checkpointFlash > 0 && w >= 540) {
      ctx.save()
      ctx.globalAlpha = clamp(m.checkpointFlash * 2) * clamp((2.1 - m.checkpointFlash) * 6)
      const sy = margin + (m.boots && w >= 740 ? 85 : 61)
      line(margin + 13, sy, margin + 17, sy + 4, mint, 2)
      line(margin + 17, sy + 4, margin + 25, sy - 5, mint, 2)
      text(lang('CHECKPOINT', '체크포인트 도달'), margin + 33, sy, 12, mint)
      ctx.restore()
    }
    if (m.boots && w >= 740) {
      const color = m.boosted ? dim : !m.grounded ? gold : mint
      const landed = m.landingStep >= 0 && m.time - m.landedAt < 0.85 && m.stepIndex === m.landingStep
      for (let j = 0; j < 2; j++) {
        const sy = margin + 64 - j * 5
        line(margin + 13, sy, margin + 19, sy - 3, color, 2)
        line(margin + 19, sy - 3, margin + 25, sy, color, 2)
      }
      text(
        m.boosted
          ? lang('BOOST SPENT', '착지 시 충전')
          : !m.grounded
            ? lang('JUMP AGAIN', '공중 점프 가능')
            : landed
              ? '0' + (m.landingStep + 1) + lang('  /  RECHARGED', ' 착지  ·  충전 완료')
              : lang('BOOTS READY', '부츠 준비'),
        margin + 33,
        margin + 61,
        12,
        color,
      )
    }
    if (w >= 790 && !compactBoss) {
      const yaw = (m.yaw * 180) / Math.PI
      for (let a = Math.round(yaw / 5) * 5 - 35; a < yaw + 36; a += 5) {
        const tx = x + (a - yaw) * 4.7
        ctx.globalAlpha = 1 - clamp(Math.abs(yaw - a) / 40)
        line(tx, margin - 4, tx, margin + (a % 15 === 0 ? 6 : 1), white)
        if (a % 15 === 0) {
          const d = ((a % 360) + 360) % 360
          text(
            ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][d / 45] || String(d),
            tx,
            margin + 18,
            12,
            white,
            'center',
            'mono',
          )
        }
      }
      ctx.globalAlpha = 1
      rect(x - 1, margin - 10, 2, 9, gold)
      text(
        '0' + chapter + '   /   ' + chapters[chapter].title[ko ? 1 : 0].toUpperCase(),
        x,
        margin + 40,
        11,
        dim,
        'center',
      )
    }
    const radarX = w - margin - (touch ? 92 : 48),
      radarY = margin + 44
    // Player-up radar. Capped contacts at the rim guide the player to distant drones.
    if (w > 640) {
      ctx.save()
      ctx.translate(radarX, radarY)
      ctx.beginPath()
      ctx.arc(0, 0, 47, 0, Math.PI * 2)
      ctx.fillStyle = '#04131990'
      ctx.fill()
      ctx.strokeStyle = '#c1f3ff72'
      ctx.lineWidth = 1
      ctx.stroke()
      line(-34, -34, 0, 0, '#9ad3e844')
      line(34, -34, 0, 0, '#9ad3e844')
      text('▲', 0, 0, 12, white, 'center')
      function ping(p: Point, color: string, size: number) {
        const angle = Math.atan2(p.x - m.player.x, m.player.z - p.z) - m.yaw
        const r = clamp(distance(m.player, p) * 1.6, 0, 42)
        rect(Math.sin(angle) * r - size / 2, -Math.cos(angle) * r - size / 2, size, size, color)
      }
      for (const e of m.enemies) ping(e, red, 5)
      if (chapter === 1 && m.routed) {
        if (!m.logRead) ping(logbook, mint, 4)
        if (!m.recovered) ping(radio, mint, 4)
      }
      for (const shot of m.missiles) {
        if (shot.track && shot.progress < 0) continue
        ping(shot.at, shot.progress > 0.65 ? red : gold, 7)
      }
      ping(detour ?? m.destination, gold, 6)
      if (pod) ping(pod, pod.age < pod.flight ? gold : red, 9)
      ctx.restore()
    }
    const project = (p: Point, dy: number) => v.set(p.x, p.y + dy, p.z).project(camera)
    // The view, weapon and HUD are separate passes. Clip the marks to
    // the same circular glass and fade them out as the gun crosses it.
    function interceptMark(pos: Vector3) {
      const dx = x * pos.x, dy = -y * pos.y
      const gain = scope && m.aim > 0.88 ? sightScale(scope, dx / h, dy / h) : 1
      if (!gain) return 0
      ctx.save()
      if (scope && gain > 1) {
        ctx.beginPath()
        ctx.arc(x, y, h * scope.radius * 0.97, 0, 2 * Math.PI)
        ctx.clip()
      }
      ctx.translate(x + dx * gain, y + dy * gain)
      if (scope) ctx.globalAlpha *= clamp(Math.abs(m.aim - 0.88) / 0.1)
      return gain
    }
    if (m.weapon !== 'knife') {
      for (const shot of m.missiles) {
        if (shot.progress < 0.08) continue
        const centre = missileAt(shot)
        const pos = project(centre, 0)
        if (pos.z > 1 || Math.abs(pos.x) > 0.98 || Math.abs(pos.y) > 0.89 || !m.missileVisible(centre)) continue
        const gain = interceptMark(pos)
        if (!gain) continue
        const r = clamp(h * 0.22 * gain / distance(m.player, centre) / Math.tan(camera.fov * Math.PI / 360) + 5, 10, h * 0.1)
        ctx.globalAlpha *= clamp((shot.progress - 0.08) * 18)
        for (const sign of [-1, 1]) {
          const edge = sign * r
          ctx.beginPath()
          ctx.moveTo(edge - sign * 3.5, -6)
          ctx.lineTo(edge, -4)
          ctx.lineTo(edge, 4)
          ctx.lineTo(edge - sign * 3.5, 6)
          ctx.strokeStyle = '#260d06bb'
          ctx.lineWidth = 3.3
          ctx.stroke()
          ctx.strokeStyle = '#ffd390'
          ctx.lineWidth = 1.6
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    const pending: { p: Point; t: string; color: string }[] = []
    const occupied: { x: number; y: number }[] = []
    function marker(p: Point, t: string, color: string) {
      if (m.aim > 0.75) return
      // Behind the player all contacts on one side project to the same
      // spot. Place urgent threats first, then the route and supplies.
      if (color === red) pending.unshift({ p, t, color })
      else pending.push({ p, t, color })
    }
    function drawMarker({ p, t, color }: (typeof pending)[number]) {
      const pos = project(p, 1.15)
      const back = pos.z > 1
      const side = Math.sin(Math.atan2(p.x - m.player.x, m.player.z - p.z) - m.yaw)
      const column = back ? (side < 0 ? 36 : w - 36) : clamp((1 + pos.x) * x, 36, w - 36)
      const edge = column === 36 || column === w - 36
      const min = margin + (chapter >= 3 ? 127 : 106)
      const max = h - 115
      const anchor = back ? y : clamp((1 - pos.y) * y, min, max)
      const freeRow = (sx: number) => {
        for (const offset of markerOffsets) {
          const sy = clamp(anchor + offset, min, max)
          if (Math.abs(sx - x) < warningHalfWidth + 26 && sy + 41 > warningTop && sy - 21 < warningBottom) continue
          if (Math.abs(sx - x) < 30 && sy + 41 > y - 19 && sy - 21 < y + 19) continue
          if (occupied.every((entry) => Math.abs(entry.x - sx) >= 62 || Math.abs(entry.y - sy) >= 59)) return sy
        }
      }
      // A short phone display can fit only three labels down one edge.
      // Try an adjacent column before dropping an optional supply marker.
      let sx = column
      let sy = freeRow(sx)
      if (sy === undefined) {
        sx += column < x ? 68 : -68
        sy = freeRow(sx)
        if (sy === undefined) return
      }
      occupied.push({ x: sx, y: sy })
      const overSight = Math.abs(column - x) < 32 && Math.abs(anchor - y) < 30
      if (!edge && !overSight && (sx !== column || sy !== anchor)) {
        ctx.save()
        ctx.globalCompositeOperation = 'destination-over'
        line(column, anchor, sx, sy, '#d6ecf077', 1)
        ctx.restore()
      }
      ctx.save()
      ctx.globalAlpha = 0.94 - 0.6 * m.aim
      ctx.translate(sx, sy)
      ctx.rotate(Math.PI / 4)
      rect(-11, -11, 22, 22, '#061012cf')
      ctx.strokeStyle = color
      ctx.lineWidth = 1.8
      ctx.strokeRect(-11, -11, 22, 22)
      ctx.rotate(-Math.PI / 4)
      text(t, 0, 1, 14, color, 'center')
      // The escort radius runs from the nearest point on the vehicle.
      const bus = p === destination && chapter === 4 && !m.atGate
      const metres = p === detour
        ? Math.hypot(m.player.x - p.x, m.player.z - p.z)
        : bus ? m.busGap : distance(m.player, p)
      text(metres.toFixed(bus || p === m.evacPosition ? 1 : 0) + ' m', 0, 29, 12, white, 'center', 'mono')
      if (edge) text(column < x ? '‹' : '›', column < x ? -25 : 25, 0, 26, color, 'center')
      ctx.restore()
    }
    const destination = m.destination
    const offscreen = (p: Point) => {
      const pos = project(p, 0)
      return pos.z > 1 || Math.abs(pos.x) > 0.98 || Math.abs(pos.y) > 0.98
    }
    const hiddenPod = pod && (offscreen(pod) || !m.canSee(m.player, pod))
    if (pod) {
      if (detour) marker(detour, '↑', gold)
      else if (hiddenPod) marker(pod, '!', red)
    } else if (chapter === 5 && m.rebootPylon >= 0) {
      // The raised A/B lamp owns the last metres of the approach. Keep
      // the bearing if a beam, barrier or the warning strip hides it.
      const range = Math.hypot(destination.x - m.player.x, destination.z - m.player.z)
      const readable = (target: Point) => {
        const pos = project(target, 0)
        if (pos.z > 1 || Math.abs(pos.x) > 0.84 || Math.abs(pos.y) > 0.73) return false
        const sy = (1 - pos.y) * y
        return Math.abs(pos.x * x) > warningHalfWidth + 28 || sy < warningTop - 26 || sy > warningBottom + 26
      }
      const lamp = { x: destination.x, y: 2.846, z: destination.z }
      const near = range < 3.7 && readable(destination)
      // Aim just above the housing to avoid testing against its own box.
      if (range > 9 || !(near || readable(lamp)) || !m.canSee(m.player, lamp)) marker(destination, symbol, gold)
    } else if (destination === m.boss) {
      if (offscreen(destination)) marker(destination, '!', red)
    } else if (
      (chapter === 4 && m.atGate && m.boots && m.stepIndex < 2) ||
      (chapter === 5 && m.boss && m.power === 2 && m.bossPhase === 2 && !m.coreExposed)
    ) {
      // Hand off to the physical edge lights at jumping distance. A
      // floating number here can appear to label the platform behind it.
      // Keep a bearing for a turn away, even right under the next ledge.
      const face = project(destination, 0.15)
      const near = Math.hypot(destination.x - m.player.x, destination.z - m.player.z) < 5.6
      if (!near || face.z > 1 || Math.abs(face.x) > 0.86 || Math.abs(face.y) > 0.87)
        marker(destination, symbol, gold)
    } else if (chapter === 4 && m.enemies.length && m.busGap < 8) {
      // A drone may be hidden behind the bus. Point at the closest threat
      // when no contact is visible, even on displays without a radar.
      if (!nextShooter(m) && !m.enemies.some((e) => !offscreen(e) && m.canSee(m.player, e))) {
        const threat = m.enemies.reduce((a, b) => (distance(m.player, a) < distance(m.player, b) ? a : b))
        marker(threat, '!', red)
      }
    } else if (
      chapter === 4 && !m.atGate
        ? m.busGap > 2.5
        : !(chapter === 3 && m.freedom === 1) && distance(destination, m.player) > 2.55
    )
      marker(destination, symbol, gold)
    const knife = m.weapon === 'knife'
    if (!knife && !m.reserve && m.ammo < 10) {
      const stock = supplies
        .filter((p, j) => !m.collected.has(j))
        .sort((a, b) => distance(a, m.player) - distance(b, m.player))
      if (stock.length) marker(stock[0], '+', mint)
    }
    if (chapter === 1 && !m.recovered && (m.routed || distance(m.player, radio) < 10) && m.nearby !== 'radio')
      marker(radio, '?', mint)
    if (chapter === 1 && m.routed && !m.logRead && m.nearby !== 'logbook') marker(logbook, '+', mint)
    if (chapter === 2) {
      const elapsed = m.time - m.phoneAt
      if (m.phoneAt >= 0 && elapsed < 5) {
        marker(payphone, elapsed < 3 ? String(Math.ceil(3 - elapsed)) : '♪', mint)
      } else if (
        m.phoneAt < 0 && m.power < 2 && m.nearby !== 'phone' &&
        distance(m.player, payphone) < 7 && !offscreen(payphone) && m.canSee(m.player, payphone)
      ) marker(payphone, '?', mint)
    }
    const incoming = (chapter === 3 || chapter === 4) && nextShooter(m, (e) => offscreen(e) || !m.canSee(m.player, e))
    if (!hiddenPod && incoming) marker(incoming, '!', red)
    else if (
      !hiddenPod &&
      (chapter === 3 || (chapter === 2 && m.holdForDrones) || (chapter === 1 && m.power < 2)) &&
      m.enemies.length &&
      !m.enemies.some((e) => !offscreen(e) && m.canSee(m.player, e))
    ) {
      const threat = m.enemies.reduce((a, b) => (distance(a, m.player) < distance(b, m.player) ? a : b))
      marker(threat, '!', red)
    }
    for (const entry of pending) drawMarker(entry)
    for (const e of m.enemies) {
      if (m.aim > 0.75 || !m.canSee(m.player, e)) continue
      const pos = project(e, e.radius + 0.26)
      if (pos.z > 1 || Math.abs(pos.x) > 1 || Math.abs(pos.y) > 1) continue
      const sx = x * (1 + pos.x),
        sy = y * (1 - pos.y)
      if ((e.attacksHostages || e.attacksBus) && e.target) {
        const danger = e.charge > 0.72 ? red : gold
        text(
          e.carrier ? lang('POD LAUNCH', '파쇄기 발사') : e.attacksBus ? lang('BUS LOCK', '버스 조준') : lang('CREW LOCK', '인질 조준'),
          sx,
          sy - 13,
          13,
          danger,
          'center',
        )
        rect(sx - 28, sy - 5, 56, 3, '#060c12ed')
        rect(sx - 28, sy - 5, 56 * clamp(e.charge), 3, danger)
      } else if (e.role && !e.stun && (e.charge || distance(e, m.player) < 14)) {
        const sniper = e.role === 'sniper'
        text(
          sniper ? lang('SNIPER', '저격형') : lang('DIVER', '돌격형'),
          sx,
          sy - 9,
          11,
          sniper ? '#89caff' : '#ffc271',
          'center',
        )
      }
      if (e.stun > 0) {
        text('Ⅱ', sx, sy - 8, 16, mint, 'center')
      }
      if (e.hp < e.maxHp || e.charge > 0 || e.kind === 'heavy') {
        const width = e.kind === 'heavy' ? 46 : 28
        rect(sx - width / 2, sy, width, 3, '#210707ca')
        rect(sx - width / 2, sy, (width * e.hp) / e.maxHp, 3, red)
        if (e.charge > 0) rect(sx - width / 2, sy + 5, width * e.charge, 2, gold)
      } else text('⌄', sx, sy, 15, red, 'center')
    }
    const podGain = pod && !hiddenPod ? interceptMark(project(pod, 0)) : 0
    if (pod && podGain) {
      const d = Math.max(0.1, distance(m.player, pod))
      const r = clamp(h * 0.55 * podRadius * podGain / d / Math.tan(camera.fov * Math.PI / 360), 13, h * (podGain > 1 ? 0.12 : 0.16))
      const armed = pod.age >= pod.flight
      const color = armed ? red : gold
      ctx.globalAlpha *= clamp(pod.age * 7) * clamp((d - 0.52) * 2)
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2)
        ctx.beginPath()
        ctx.arc(0, 0, r + 6, 0.48, 1.09)
        ctx.strokeStyle = '#120905cd'
        ctx.lineWidth = 4.8
        ctx.stroke()
        ctx.strokeStyle = color
        ctx.lineWidth = 2.35
        ctx.stroke()
      }
      ctx.restore()
    }
    const lockRadius = Math.min(112, 0.177 * h, 0.18 * w, Math.max(42, y - 168))
    lockWarnings(m, camera, lockRadius)
    const latestImpact = m.incoming.at(-1)
    if (latestImpact && m.time - latestImpact.at < impactDuration) damageArcs(m, lockRadius + 32)
    const bottom = h - margin
    const near = m.nearby
    const hp = m.hp < 32 ? red : white
    text('+', margin, bottom - 21, 24, hp, 'left')
    text(String(Math.ceil(m.hp)), margin + 24, bottom - 24, 29, hp, 'left', 'title')
    for (let j = 0; j < 10; j++) rect(margin + 13 * j, bottom - 3, 11 * clamp(m.hp / 10 - j), 4, hp)
    if (!small && !(transmission && captionStrip(w, h, scale, touch)))
      text(
        String(m.score).padStart(5, '0') + '   /   ' + clock(m.time),
        margin + 146,
        bottom - 3,
        13,
        dim,
        'left',
        'mono',
      )
    if (!transmission && m.noticeTime > 0 && m.aim < 0.6 && !near && !m.missiles.length && m.waveZ === null) {
      ctx.globalAlpha = clamp(m.noticeTime * 3)
      const msg =
        m.bossPhase === 2 && m.power === 2 && m.boss && !m.coreExposed
          ? lang('Climb the fallen beams to expose the core.', '무너진 철골 꼭대기에 올라 코어를 노리세요.')
          : m.notice === 'bridge' && m.rebootPylon >= 0
            ? lang('Overload the active relay to stop repairs.', '재가동된 장치를 과부하시켜 수리를 막으세요.')
            : messages[m.notice][ko ? 1 : 0]
      const cy = small ? margin + (chapter >= 3 ? 126 : 88) : bottom - 76
      ctx.font = 'bold 14px Arial, sans-serif'
      const size = Math.min(w - 20, ctx.measureText(msg).width + 34)
      rect(x - size / 2, cy - 16, size, 32, '#031015b8')
      text(msg, x, cy, small ? 12 : 14, white, 'center')
      ctx.globalAlpha = 1
    }
  }
  function practice(m: Mission, ko: boolean, touch: boolean, drag: boolean, margin: number, small: boolean) {
    if (!m.range) return
    const knife = m.weapon === 'knife'
    const bottom = h - margin
    const accent = '#ff7950'
    const title = ko ? '사격장' : 'FIRING RANGE'
    rect(margin, margin, 3, 21, accent)
    text(title, margin + 12, margin + 11, 17, white)
    const stats = [
      [ko ? '점수' : 'SCORE', String(m.score)],
      [ko ? '명중 / 발사' : 'HITS / SHOTS', m.hits + ' / ' + m.shots],
      [ko ? '명중률' : 'ACCURACY', m.shots ? m.accuracy + '%' : '–'],
    ]
    const start = margin + (w < 610 ? 64 : 32)
    for (let n = 0; n < stats.length; n++) {
      const left = margin + (small ? [0, 77, 186] : [0, 93, 228])[n]
      text(stats[n][0], left, start + 7, 12, dim)
      text(stats[n][1], left, start + 31, small ? 19 : 23, n === 0 ? gold : white, 'left', 'mono')
    }
    if (knife) {
      text(ko ? '근접 훈련' : 'MELEE DRILL', margin, bottom - 30, 15, accent)
      text(
        touch
          ? ko
            ? '베기  /  찌르기'
            : 'Slash  /  Thrust'
          : ko
            ? '좌클릭 넓게 베기 145   우클릭 돌진 찌르기 360'
            : 'LMB Slash   RMB Thrust',
        margin,
        bottom - 7,
        14,
      )
    } else {
      // Plot only the most recently hit target. The chart uses the same
      // scoring rings and face coordinates as the simulation, at any zoom.
      const impacts = m.range.impacts
      let last = impacts.length - 1
      while (last >= 0 && !impacts[last].points) last--
      const face = rangeTargets.find((t) => t.z === impacts[last]?.z) ?? rangeTargets[1]
      const radius = small ? 38 : 52
      ctx.save()
      ctx.translate(margin + radius, bottom - radius)
      ctx.shadowBlur = 0
      for (const size of [1, 0.6, 0.2]) {
        ctx.beginPath()
        ctx.arc(0, 0, radius * size, 0, Math.PI * 2)
        ctx.fillStyle = size === 1 ? '#04141ce0' : size === 0.6 ? '#253b45' : '#bd4725'
        ctx.fill()
        ctx.strokeStyle = size === 1 ? '#deeff8ab' : '#deeff862'
        ctx.lineWidth = 1
        ctx.stroke()
      }
      line(-radius, 0, radius, 0, '#d6f0ff50', 1)
      line(0, -radius, 0, radius, '#d6f0ff50', 1)
      for (let n = Math.max(last - 23, 0); n <= last; n++) {
        const hit = impacts[n]
        if (hit.z !== face.z) continue
        ctx.beginPath()
        ctx.arc(
          ((hit.x - face.x) * radius) / face.radius,
          ((face.y - hit.y) * radius) / face.radius,
          n === last ? 3.6 : 2.1,
          0,
          Math.PI * 2,
        )
        ctx.fillStyle = n === last ? gold : '#daffffb5'
        ctx.fill()
      }
      ctx.restore()
      const side = margin + radius * 2 + 13
      text(ko ? '탄착군' : 'GROUP', side, bottom - 42, 12, dim)
      text(-face.z + ' m', side, bottom - 19, 19, white, 'left', 'mono')
    }
    if (touch || w < 690) return
    const help = drag
      ? ko
        ? '드래그로 시점 이동     좌클릭 / F 사격     우클릭 조준'
        : 'Drag to look    Click / F  Fire    RMB  Aim'
      : ko
        ? '좌클릭 / F 사격     우클릭 조준     R 재장전'
        : 'LMB / F  Fire     RMB  Aim     R  Reload'
    text(
      (knife ? '' : help + '     ') + (ko ? '1 / 2 / 3 무기 변경' : '1 / 2 / 3  Weapons'),
      w / 2,
      bottom - (w < 930 ? 85 : 4),
      13,
      white,
      'center',
    )
  }
  function render(m: Mission, camera: PerspectiveCamera, ko: boolean, touch: boolean, drag: boolean) {
    const lang = (en: string, kr: string) => (ko ? kr : en)
    const x = w / 2,
      y = h / 2,
      small = w < 740 || h < 535,
      margin = small ? 17 : 33
    ctx.clearRect(0, 0, w, h)
    if (m.transforming) {
      ctx.save()
      const t = m.collapseAge
      const bar = Math.max(27, h * 0.065)
      rect(0, 0, w, bar, '#03070b')
      rect(0, h - bar, w, bar, '#03070b')
      text('PHASE 03   /   ' + lang('WARDEN', '지휘 드론'), margin, bar * 0.5, 14, gold)
      text(
        lang('STRUCTURAL FAILURE', '교량 붕괴 경보'),
        w - (touch ? 68 / scale : margin),
        bar * 0.5,
        14,
        '#ff8156',
        'right',
      )
      // Leave the final wide shot unobstructed. It is the player's
      // only view of all three landings before control returns.
      if (t < 3.03) {
        subtitles(
          ['driver', 'Seojin, the road’s giving way! I need one lane for the patients!', '서진 씨, 길이 끊겨요! 두 분 모시고 건널 차로가 필요해요!'],
          ko,
          true,
          touch,
        )
      }
      const f = reducedFlashes
        ? clamp(1 - Math.min(t, transformationLength - t) * 4)
        : clamp(1 - Math.min(t, Math.abs(t - 1.85), Math.abs(t - 3.03), transformationLength - t) * 10)
      if (f > 0) rect(0, 0, w, h, 'rgba(2,5,8,' + f + ')')
      ctx.restore()
      return
    }
    const shade = ctx.createRadialGradient(x, y, h * 0.27, x, y, Math.max(x, y) * 1.22)
    shade.addColorStop(0, 'transparent')
    shade.addColorStop(
      1,
      !reducedFlashes && m.pain > 0.02
        ? 'rgba(214,23,5,' + (0.35 + 0.53 * m.pain) + ')'
        : m.hp < 28
          ? reducedFlashes
            ? '#50101399'
            : '#a7130885'
          : '#000b',
    )
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    ctx.shadowColor = '#000d'
    ctx.shadowBlur = 4
    transmission = m.range ? undefined : dialogue(m)?.line
    if (transmission) log.receive(m.time, transmission)
    if (m.range) practice(m, ko, touch, drag, margin, small)
    else campaign(m, camera, ko, touch)
    const knife = m.weapon === 'knife'
    ctx.save()
    ctx.translate(x, y)
    const gap = (knife ? 4 : 6) + 9 * m.kick + 5 * m.move
    for (let j = 0; j < 4; j++) {
      ctx.rotate(Math.PI / 2)
      ctx.globalAlpha = clamp(1 - m.aim * 1.5)
      if (!knife) line(0, gap, 0, gap + 7, white, 1.65)
      else if (m.slash > 0) {
        ctx.beginPath()
        ctx.arc(0, 0, 14, 0, Math.PI * 0.47 * m.slash)
        ctx.strokeStyle = gold
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
      if (m.hit > 0) {
        ctx.globalAlpha = clamp(m.hit * 3)
        const recoil = 4 * m.hit ** 3
        const inner = 5 + recoil
        const outer = inner + (m.lethal ? 10 : 6)
        const color = m.lethal ? '#ff6b45' : m.critical ? gold : white
        line(inner, inner, outer, outer, color, m.lethal ? 3 : 2.3)
        if (m.critical) line(outer + 3, outer + 3, outer + 5, outer + 5, gold, 2)
      }
    }
    ctx.globalAlpha = 1 - m.aim
    rect(-1, -1, 2, 2, white)
    ctx.restore()
    const last = m.wardenHits.at(-1)
    const blocked = last && (last.kind === 'shield' || last.kind === 'shutter')
    if (last && blocked && m.time - last.time < 0.54 && !m.hit && !m.transforming) {
      const shield = last.kind === 'shield'
      const relay = m.rebootPylon >= 0 ? m.rebootPylon : m.power
      if ((shield && relay < 2) || (!shield && !m.coreExposed)) {
        const id = relay === 0 ? 'A' : 'B'
        const label = !shield
          ? lang('ARMOUR  /  CLIMB', '장갑 폐쇄  /  위로 이동')
          : m.rebootPylon >= 0
            ? lang('SHIELD  /  OVERLOAD ' + id, '보호막  /  ' + id + ' 과부하')
            : lang('SHIELD  /  CUT ' + id, '보호막  /  ' + id + ' 전원 차단')
        ctx.globalAlpha = clamp((0.54 - (m.time - last.time)) * 5)
        text(label, x, y + 39, 13, shield ? mint : gold, 'center', 'mono')
        ctx.globalAlpha = 1
      }
    } else if (m.interrupted > 0) {
      ctx.globalAlpha = clamp(2 * m.interrupted)
      text(lang('LOCK BROKEN', '조준 차단'), x, y + 39, 13, mint, 'center', 'mono')
      ctx.globalAlpha = 1
    } else if (m.diverted > 0) {
      ctx.globalAlpha = clamp(2 * m.diverted)
      text(lang('FIRE DRAWN · DODGE', '시선 유도 · 회피하세요'), x, y + 39, 13, gold, 'center', 'mono')
      ctx.globalAlpha = 1
    }
    if (m.pointsTime > 0) {
      ctx.globalAlpha = clamp(m.pointsTime * 3)
      const podScore = m.podResult > 0 && (m.points === 225 || m.points === 200 || m.points === 125)
      const reward = m.range && !m.points
        ? lang('HIT', '명중')
        : (podScore ? lang('DISARM ', '제거 ') : m.points === 125 ? lang('INTERCEPT ', '요격 ') : '') + '+' + m.points
      text(reward, x + 42, y - 25 + m.pointsTime * 12, 16, gold, 'left', 'mono')
      if (!small && !m.range && !podScore && m.points !== 125 && m.aim < 0.5)
        text(
          m.points === 150 || m.points === 300 ? lang('OPTIC HIT', '약점 격추') : lang('DESTROYED', '격추'),
          x + 42,
          y - 5 + m.pointsTime * 12,
          11,
          white,
          'left',
          'mono',
        )
      ctx.globalAlpha = 1
    }
    const near = m.nearby
    const key = touch ? '◈' : '[ E ]'
    const actions: Partial<Record<NonNullable<Mission['nearby']>, string>> = {
      release: lang('Override the scanner', '감시망 해제 시작'),
      exitHall: lang('Board bus 07', '07호 탑승'),
      boots: lang('Equip jump boots', '2단 점프 부츠 장착'),
      openRoad: lang('Open the road', '차단기 개방'),
      turnout: lang('Set route to Dongho', '동호 방면으로 전환'),
      logbook: lang('Read incident log & resupply', '운행 기록 확인 및 보급'),
      phone: lang('Lure drones · ring in 3s', '3초 뒤 전화벨로 드론 유인'),
      shelter: lang('Open shelter', '대피소 열기'),
      fuse: lang('Connect fuse', '퓨즈 연결'),
      pylon: m.rebootPylon >= 0 ? lang('Overload backup', '예비 회로 과부하') : lang('Disable pylon', '전력 장치 차단'),
      repair: lang('Repair bus', '차체 수리') + '  +' + (Math.ceil(m.busHP + m.patchHP) - Math.ceil(m.busHP)) + '%',
      stairs: lang('Enter the transfer hall', '환승홀 진입'),
      evacuate: m.chapter === 5 ? lang('Signal bus 07', '07호에 출발 신호') : lang('Reach the bridge', '한강대교 진입'),
      radio: lang('Relay distress call', '구조 신호 발신'),
      board: lang('Board train', '열차 탑승'),
      switch: lang('Restore power', '전력 복구'),
    }
    // Keep the cover instruction legible over the lit keypad and posters,
    // including when the phone is already behind the player.
    const hiding = m.chapter === 2 && m.phoneAt >= 0 && m.time - m.phoneAt < 3 && m.aim < 0.5
    let prompt = ''
    if (near && actions[near]) prompt = key + '  ' + actions[near]
    else if (near === 'locked') prompt = lang('Eliminate all drones', '드론을 모두 제거하세요')
    else if (m.reload) prompt = lang('RELOADING', '재장전 중')
    else if (hiding) prompt = lang('Take cover before it rings', '벨이 울리기 전에 숨으세요')
    else if (!knife && m.ammo === 0 && !m.reserve) prompt = lang('Find a supply case', '보급 상자를 찾으세요')
    else if (!knife && m.ammo <= m.capacity * 0.27 && !touch && m.reserve)
      prompt = lang('[ R ]   Reload', '[ R ]   재장전')
    if (prompt) {
      if ((near && actions[near]) || (hiding && !m.reload)) {
        // Keep the action readable against lit signs and equipment labels.
        ctx.font = 'bold 15px Arial, sans-serif'
        const half = Math.ceil(ctx.measureText(prompt).width * 0.5) + 13
        rect(x - half, y + 53, half * 2, 30, '#071116e8')
        rect(x - half, y + 53, 2, 30, gold)
      }
      text(prompt, x, y + 68, 15, gold, 'center')
      if (m.reload) {
        rect(x - 45, y + 83, 90, 3, '#ffffff52')
        rect(x - 45, y + 83, 90 * m.reload, 3, white)
      }
    }
    const bottom = h - margin
    const right = w - margin
    const label =
      m.weapon === 'rifle'
        ? 'AR–08   AUTO'
        : m.weapon === 'pistol'
          ? 'SP–12   SEMI'
          : 'K–03   ' + lang('BLADE', '전술 칼')
    const strip = transmission && captionStrip(w, h, scale, touch)
    if (!small && !touch && !strip) {
      ctx.save()
      ctx.translate(right - 193, bottom - 91)
      for (const [index, weapon] of weapons.entries()) {
        const active = m.selected === weapon
        ctx.globalAlpha = active ? 0.94 : 0.62
        rect(0, 0, 61, 26, '#031016c2')
        rect(0, 25, 61, active ? 2 : 1, active ? gold : dim)
        text(String(index + 1), 7, 13, 11, active ? gold : white, 'left', 'mono')
        ctx.translate(17, 4)
        ctx.fillStyle = active ? gold : white
        ctx.fill(icons[index], 'evenodd')
        ctx.translate(49, -4)
      }
      ctx.restore()
    }
    if (knife) {
      text(lang('KNIFE', '전술 칼'), right, bottom - 29, ko ? 23 : 31, white, 'right', ko ? 'sans' : 'title')
    } else {
      text(
        String(m.ammo).padStart(2, '0'),
        right - 58,
        bottom - 28,
        40,
        m.ammo <= m.capacity * 0.27 ? gold : white,
        'right',
        'title',
      )
      text(m.range ? '/ ∞' : '/ ' + m.reserve, right, bottom - 25, 16, white, 'right', 'mono')
    }
    text(m.range ? label : label + '    /    G × ' + m.grenades, right, bottom, 12, white, 'right', 'mono')
    if (m.range) return
    if (transmission) subtitles(transmission, ko, false, touch)
    const hint = drag
      ? knife
        ? lang('Drag to look  ·  F to slash  ·  RMB to thrust', '드래그로 시점 이동  ·  F 베기  ·  우클릭 찌르기')
        : lang('Drag to look  ·  Click or press F to fire', '드래그로 시점 이동  ·  좌클릭 또는 F 사격')
      : knife && !touch
        ? lang(
            'LMB  Sweep  ·  145 each, up to 2     RMB  Lunge  ·  360',
            '좌클릭   넓게 베기  145 × 최대 2기      우클릭   돌진 찌르기  360',
          )
        : m.time < 9 && !touch
          ? lang(
              'WASD  Move     LMB / F  Fire     RMB  Aim     E  Use',
              'WASD 이동    좌클릭 / F 사격    우클릭 조준    E 작동',
            )
          : ''
    if (!strip && (!small || (drag && !transmission)) && hint)
      text(hint, x, small ? bottom - 61 : bottom - 3, 12, dim, 'center')
  }
  function intro(
    t: number,
    ko: boolean,
    touch: boolean,
    chapter: Chapter,
    ending = false,
    meeting = false,
    windowShot = false,
    outcome?: Mission,
  ) {
    ctx.clearRect(0, 0, w, h)
    if (t >= 1) return
    const lines = meeting ? reunion : (ending ? interludes : openings)[chapter]
    const beat = t * lines.length
    const index = Math.floor(beat)
    const lineData = ending && outcome ? departureLine(outcome, index) : lines[index]
    const ward = ending && chapter === 5 && beat >= 2
    const x = w * 0.055
    const bar = Math.max(26, h * 0.068)
    ctx.save()
    const cut = meeting
      ? clamp(1 - Math.min(t, 1 - t) * (reducedFlashes ? 37 : 24))
      : reducedFlashes
      ? clamp(1 - Math.min(beat, ending ? lines.length - beat : 1) * 9)
      : transition(chapter, windowShot && ending && chapter === 4 ? windowBeat(t) : beat, lines.length, ending)
    if (cut > 0) rect(0, 0, w, h, 'rgba(1,4,6,' + cut + ')')
    ctx.globalAlpha = ending ? clamp((1 - t) * 28) : clamp((lines.length - beat) * 9)
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 5
    rect(0, 0, w, bar, '#040608')
    rect(0, h - bar, w, bar, '#040608')
    text(
      ward
        ? hospital.title[ko ? 1 : 0].toUpperCase()
        : '0' + chapter + '   /   ' + chapters[chapter].title[ko ? 1 : 0].toUpperCase(),
      x,
      bar / 2,
      14,
      white,
    )
    text(
      meeting ? (ko ? '서쪽 대피소' : 'WEST SHELTER') : ward ? hospital.hour + '   KST' : ending ? (ko ? '구간 확보' : 'CLEAR') : chapters[chapter].hour + '   KST',
      w - (touch ? Math.max(x, 68 / scale) : x),
      bar / 2,
      14,
      dim,
      'right',
      'mono',
    )
    rect(x, h - bar / 2, Math.min(w * 0.3, 168), 2, '#65747d')
    rect(x, h - bar / 2, Math.min(w * 0.3, 168) * t, 2, gold)
    if (chapter === 1 && Math.floor(beat) === 4) {
      ctx.save()
      if (largeCaptions && h < 580) ctx.translate(0, -h * 0.078)
      drawRoute(ctx, w, h, reducedFlashes ? 0.5 : beat - 4, ko)
      ctx.restore()
    }
    if (lineData) subtitles(lineData, ko, true, touch)
    text(
      touch ? (ko ? '탭으로 건너뛰기' : 'TAP TO SKIP') : ko ? 'SPACE  건너뛰기' : 'SPACE  SKIP',
      w - x,
      h - bar / 2,
      12,
      dim,
      'right',
      'mono',
    )
    ctx.restore()
  }
  return { resize, render, intro, log, dialogue, setPreferences }
}
