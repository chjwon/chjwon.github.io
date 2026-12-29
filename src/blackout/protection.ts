import type { DamageReport, Enemy, IncomingAttack, Mission, Point } from './mission'

// The small compass belongs to the person or bus we are protecting. During a
// lock it follows the most urgent shooter, even outside the scope's field.
export function bearing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  m: Mission,
  p: Point,
  color: string,
  charge = 0,
) {
  const angle = Math.atan2(p.x - m.player.x, m.player.z - p.z) - m.yaw
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.beginPath()
  ctx.arc(0, 0, 11, 0, Math.PI * 2)
  ctx.fillStyle = '#03101cf2'
  ctx.fill()
  ctx.strokeStyle = '#a8ccda7f'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, -8)
  ctx.lineTo(6.1, 5.6)
  ctx.lineTo(0, 2)
  ctx.lineTo(-6.1, 5.6)
  ctx.closePath()
  ctx.fill()
  if (charge > 0) {
    ctx.beginPath()
    ctx.arc(0, 0, 11, -Math.PI / 2, (2 * charge - 0.5) * Math.PI)
    ctx.lineWidth = 2.5
    ctx.strokeStyle = color
    ctx.stroke()
  }
  ctx.restore()
}

export function nextShooter(m: Mission, include?: (e: Enemy) => boolean) {
  let target: Enemy | undefined
  let left = Infinity
  for (const e of m.enemies) {
    if (!e.target || !(e.attacksBus || e.attacksHostages) || (include && !include(e))) continue
    const seconds = (1 - e.charge) * m.windup(e)
    if (seconds < left) {
      target = e
      left = seconds
    }
  }
  return target
}

// Hits and locks are deliberately separate. A lock disappears when dodged,
// while a hit must survive the attacker leaving the scene, even in a crossfire.
export const impactDuration = 0.87
export function recentImpacts(m: Mission) {
  const visible: DamageReport[] = []
  for (let i = m.incoming.length - 1; i >= 0; i--) {
    const hit = m.incoming[i]
    if (m.time - hit.at >= impactDuration) break
    const yaw = hit.yaw
    // Prefer the latest impact within the width of one arc. Compare
    // continuous bearings so that hits on either side of ±π merge too.
    const shared = visible.some((v) =>
      yaw === null || v.yaw === null ? v.yaw === yaw : Math.cos(v.yaw - yaw) > Math.cos(0.53),
    )
    if (!shared) visible.push(hit)
  }
  return visible
}

export type FatalHit = { attack: IncomingAttack; bearing: number | null }
export function fatalHit(m: Mission): FatalHit | undefined {
  const last = m.incoming.at(-1)
  if (!last || m.hp > 0 || m.busHP <= 0 || m.hostageHP <= 0) return
  return { attack: last.attack, bearing: last.yaw === null ? null : last.yaw - m.yaw }
}

// Save only the hit data. Changing language on the debrief screen should
// immediately translate both the cause and the advice.
const recovery: Record<IncomingAttack, [string, string, string, string]> = {
  scout: [
    'Patrol laser',
    '순찰 드론 사격',
    'Step sideways until the warning arc disappears.',
    '경고 호가 사라질 때까지 옆으로 이동하세요.',
  ],
  heavy: [
    'Armoured drone',
    '장갑 드론 사격',
    'Shoot the lens as the beam charges to break the lock.',
    '레이저를 충전할 때 렌즈를 쏘면 조준이 풀립니다.',
  ],
  sniper: [
    'Sniper beam',
    '저격 드론 사격',
    'Move across the blue beam or duck behind cover.',
    '파란 조준선 옆으로 피하거나 엄폐물 뒤에 숨으세요.',
  ],
  interceptor: [
    'Diving drone',
    '돌격 드론 충돌',
    'Sidestep the amber drone as it dives. It commits to your old position.',
    '주황색 드론이 돌진하면 옆으로 피하세요. 처음 조준한 곳으로 날아옵니다.',
  ],
  strike: [
    'Warden strike',
    '지휘기 폭격',
    'Follow the escape arrow out of the red circle before the timer runs out.',
    '시간이 다 되기 전에 회피 화살표를 따라 붉은 원을 벗어나세요.',
  ],
  cross: [
    'Crosswise barrage',
    '가로 폭격',
    'The blasts span the road. Move along the bridge to leave the row.',
    '폭격 지점이 다리 폭을 따라 늘어섭니다. 다리 길이 방향으로 피하세요.',
  ],
  line: [
    'Linear barrage',
    '세로 폭격',
    'The blasts run along the lane. Move into the next lane.',
    '폭격 지점이 한 차로에 늘어섭니다. 옆 차로로 피하세요.',
  ],
  missile: [
    'Warden missile',
    '지휘기 미사일',
    'Keep moving through the salvo. Don’t step back into a marked circle.',
    '연속으로 떨어집니다. 계속 움직이고 표시된 원 안으로 돌아가지 마세요.',
  ],
  surge: [
    'Shockwave',
    '전기 충격파',
    'Jump on the first cue and press jump again in midair to clear the blue wall.',
    '점프 신호에 맞춰 뛰고 공중에서 한 번 더 점프해 푸른 전류 벽을 넘으세요.',
  ],
}
const directions = [
  ['Ahead', '정면'],
  ['Front right', '오른쪽 앞'],
  ['Right', '오른쪽'],
  ['Rear right', '오른쪽 뒤'],
  ['Behind', '후방'],
  ['Rear left', '왼쪽 뒤'],
  ['Left', '왼쪽'],
  ['Front left', '왼쪽 앞'],
]
export function describeHit(hit: FatalHit, ko: boolean) {
  const { attack, bearing } = hit
  const i = ko ? 1 : 0
  const direction = bearing === null ? ['Direct hit', '직격'] : directions[Math.round((bearing * 4) / Math.PI) & 7]
  return { source: recovery[attack][i], tip: recovery[attack][i + 2], direction: direction[i] }
}
