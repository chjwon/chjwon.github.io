import { Vector3, type PerspectiveCamera } from 'three'
import { chapters } from './chapters'
import { clamp, distance, radio, weapons, type Chapter, type Mission, type Notice, type Point } from './mission'

const messages: Record<Notice, [string, string]> = {
  mall: ['Shine the light into a drone lens to stun it.', '드론 렌즈에 손전등을 비추면 잠시 멈춥니다.'],
  fuse: ['Fuse secured. Follow the marker to the second fuse.', '첫 번째 퓨즈 확보. 두 번째 퓨즈를 회수하세요.'],
  gate: ['Exit motor restarting. Survive until it opens.', '출입문 전원 복구 중. 문이 열릴 때까지 생존하세요.'],
  cross: ['Shutter open. Get to street level.', '셔터 개방. 지상으로 이동하세요.'],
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
  bravo: ['Train dispatched. Hold out until it arrives.', '열차가 출발했습니다. 도착할 때까지 버티세요.'],
  clear: ['Sector clear. Restore power at the marked relay.', '구역 확보. 표시된 배전반에서 전력을 복구하세요.'],
  secret: ['Distress call relayed. The survivors are on board.', '구조 신호 수신. 생존자 전원이 열차에 탑승했습니다.'],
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
  function render(m: Mission, camera: PerspectiveCamera, ko: boolean, touch: boolean, drag: boolean) {
    const lang = (en: string, kr: string) => (ko ? kr : en)
    const x = w / 2,
      y = h / 2,
      small = w < 740 || h < 535,
      margin = small ? 17 : 33
    ctx.clearRect(0, 0, w, h)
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
    const {
      chapter,
      area: { supplies },
    } = m
    let task =
      m.power === 2
        ? m.canBoard
          ? lang('Board the train', '열차 탑승')
          : lang('Survive until arrival', '열차 도착까지 생존')
        : m.clear
          ? lang('Restore relay ', '배전반 복구  ') + (m.power ? 'B' : 'A')
          : lang('Eliminate drones', '보안 드론 제거') + (m.enemies.length ? '  ·  ' + m.enemies.length : '')
    let head =
      m.power === 2
        ? 'EXTRACTION    ' + clock(Math.ceil(m.eta))
        : 'RELAY  ' + (m.power ? 'B' : 'A') + '    /    0' + (m.power + 1) + ' – 03'
    let symbol = ['A', 'B', '↑'][m.power]
    if (chapter === 2) {
      head = 'FUSE   ' + m.power + ' / 2     ' + (m.flashlight ? '◉ ON' : '○ OFF') + (touch ? '' : '   [L]')
      task =
        m.power < 2
          ? lang('Collect fuse', '퓨즈 회수')
          : m.eta > 0
            ? lang('Shutter  ', '셔터 개방  ') + clock(Math.ceil(m.eta))
            : lang('Reach the stairs', '계단으로 이동')
      symbol = ['1', '2', '↑'][m.power]
    }
    if (chapter === 3) {
      head = 'BUS   ' + Math.ceil(m.busHP) + '%    /    ' + Math.round((100 * (36 - m.busZ)) / 80) + '%'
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
      rect(margin, margin + 52, 160, 3, '#06101a')
      rect(margin, margin + 52, 1.6 * m.busHP, 3, m.busHP > 35 ? mint : red)
    }
    if (chapter === 4) {
      head = 'SHIELD   ' + (2 - m.power) + ' / 2'
      task =
        m.power < 2
          ? lang('Disable pylon', '방어 장치 해제')
          : m.boss
            ? lang('Destroy command drone', '지휘 드론 격추')
            : lang('Extract', '탈출 지점으로 이동')
      if (m.boss) {
        const by = small ? margin + 62 : margin + 78
        const bw = small ? 150 : 250
        const hp = m.boss.hp / m.boss.maxHp
        rect(x - bw / 2, by, bw, 5, '#140d0eaa')
        rect(x - bw / 2, by, bw * hp, 5, m.power < 2 ? mint : red)
        text(
          m.power < 2 ? lang('SHIELDED', '보호막 가동') : 'WARDEN    ' + Math.ceil(100 * hp) + '%',
          x,
          by - 13,
          12,
          white,
          'center',
          'mono',
        )
        if (m.boss.target && Math.hypot(m.boss.target.x - m.player.x, m.boss.target.z - m.player.z) < 3.6) {
          text(lang('MOVE   /   INCOMING', '이동하세요   /   폭격 경보'), x, y - 65, 16, red, 'center', 'mono')
        }
      }
    }
    rect(margin, margin, 3, 43, gold)
    text(head, margin + 13, margin + 7, 12, gold, 'left', 'mono')
    text(task, margin + 13, margin + 32, small ? 16 : 19)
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
      const sy = back ? y : clamp((1 - pos.y) * y, margin + 85, h - 115)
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
    } else if (chapter === 3 && m.enemies.length && m.busGap < 8) {
      // A drone may be hidden behind the bus. Point at the closest threat
      // when no contact is visible, even on displays without a radar.
      if (!m.enemies.some((e) => !offscreen(e) && m.canSee(m.player, e))) {
        const threat = m.enemies.reduce((a, b) => (distance(m.player, a) < distance(m.player, b) ? a : b))
        marker(threat, '!', red)
      }
    } else if (chapter === 3 ? m.busGap > 2.5 : distance(destination, m.player) > 2.55)
      marker(destination, symbol, gold)
    const knife = m.weapon === 'knife'
    if (!knife && !m.reserve && m.ammo < 10) {
      const stock = supplies
        .filter((p, j) => !m.collected.has(j))
        .sort((a, b) => distance(a, m.player) - distance(b, m.player))
      if (stock.length) marker(stock[0], '+', mint)
    }
    if (chapter === 1 && !m.recovered && distance(m.player, radio) < 10 && m.nearby !== 'radio')
      marker(radio, '?', mint)
    for (const e of m.enemies) {
      if (m.aim > 0.75 || !m.canSee(m.player, e)) continue
      const pos = project(e, e.radius + 0.26)
      if (pos.z > 1 || Math.abs(pos.x) > 1 || Math.abs(pos.y) > 1) continue
      const sx = x * (1 + pos.x),
        sy = y * (1 - pos.y)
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
        line(6, 6, 12, 12, m.critical ? gold : white, 2.4)
      }
    }
    ctx.globalAlpha = 1 - m.aim
    rect(-1, -1, 2, 2, white)
    ctx.restore()
    if (m.pointsTime > 0) {
      ctx.globalAlpha = clamp(m.pointsTime * 3)
      text('+' + m.points, x + 42, y - 25 + m.pointsTime * 12, 16, gold, 'left', 'mono')
      if (!small && m.aim < 0.5)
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
    const prompt =
      near === 'fuse'
        ? key + lang('  Recover fuse', '  퓨즈 회수')
        : near === 'pylon'
          ? key + lang('  Disable pylon', '  방어 장치 해제')
          : near === 'repair'
            ? key + lang('  Repair bus × ', '  차량 수리 × ') + m.repairs
            : near === 'stairs'
              ? key + lang('  Go upstairs', '  지상으로 이동')
              : near === 'evacuate'
                ? key + lang('  Extract', '  탈출')
                : near === 'radio'
                  ? key + lang('  Relay distress call', '  구조 신호 발신')
                  : near === 'board'
                    ? key + lang('  Board train', '  열차 탑승')
                    : near === 'switch'
                      ? key + lang('  Restore power', '  전력 복구')
                      : near === 'locked'
                        ? lang('Eliminate all drones', '드론을 모두 제거하세요')
                        : m.reload
                          ? lang('RELOADING', '재장전 중')
                          : !knife && m.ammo === 0 && !m.reserve
                            ? lang('Find a supply case', '보급 상자를 찾으세요')
                            : !knife && m.ammo <= m.capacity * 0.27 && !touch && m.reserve
                              ? lang('[ R ]   Reload', '[ R ]   재장전')
                              : ''
    if (prompt) {
      text(prompt, x, y + 68, 15, gold, 'center')
      if (m.reload) {
        rect(x - 45, y + 83, 90, 3, '#ffffff52')
        rect(x - 45, y + 83, 90 * m.reload, 3, white)
      }
    }
    const bottom = h - margin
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
      text('/ ' + m.reserve, right, bottom - 25, 16, white, 'right', 'mono')
    }
    text(label + '    /    G × ' + m.grenades, right, bottom, 12, white, 'right', 'mono')
    const hint = drag
      ? knife
        ? lang('Drag to look  ·  F to slash  ·  RMB to thrust', '드래그로 시점 이동  ·  F 베기  ·  우클릭 찌르기')
        : lang('Drag to look  ·  Click or press F to fire', '드래그로 시점 이동  ·  좌클릭 또는 F 사격')
      : knife && !touch
        ? lang('LMB   Slash      RMB   Thrust      Q   Switch', '좌클릭 베기    우클릭 찌르기    Q 무기 변경')
        : m.time < 9 && !touch
          ? lang(
              'WASD  Move     LMB / F  Fire     RMB  Aim     1 / 2 / 3  Weapons',
              'WASD 이동    좌클릭 / F 사격    우클릭 조준    1 / 2 / 3 무기 변경',
            )
          : ''
    if ((!small || drag) && hint) text(hint, x, small ? bottom - 61 : bottom - 3, 12, dim, 'center')
    if (m.noticeTime > 0 && m.aim < 0.6 && !near) {
      ctx.globalAlpha = clamp(m.noticeTime * 3)
      const msg = messages[m.notice][ko ? 1 : 0]
      const cy = small ? margin + (chapter === 4 ? 96 : 76) : bottom - 76
      ctx.font = 'bold 14px Arial, sans-serif'
      const size = Math.min(w - 20, ctx.measureText(msg).width + 34)
      rect(x - size / 2, cy - 16, size, 32, '#031015b8')
      text(msg, x, cy, small ? 12 : 14, white, 'center')
      ctx.globalAlpha = 1
    }
  }
  function intro(t: number, ko: boolean, touch: boolean, chapter: Chapter) {
    ctx.clearRect(0, 0, w, h)
    const fade = clamp((1 - t) * 6)
    const y = h * 0.78
    const x = w * 0.065
    ctx.save()
    ctx.globalAlpha = fade
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 5
    rect(0, 0, w, h * 0.058, '#05090b')
    rect(0, h * 0.942, w, h * 0.058, '#05090b')
    const emergency = chapter === 1 && t > 0.49
    rect(x, y - 15, 3, 61, emergency ? red : gold)
    text(
      '0' + chapter + '   /   ' + chapters[chapter].hour + ':0' + Math.floor(t * 4) + '    KST',
      x + 15,
      y - 6,
      13,
      emergency ? red : gold,
      'left',
      'mono',
    )
    text(
      chapters[chapter].title[ko ? 1 : 0].toUpperCase(),
      x + 15,
      y + 27,
      ko ? 26 : 34,
      white,
      'left',
      ko ? 'sans' : 'title',
    )
    if (emergency)
      text(
        ko ? '전력 공급 중단    /    비상 전원 가동' : 'GRID OFFLINE    /    EMERGENCY POWER',
        x + 15,
        y + 64,
        12,
        red,
        'left',
        'mono',
      )
    text(
      touch ? (ko ? '◈  건너뛰기' : '◈  SKIP') : ko ? 'SPACE  건너뛰기' : 'SPACE  SKIP',
      w - x,
      h * 0.97,
      12,
      dim,
      'right',
      'mono',
    )
    ctx.restore()
  }
  return { resize, render, intro }
}
