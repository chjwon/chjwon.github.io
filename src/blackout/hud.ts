import { Vector3, type PerspectiveCamera } from 'three'
import { speaker, conversation, openings, interludes, type Line } from './story'
import { chapters } from './chapters'
import { drawRoute } from './route-map'
import {
  clamp,
  transformationLength,
  phaseThresholds,
  distance,
  evacuationRoute,
  logbook,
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
  function resize(width: number, height: number) {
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
  const dialogue = conversation()
  let transmission: Line | undefined
  function subtitles(lineData: Line, ko: boolean, cinema: boolean, touch: boolean) {
    const compact = h < 550 || w < 690
    const size = cinema ? (compact ? 20 : 22) : compact ? 16 : 17
    const body = lineData[ko ? 2 : 1]
    const width = Math.min(w - 60, cinema ? 780 : 660, !cinema && touch && w > 690 ? w - 510 : w)
    const rows: string[] = []
    ctx.save()
    ctx.font = 'bold ' + size + 'px Arial, sans-serif'
    let row = ''
    for (const word of body.split(' ')) {
      const next = (row ? row + ' ' : '') + word
      if (row && ctx.measureText(next).width > width) {
        rows.push(row)
        row = word
      } else row = next
    }
    rows.push(row)
    const pad = cinema ? 16 : 10
    const label = speaker(lineData, ko)
    const height = rows.length * (size + 6) + 24 + pad * 2
    const bw = Math.max(195, ...rows.map((t) => ctx.measureText(t).width)) + pad * 2 + 8
    const left = (w - bw) / 2
    const bottom = cinema ? h * 0.885 : h - (compact ? 63 : 90)
    const top = bottom - height
    const tone = lineData[0] === 'signal' ? gold : lineData[0] === 'log' ? '#ff9471' : mint
    ctx.shadowBlur = 0
    rect(left, top, bw, height, cinema ? '#020809d4' : '#040b10cf')
    rect(left, top, 3, height, tone)
    text(label, left + pad + 4, top + pad + 7, compact ? 13 : 14, tone)
    rows.forEach((row, i) => text(row, left + pad + 4, top + pad + 24 + size / 2 + (size + 6) * i, size))
    ctx.restore()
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
              ? lang('Dodge the laser by strafing', '조준선이 보이면 옆으로 이동')
              : lang('A / D  ·  Dodge the laser', 'A / D  ·  좌우로 레이저 회피')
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
        task = !m.rescued
          ? lang('Open the west shelter', '서쪽 대피소 개방')
          : m.holdForDrones
            ? lang('Clear the aisle  ·  ', '통로 확보  ·  ') + m.enemies.length
            : m.evacArrived
              ? m.eta > 0
                ? lang('Opening shutter  ', '셔터 개방 중  ') + clock(Math.ceil(m.eta))
                : lang('Enter the transfer hall', '동호 환승홀로 이동')
              : !m.flashlight
                ? lang('Turn the flashlight on', '손전등 켜기')
                : !m.evacMoving
                  ? lang('Go back for the group', '대피자 곁으로 복귀')
                  : lang('Guide three people to Exit 4', '세 명을 4번 출구로 안내')
        if (m.rescued && !m.evacArrived) {
          rect(margin + 13, margin + 53, 151, 3, '#000a')
          rect(margin + 13, margin + 53, (151 * m.evacStep) / (evacuationRoute.length - 1), 3, mint)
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
      task =
        m.busZ <= -44
          ? lang('Return to bus', '버스로 복귀')
          : m.enemies.length
            ? lang('Clear ambush  ·  ', '매복 제거  ·  ') + m.enemies.length
            : m.blocked
              ? lang('Clear the lane', '차로에서 이동')
              : m.busGap > 10
                ? lang('Catch up to bus', '버스에 접근')
                : lang('Escort the bus', '버스 호위')
      symbol = '✚'
      if (m.atGate) {
        head = m.boots ? lang('JUMP BOOTS', '구조용 부츠') + '    /    ' + doubleJump : lang('ROADBLOCK', '도로 차단')
        task = !m.boots
          ? lang('Equip the jump boots', '2단 점프 부츠 장착')
          : m.stepIndex === 2
            ? lang('Use the switch', '차단기 수동 개방')
            : lang('Climb the platforms  ', '발판 오르기  ') + nextStep + ' / 3'
        symbol = !m.boots ? '↑' : m.stepIndex === 2 ? 'E' : nextStep
      }
    }
    if (chapter === 3 || chapter === 4) {
      const hall = chapter === 3
      const health = hall ? m.hostageHP : m.busHP
      const by = margin + 85
      const bw = Math.min(360, Math.max(255, w * 0.49))
      const col = health > 55 ? mint : health > 30 ? gold : red
      const attacked = m.enemies.some((e) => (e.attacksBus || e.attacksHostages) && e.target)
      rect(x - bw / 2 - 10, by - 29, bw + 20, 48, '#030810c9')
      text(
        (hall
          ? m.freedom === 2
            ? lang('CREW SAFE', '구조대 확보')
            : lang('HOSTAGES  ×3', '인질  3명')
          : lang('RESCUE 07', '구조 버스 07호')) + (attacked ? lang('   •  LOCKED ON', '   •  피격 위험') : ''),
        x - bw / 2,
        by - 13,
        13,
        attacked ? red : white,
      )
      text(Math.ceil(health) + '%', x + bw / 2, by - 13, 15, col, 'right', 'mono')
      rect(x - bw / 2, by, bw, 7, '#491a1c')
      rect(x - bw / 2, by, (bw * health) / 100, 7, col)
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
        const by = margin + 84
        const bw = Math.min(350, w * 0.54)
        const hp = m.boss.hp / m.boss.maxHp
        rect(x - bw / 2, by, bw, 5, '#140d0eaa')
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
        const aboveArc = m.bossPhase === 2 && m.height >= 1.55 && (m.grounded || m.stepIndex >= 0)
        const jump = aboveArc ? Infinity : m.waveETA
        const missile = m.missileETA
        if (jump < 1.4 || (!m.inBlastZone && (jump < 3.8 || (!aboveArc && m.waveCharge > 0) || m.missiles.length))) {
          const pulse = jump < 1.4 || (!m.missiles.length && (jump < 3.8 || m.waveCharge > 0))
          const color = pulse ? '#83f4ff' : missile < Infinity ? '#ff8562' : gold
          const urgent = pulse ? jump < 0.86 : missile < 0.68
          const action = pulse
            ? urgent
              ? m.boosted
                ? lang('BOOST', '추진 중')
                : m.grounded
                  ? lang('JUMP NOW', '지금 점프') + '  /  ' + doubleJump
                  : lang('JUMP AGAIN', '한 번 더 점프')
              : lang('SURGE', '충격파 접근') + '  /  ' + doubleJump
            : missile < Infinity
              ? lang('MISSILES   /   MOVE', '미사일   /   이동하세요')
              : lang('SALVO   /   KEEP MOVING', '연속 폭격   /   계속 이동')
          const length = pulse ? jump : missile
          const long = Number.isFinite(length)
          const width = Math.min(300, w - 48)
          const cy = Math.max(margin + 117, y - 65)
          rect(x - width / 2, cy - 15, width, 31, urgent ? '#080d0ffc' : '#06131edd')
          text(action, x - (long ? 24 : 0), cy, urgent ? 17 : 15, color, 'center')
          if (long) {
            text(Math.max(0, length).toFixed(1) + 's', x + width / 2 - 9, cy, 14, white, 'right', 'mono')
            rect(x - width / 2, cy + 15, width * clamp(length / (pulse ? 1.4 : 1.55)), 3, color)
          }
        } else if (m.inBlastZone) {
          const evade =
            m.barrage === 'cross'
              ? lang('BARRAGE   /   MOVE FORWARD OR BACK', '횡대 폭격   /   앞뒤로 회피')
              : m.barrage === 'line'
                ? lang('BARRAGE   /   MOVE SIDEWAYS', '종대 폭격   /   좌우로 회피')
                : lang('MOVE   /   INCOMING', '이동하세요   /   폭격 경보')
          text(evade, x, y - 65, 16, red, 'center', 'mono')
        }
      }
    }
    rect(margin, margin, 3, 43, gold)
    text(head, margin + 13, margin + 7, 12, gold, 'left', 'mono')
    text(task, margin + 13, margin + 32, small ? 16 : 19)
    if (m.boots && w >= 740) {
      const color = m.boosted ? dim : !m.grounded ? gold : mint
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
            : lang('BOOTS READY', '부츠 준비'),
        margin + 33,
        margin + 61,
        12,
        color,
      )
    }
    if (w >= 790) {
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
      ping(m.destination, gold, 6)
      ctx.restore()
    }
    const project = (p: Point, dy: number) => v.set(p.x, p.y + dy, p.z).project(camera)
    function marker(p: Point, t: string, color: string) {
      if (m.aim > 0.75) return
      const pos = project(p, 1.15)
      const back = pos.z > 1
      const side = Math.sin(Math.atan2(p.x - m.player.x, m.player.z - p.z) - m.yaw)
      const sx = back ? (side < 0 ? 36 : w - 36) : clamp((1 + pos.x) * x, 36, w - 36)
      const sy = back ? y : clamp((1 - pos.y) * y, margin + (chapter >= 3 ? 127 : 85), h - 115)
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
      text(Math.round(distance(m.player, p)) + ' m', 0, 29, 12, white, 'center', 'mono')
      if (sx === 36 || sx === w - 36) text(side < 0 ? '‹' : '›', side < 0 ? -25 : 25, 0, 26, color, 'center')
      ctx.restore()
    }
    const destination = m.destination
    const offscreen = (p: Point) => {
      const pos = project(p, 0)
      return pos.z > 1 || Math.abs(pos.x) > 0.98 || Math.abs(pos.y) > 0.98
    }
    if (destination === m.boss) {
      if (offscreen(destination)) marker(destination, '!', red)
    } else if (chapter === 4 && m.enemies.length && m.busGap < 8) {
      // A drone may be hidden behind the bus. Point at the closest threat
      // when no contact is visible, even on displays without a radar.
      if (!m.enemies.some((e) => !offscreen(e) && m.canSee(m.player, e))) {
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
    const incoming =
      chapter === 3 && m.enemies.find((e) => e.attacksHostages && e.target && (offscreen(e) || !m.canSee(m.player, e)))
    if (incoming) marker(incoming, '!', red)
    else if (
      (chapter === 3 || (chapter === 2 && m.holdForDrones) || (chapter === 1 && m.power < 2)) &&
      m.enemies.length &&
      !m.enemies.some((e) => !offscreen(e) && m.canSee(m.player, e))
    ) {
      const threat = m.enemies.reduce((a, b) => (distance(a, m.player) < distance(b, m.player) ? a : b))
      marker(threat, '!', red)
    }
    for (const e of m.enemies) {
      if (m.aim > 0.75 || !m.canSee(m.player, e)) continue
      const pos = project(e, e.radius + 0.26)
      if (pos.z > 1 || Math.abs(pos.x) > 1 || Math.abs(pos.y) > 1) continue
      const sx = x * (1 + pos.x),
        sy = y * (1 - pos.y)
      if (e.attacksHostages && e.target) text(lang('CREW LOCK', '인질 조준'), sx, sy - 10, 13, gold, 'center')
      else if (e.role && !e.stun && (e.charge || distance(e, m.player) < 14)) {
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
    if (m.pain > 0) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(m.damageYaw - m.yaw)
      ctx.globalAlpha = m.pain
      ctx.beginPath()
      ctx.arc(0, 0, 95, -2, -1.14)
      ctx.lineWidth = 6
      ctx.strokeStyle = red
      ctx.stroke()
      ctx.restore()
    }
    const bottom = h - margin
    const near = m.nearby
    const hp = m.hp < 32 ? red : white
    text('+', margin, bottom - 21, 24, hp, 'left')
    text(String(Math.ceil(m.hp)), margin + 24, bottom - 24, 29, hp, 'left', 'title')
    for (let j = 0; j < 10; j++) rect(margin + 13 * j, bottom - 3, 11 * clamp(m.hp / 10 - j), 4, hp)
    if (!small)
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
      text(lang('STRUCTURAL FAILURE', '교량 붕괴 경보'), w - margin, bar * 0.5, 14, '#ff8156', 'right')
      subtitles(
        ['driver', 'The bridge! Keep one lane open for 07!', '다리가 무너져요! 한 차로만이라도 지켜 주세요!'],
        ko,
        true,
        touch,
      )
      const f = clamp(1 - Math.min(t, Math.abs(t - 1.85), Math.abs(t - 3.03), transformationLength - t) * 10)
      if (f > 0) rect(0, 0, w, h, 'rgba(2,5,8,' + f + ')')
      ctx.restore()
      return
    }
    const shade = ctx.createRadialGradient(x, y, h * 0.27, x, y, Math.max(x, y) * 1.22)
    shade.addColorStop(0, 'transparent')
    shade.addColorStop(
      1,
      m.pain > 0.02 ? 'rgba(214,23,5,' + (0.35 + 0.53 * m.pain) + ')' : m.hp < 28 ? '#a7130885' : '#000b',
    )
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, w, h)
    ctx.shadowColor = '#000d'
    ctx.shadowBlur = 4
    transmission = m.range ? undefined : dialogue(m)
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
    if (m.interrupted > 0) {
      ctx.globalAlpha = clamp(2 * m.interrupted)
      text(lang('LOCK BROKEN', '조준 차단'), x, y + 39, 13, mint, 'center', 'mono')
      ctx.globalAlpha = 1
    }
    if (m.pointsTime > 0) {
      ctx.globalAlpha = clamp(m.pointsTime * 3)
      const reward = m.range && !m.points ? lang('HIT', '명중') : '+' + m.points
      text(reward, x + 42, y - 25 + m.pointsTime * 12, 16, gold, 'left', 'mono')
      if (!small && !m.range && m.aim < 0.5)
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
      shelter: lang('Open shelter', '대피소 열기'),
      fuse: lang('Connect fuse', '퓨즈 연결'),
      pylon: m.rebootPylon >= 0 ? lang('Overload backup', '예비 회로 과부하') : lang('Disable pylon', '전력 장치 차단'),
      repair: lang('Repair bus × ', '차량 수리 × ') + m.repairs,
      stairs: lang('Enter the transfer hall', '환승홀 진입'),
      evacuate: m.chapter === 5 ? lang('Signal bus 07', '07호에 출발 신호') : lang('Reach the bridge', '한강대교 진입'),
      radio: lang('Relay distress call', '구조 신호 발신'),
      board: lang('Board train', '열차 탑승'),
      switch: lang('Restore power', '전력 복구'),
    }
    let prompt = ''
    if (near && actions[near]) prompt = key + '  ' + actions[near]
    else if (near === 'locked') prompt = lang('Eliminate all drones', '드론을 모두 제거하세요')
    else if (m.reload) prompt = lang('RELOADING', '재장전 중')
    else if (!knife && m.ammo === 0 && !m.reserve) prompt = lang('Find a supply case', '보급 상자를 찾으세요')
    else if (!knife && m.ammo <= m.capacity * 0.27 && !touch && m.reserve)
      prompt = lang('[ R ]   Reload', '[ R ]   재장전')
    if (prompt) {
      if (near && actions[near]) {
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
    if (!small && !touch) {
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
    if ((!small || (drag && !transmission)) && hint) text(hint, x, small ? bottom - 61 : bottom - 3, 12, dim, 'center')
  }
  function intro(t: number, ko: boolean, touch: boolean, chapter: Chapter, ending = false) {
    ctx.clearRect(0, 0, w, h)
    if (t >= 1) return
    const lines = (ending ? interludes : openings)[chapter]
    const beat = t * lines.length
    const lineData = lines[Math.floor(beat)]
    const x = w * 0.055
    const bar = Math.max(26, h * 0.068)
    ctx.save()
    const cut = clamp(1 - Math.min(beat % 1, 1 - (beat % 1)) * 15)
    if (cut > 0) rect(0, 0, w, h, 'rgba(1,4,6,' + cut + ')')
    ctx.globalAlpha = clamp((1 - t) * 28)
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 5
    rect(0, 0, w, bar, '#040608')
    rect(0, h - bar, w, bar, '#040608')
    text('0' + chapter + '   /   ' + chapters[chapter].title[ko ? 1 : 0].toUpperCase(), x, bar / 2, 14, white)
    text(
      ending ? (ko ? '구간 확보' : 'CLEAR') : chapters[chapter].hour + '   KST',
      w - x,
      bar / 2,
      14,
      dim,
      'right',
      'mono',
    )
    rect(x, h - bar / 2, Math.min(w * 0.3, 168), 2, '#65747d')
    rect(x, h - bar / 2, Math.min(w * 0.3, 168) * t, 2, gold)
    if (chapter === 1 && Math.floor(beat) === 4) drawRoute(ctx, w, h, beat - 4, ko)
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
  return { resize, render, intro }
}
