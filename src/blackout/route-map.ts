// A schematic from dispatch, projected over the last train radio call.
export function drawRoute(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, ko: boolean) {
  const scale = Math.min((w - 36) / 686, h / 575, 1.2)
  ctx.save()
  ctx.translate(w / 2, h * 0.425)
  ctx.scale(scale, scale)
  ctx.translate(-343, -132)
  ctx.shadowBlur = 0
  ctx.fillStyle = '#061118ed'
  ctx.fillRect(0, 0, 686, 264)
  ctx.beginPath()
  ctx.rect(1, 1, 684, 262)
  ctx.clip()
  const line = (points: number[][], color: string, width = 1) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    points.forEach(([x, y]) => ctx.lineTo(x, y))
    ctx.stroke()
  }
  const label = (value: string, x: number, y: number, size: number, color = '#e3f3f3', center = false) => {
    ctx.textAlign = center ? 'center' : 'left'
    ctx.font = 'bold ' + size + 'px Arial,sans-serif'
    ctx.fillStyle = color
    ctx.textBaseline = 'middle'
    ctx.fillText(value, x, y)
  }
  const dot = (x: number, y: number, r: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.save()
  ctx.translate(340, 120)
  ctx.rotate(-0.28)
  for (let i = -10; i <= 10; i++) {
    line(
      [
        [i * 46, -300],
        [i * 46, 300],
      ],
      '#6b898825',
      i % 3 ? 1 : 4,
    )
    line(
      [
        [-430, i * 26],
        [430, i * 26],
      ],
      '#6b898825',
      i % 4 ? 1 : 3,
    )
  }
  ctx.restore()
  const river = [
    [135, -4],
    [192, 45],
    [282, 74],
    [354, 137],
    [505, 185],
    [560, 233],
    [672, 278],
  ]
  line(river, '#387183', 50)
  line(river, '#123348', 47)
  for (const [x, y] of [
    [232, 56],
    [501, 184],
  ]) {
    line(
      [
        [x - 24, y + 52],
        [x + 24, y - 52],
      ],
      '#405462',
      7,
    )
    line(
      [
        [x - 6, y - 6],
        [x + 6, y + 6],
      ],
      '#e37250',
      3,
    )
    line(
      [
        [x - 6, y + 6],
        [x + 6, y - 6],
      ],
      '#e37250',
      3,
    )
  }
  const path = [
    [72, 207],
    [193, 207],
    [248, 190],
    [337, 190],
    [415, 56],
    [585, 56],
  ]
  line(path, '#718b94', 3)
  line(
    [
      [347, 174],
      [400, 80],
    ],
    '#20303a',
    13,
  )
  line(
    [
      [347, 174],
      [400, 80],
    ],
    '#ff8056',
    7,
  )
  const amber = '#ffc362'
  ctx.save()
  ctx.setLineDash([6, 6])
  ctx.lineDashOffset = -t * 126
  line(path, amber, 3)
  ctx.restore()
  for (const [x, y] of [path[0], path[1], path[5]]) {
    dot(x, y, 10, '#08151b')
    dot(x, y, 7, '#ebf5ef')
    dot(x, y, 4, '#10212b')
  }
  const pulse = (t * 3) % 1
  dot(375, 125, 12 + pulse * 24, 'rgba(248,105,43,' + (0.5 - 0.5 * pulse) + ')')
  dot(375, 125, 10, '#ff7247')
  label('!', 375, 126, 16, '#15181b', true)
  const tag = (kr: string, en: string) => (ko ? kr : en)
  label(tag('해진역', 'Haejin'), 72, 235, 18, 'white', true)
  label(tag('동호역', 'Dongho'), 193, 235, 18, 'white', true)
  label(tag('한강대교', 'Hangang Bridge'), 350, 93, 18, amber, true)
  label(tag('강북 야전병원', 'Field hospital'), 561, 30, 20, '#98ffe0', true)
  label(tag('07호 탑승', 'BUS 07'), 194, 175, 15, amber, true)
  ctx.fillStyle = '#66e7c3'
  ctx.fillRect(608, 53, 18, 6)
  ctx.fillRect(614, 47, 6, 18)
  label(tag('긴급 이송 경로', 'EVAC ROUTE'), 22, 26, 15, amber)
  label(tag('다른 교량 통제', 'OTHER ROUTES CLOSED'), 570, 241, 15, '#ffa086', true)
  ctx.strokeStyle = '#98c5c55a'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, 684, 262)
  ctx.restore()
}
