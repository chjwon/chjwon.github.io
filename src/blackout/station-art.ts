import * as THREE from 'three'

// Each cell is a painted station asset. Share one atlas between the station,
// the passing train, the skyline and all their reflected geometry.
export const enum Art {
  Steel,
  Name,
  Exit,
  Transfer,
  Departure,
  Gate,
  Convenience,
  Bakery,
  Security,
  Warning,
  Incoming,
  Timetable,
  Map,
  Assembly,
  Emergency,
  WorkOrder,
  Shutter,
  Shop,
  Window,
  Facade,
  Skyline,
  Clock,
  Tiles,
  Hose,
  Train,
  Coach,
  Interior,
  TrainDoor,
  Closed,
  Board,
  Tactile,
  Bars,
}

export function stationAtlas(rng: () => number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')!
  function fill(color: string, x = 0, y = 0, w = 512, h = 256) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function text(label: string, x: number, y: number, size: number, color = '#f3ffff', max = 490) {
    c.fillStyle = color
    c.font = `bold ${size}px Arial, "Apple SD Gothic Neo", sans-serif`
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    c.fillText(label, x, y, max)
  }
  function circle(x: number, y: number, radius: number, color: string) {
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function cell(index: Art, color: string) {
    c.setTransform(1, 0, 0, 1, (index % 4) * 512, Math.floor(index / 4) * 256)
    fill(color)
  }
  function fade(color: string, y = 0, h = 256) {
    const gradient = c.createLinearGradient(0, y, 0, y + h)
    gradient.addColorStop(0, color)
    gradient.addColorStop(1, 'rgba(2,13,19,0)')
    c.fillStyle = gradient
    c.fillRect(0, y, 512, h)
  }
  function windows(y: number, h: number) {
    fill('#071720', 0, y, 512, h)
    for (let i = 0; i < 8; i++) {
      const x = 64 * i
      fill('#35525b', x, y, 60, h - 4)
      fill('#10252f', x + 3, y + 3, 54, h - 9)
      fill('#2d4651', x + 4, y + 4, 52, 6)
      if (rng() > 0.8) {
        const tint = rng() > 0.35 ? '#c6d4d8' : '#ffcd85'
        c.globalAlpha = 0.3 + rng() * 0.7
        fill(tint, x + 4, y + 5, 52, h - 12)
        c.globalAlpha = 1
        fill('#fffffb', x + 8, y + 5, 44, 3)
        for (let j = 0; j < 6; j++) fill('#122c4266', x + 5 + j * 8, y + h - 10 - rng() * 5, 8, 6)
        fill('#0a2739a1', x + 30, y + 4, 3, h - 10)
      }
    }
  }
  cell(Art.Steel, '#f6f9fb')
  for (let i = 0; i < 90; i++) fill('#152f3c07', 0, rng() * 256, 512, rng() * 3)
  for (let i = 0; i < 48000; i++) fill('#122e3212', rng() * 512, rng() * 256, 1, 1)
  cell(Art.Name, '#effffa')
  fill('#d93e73', 0, 108, 512, 40)
  circle(256, 128, 112, '#d93e73')
  circle(256, 128, 100, '#f4fff9')
  text('815', 256, 69, 35, '#a8214e')
  text('해 진', 256, 130, 58, '#071725')
  text('Haejin', 256, 181, 28, '#102536')
  text('석촌', 72, 78, 28, '#263840')
  text('Seokchon', 72, 176, 21, '#263840')
  text('동호', 440, 78, 28, '#263840')
  text('Dongho', 440, 176, 21, '#263840')
  text('→', 453, 128, 57)
  cell(Art.Exit, '#0d1820')
  fill('#ffd036', 5, 12, 118, 231)
  text('↑', 64, 111, 181, '#101721', 74)
  text('나가는 곳', 256, 98, 88, '#ffe063', 217)
  text('Exit', 193, 186, 61, '#ffe063', 79)
  text('1–4', 434, 132, 110, '#ffe063', 92)
  cell(Art.Transfer, '#0b171c')
  text('↗', 60, 124, 150, '#e1ffff', 84)
  c.save()
  c.scale(0.52, 1)
  circle(333, 128, 88, '#ed3668')
  c.restore()
  text('8', 173, 135, 110, '#ffffff', 33)
  text('동 호 방면', 360, 95, 84, '#ffffff', 206)
  text('To Dongho', 345, 187, 58, '#beecf3', 177)
  cell(Art.Departure, '#071012')
  text('동호행', 111, 72, 75, '#ecffda')
  text('운행 지연', 366, 72, 70, '#ff7040')
  text('DONGHO', 114, 185, 48, '#84d3ba')
  text('DELAYED', 355, 185, 49, '#ffb125')
  for (let x = 0; x < 512; x += 4) fill('#00151595', x, 0, 1, 256)
  for (let y = 0; y < 256; y += 6) fill('#00151595', 0, y, 512, 2)
  cell(Art.Gate, '#162535')
  fill('#ee3d6e', 0, 0, 512, 53)
  text('8   │   815', 252, 31, 42, '#fffffa')
  text('해   진', 255, 121, 117)
  text('Haejin', 254, 209, 51, '#ecece5')
  cell(Art.Convenience, '#c9fbee')
  fill('#099483', 0, 0, 512, 31)
  fill('#fb843a', 0, 221, 512, 33)
  text('하루 24', 256, 136, 118, '#074042')
  cell(Art.Bakery, '#6c2519')
  text('해진제과', 253, 101, 106, '#ffc686')
  text('H A E J I N   B A K E R Y', 254, 199, 37, '#ffd6b6')
  cell(Art.Security, '#172c37')
  text('역무실', 253, 102, 115, '#ecfaff')
  text('Station office', 256, 201, 42, '#a4c2cc')
  cell(Art.Warning, '#7b1f1b')
  text('비상 통화', 256, 100, 107, '#ffe9db')
  text('E M E R G E N C Y', 256, 206, 46, '#ffd4d0')
  cell(Art.Incoming, '#001e23')
  text('열차 진입', 252, 76, 78, '#93fff6')
  text('ARRIVING', 256, 176, 54, '#82d2cf')
  fill('#33d6c8', 0, 238, 512, 14)
  cell(Art.Timetable, '#c4e6ea')
  fill('#052735', 0, 0, 512, 38)
  text('열차 시간표   Train timetable', 251, 21, 26)
  for (let i = 0; i < 18; i++) {
    if (i % 2 === 1) fill('#a6c2c4', 10, 41 + 12 * i, 492, 12)
    text(
      `${(i + 5).toString().padStart(2, '0')}       02     11     16     25     31     42     47     53     58`,
      246,
      48 + 12 * i,
      11,
      '#14262a',
    )
  }
  cell(Art.Map, '#edece1')
  const ink = '#172331'
  fill(ink, 0, 0, 512, 50)
  text('8호선 노선도', 101, 27, 26)
  text('Line 8', 437, 27, 22)
  fill('#448b74', 61, 50, 8, 206)
  fill('#d89639', 445, 50, 8, 206)
  fill('#c13c61', 0, 134, 512, 11)
  for (const [i, stop] of ['석촌', '해진', '동호', '한강공원'].entries()) {
    const x = 65 + 128 * i
    circle(x, 139, 15, ink)
    circle(x, 139, 11, i === 1 ? '#c13c61' : '#ffffff')
    fill('#edece1', x - 47, 80, 94, 42)
    text(stop, x, 102, 23, ink)
  }
  text('▲ 현 위치', 193, 183, 18, '#b61b24')
  text('동호 방면   →', 321, 217, 20, ink)
  cell(Art.Assembly, '#ede9d4')
  fill('#932221', 8, 8, 496, 68)
  text('긴급 대피 안내', 256, 45, 46)
  text('동호역  4번 출구', 256, 130, 56, ink)
  text('마지막 구조 버스   07호', 256, 210, 40, '#932221')
  cell(Art.Emergency, '#bb321c')
  fill('#49190e', 6, 7, 500, 242)
  text('!', 98, 137, 218, '#ffad85')
  text('비상 정지', 326, 94, 76, '#ff9d6d')
  text('STOP', 324, 184, 67, '#ffe1bd')
  cell(Art.WorkOrder, '#f2e8cc')
  text('해진역   야간 근무표', 224, 45, 40, ink)
  fill(ink, 26, 76, 456, 4)
  text('신호 담당     한서진', 229, 125, 39, ink)
  fill(ink, 26, 163, 456, 2)
  text('점검 구역    전력반 A · B', 231, 201, 33, '#912523')
  for (const x of [24, 399]) fill('#99835377', x, 2, 88, 17)
  cell(Art.Shutter, '#2c4146')
  for (let y = 0; y < 256; y += 8) {
    fill('#081318', 0, y, 512, 2)
    fill('#4b6065', 0, y + 2, 512, 1)
    fill('#1a2f34', 0, y + 5, 512, 2)
  }
  fade('#04080e', 0, 119)
  for (let i = 0; i < 360; i++) fill('#0615221c', rng() * 512, 0, rng() * 4, rng() * 237)
  cell(Art.Shop, '#17282a')
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 39; i++) {
      const h = 18 + rng() * 26
      fill(
        ['#d96b4b', '#758e6c', '#9d8751', '#bac9c1', '#435c5f'][Math.floor(rng() * 5)],
        14 * i,
        64 * row + 56 - h,
        12,
        h,
      )
      fill('#d0d3ab', 14 * i, 64 * row + 42, 10, 3)
    }
    fill('#0a1a24', 0, 64 * row + 56, 512, 8)
    fill('#547273', 0, 64 * row + 56, 512, 2)
  }
  fade('#05101ae1')
  fill('#0315187a')
  cell(Art.Window, '#0c202b')
  for (let i = 0; i < 5; i++) windows(i * 51, 51)
  cell(Art.Facade, '#162536')
  for (let i = 0; i < 6; i++) windows(i * 43, 40)
  cell(Art.Skyline, '#132327')
  fade('#4d5e6c')
  for (let i = 0; i < 31; i++) {
    const h = rng() * 130 + 40
    fill('#07111b', i * 17, 256 - h, 19, h)
    for (let j = 0; j < h - 5; j += 5) if (rng() > 0.3) fill('#638690', i * 17 + 2, 256 - h + j, 11, 2)
  }
  // A round clock in a 2:1 cell, mounted in a square case.
  cell(Art.Clock, ink)
  c.save()
  c.scale(2, 1)
  c.translate(128, 128)
  circle(0, 0, 117, '#dadbc8')
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0
    fill(ink, major ? -3 : -1, -107, major ? 6 : 2, major ? 19 : 8)
    c.rotate(Math.PI / 30)
  }
  text('해진교통', 0, 53, 14, ink)
  // Station power failed at 23:58.
  fill(ink, -5, -66, 10, 80)
  c.rotate(-Math.PI / 15)
  fill(ink, -3, -94, 6, 110)
  c.rotate(2.51)
  fill('#ba351d', -1, -95, 2, 115)
  circle(0, 0, 6, '#ba351d')
  c.restore()
  cell(Art.Tiles, '#515753')
  for (let j = 0; j < 6; j++)
    for (let i = 0; i < 6; i++) {
      const tint = ['#b9b6a7', '#acaea4', '#c4c3b8'][Math.floor(rng() * 3)]
      fill(tint, i * 85.33 + 1, j * 42.67 + 1, 84.33, 41.67)
      fill('#ffffff48', i * 85.33 + 1, j * 42.67 + 1, 84, 1)
    }
  for (let i = 0; i < 125; i++) fill('#524a3316', rng() * 512, 0, rng() * 6, rng() * 128)
  fade('#241c1477', 0, 60)
  cell(Art.Hose, '#922521')
  text('소 화 전', 256, 106, 83)
  text('FIRE HYDRANT', 256, 192, 30)
  cell(Art.Train, '#283945')
  text('동호  Dongho', 256, 136, 79, '#ffd596')
  cell(Art.Coach, '#b1ced4')
  fill('#182f47', 0, 86, 512, 88)
  fill('#d03264', 0, 187, 512, 18)
  text('해진교통', 116, 135, 39)
  text('H A E J I N   R A I L', 337, 135, 29)
  cell(Art.Interior, '#6f949c')
  fill('#c6eddf', 0, 0, 512, 25)
  fill('#e2ffff', 0, 0, 512, 9)
  for (let i = 0; i < 4; i++) {
    fill('#192d39', i * 126 + 22, 57, 102, 112)
    fill('#2a4456', i * 126 + 27, 62, 92, 102)
    fill('#acc3c3', i * 126 + 10, 26, 7, 222)
    fill('#234362', i * 126 + 21, 178, 102, 45)
    fill('#2d5e70', i * 126 + 21, 212, 102, 12)
    fill('#bfd6cd', i * 126 + 38, 23, 3, 39)
    fill('#bfd6cd', i * 126 + 32, 61, 14, 6)
  }
  cell(Art.TrainDoor, '#7696a1')
  for (let i = 0; i < 2; i++) {
    fill('#112432', i * 256, 0, 6, 256)
    fill('#0a222a', i * 256 + 36, 36, 189, 132)
    fill('#2a454a', i * 256 + 47, 42, 168, 120)
    fill('#c93460', i * 256 + 6, 178, 250, 16)
    fill('#d3b057', i * 256 + 45, 232, 166, 5)
  }
  cell(Art.Closed, '#e9e6d8')
  text('출입 금지', 256, 99, 88, '#a42119')
  text('NO ENTRY', 256, 192, 38, ink)
  cell(Art.Board, '#159479')
  text('탑승   BOARD', 255, 132, 80)
  cell(Art.Tactile, '#b87b27')
  for (let i = 0; i < 5; i++) {
    fill('#7a501b', i * 102 + 20, 5, 66, 245)
    fill('#efad49', i * 102 + 17, 6, 62, 239)
    fill('#ffdf84', i * 102 + 16, 6, 6, 239)
  }
  cell(Art.Bars, '#17282f')
  for (let i = 0; i < 32; i++) fill('#0c191d', i * 16, 0, 9, 256)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
