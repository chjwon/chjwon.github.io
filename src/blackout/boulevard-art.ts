import * as T from 'three'

// Original painted façades, wayfinding and rescue vehicle markings. All
// opaque panels share one texture to keep the street in a single draw.
export const enum Tile {
  Metal,
  Office,
  Bank,
  Suites,
  Glass,
  Skyline,
  Shop,
  Shutter,
  Coffee,
  Mart,
  Chicken,
  Pharmacy,
  Hotel,
  Market,
  Moon,
  Wave,
  Gangnam,
  Bridge,
  Plate,
  Rescue,
  Emergency,
  Cabin,
  Back,
  Warning,
  Karaoke,
  Clinic,
  Inn,
  Metro,
  Watch,
  Safety,
  City,
  Park,
}

export function streetAtlas(random: () => number) {
  const canvas = document.createElement('canvas')
  canvas.width = 4096
  canvas.height = 2048
  const c = canvas.getContext('2d')!
  const white = '#f3fcff',
    ink = '#07121f',
    red = '#ee263a'
  function rect(color: string, x = 0, y = 0, w = 512, h = 512) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function cell(tile: Tile, bg: string) {
    c.restore()
    c.save()
    c.translate((tile % 8) * 512, Math.floor(tile / 8) * 512)
    c.beginPath()
    c.rect(0, 0, 512, 512)
    c.clip()
    rect(bg)
  }
  function text(str: string, x: number, y: number, size: number, color = white, max = 480) {
    c.fillStyle = color
    c.font = `900 ${size}px Arial, "Apple SD Gothic Neo", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, x, y, max)
  }
  function disc(x: number, y: number, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  function gradient(...colors: string[]) {
    const g = c.createLinearGradient(0, 0, 0, 512)
    colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col))
    c.fillStyle = g
    c.fillRect(0, 0, 512, 512)
  }
  function led() {
    for (let i = 0; i < 512; i += 4) {
      rect('#06051335', 0, i, 512, 1)
      rect('#06051335', i, 0, 1, 512)
    }
  }
  cell(Tile.Metal, '#fcfdff')
  for (let i = 0; i < 40000; i++) rect('#05121817', random() * 512, random() * 512, 1, 1 + random())
  for (let i = 0; i < 220; i++) rect('#0b183609', random() * 512, random() * 512, 0.9, 5 + random() * 115)
  for (let type = 1; type <= 5; type++) {
    cell(type, ink)
    const cols = [0, 12, 8, 5, 10, 17][type],
      rows = [0, 6, 5, 6, 5, 15][type]
    const w = 512 / cols,
      h = 512 / rows
    for (let j = 0; j < rows; j++) {
      const floor = j * h
      const warm = random() < 0.33
      const metal = ['', '#303e4a', '#435561', '#2e3a46', '#254056', '#223544'][type]
      rect(metal, 0, floor, 512, h * 0.91)
      rect('#12202a', 0, floor + h * 0.85, 512, h * 0.06)
      rect('#567686', 0, floor + h * 0.92, 512, 1)
      for (let i = 0; i < cols; i++) {
        const x = w * i + 2,
          y = floor + (type === 4 ? 1 : h * 0.11)
        const width = w - 4,
          height = h * (type === 4 ? 0.85 : 0.68)
        const lit = random() < (type === 5 ? 0.35 : type === 3 ? 0.48 : 0.25)
        rect(ink, x - 1, y - 1, width + 2, height + 2)
        rect(lit ? (warm ? '#c69976' : '#80bfcd') : random() > 0.52 ? '#101e2e' : '#0a1625', x, y, width, height)
        if (lit) {
          rect(warm ? '#fff8b1' : '#ecfffb', x + width * 0.06, y + height * 0.14, width * 0.88, height * 0.069)
          rect('#08132838', x, y + height * 0.5, width, height * 0.5)
          if (random() > 0.4) rect('#0b1b2b74', x, y, width * random(), height)
          for (let k = 0; k < 6; k++) {
            const dh = (0.08 + random() * 0.3) * height
            rect('#071628c2', x + random() * width, y + height - dh, width * 0.14, dh)
          }
          if (random() > 0.7)
            for (let l = 0; l < 7; l++) rect('#0b112d66', x, y + l * height * 0.12, width, height * 0.04)
        } else if (random() > 0.69) rect('#364b595e', x, y, width, height * 0.69)
        rect('#607e895e', x + 1, y, 1, height)
        if (type === 3 || type === 2) rect('#101a2a', x + width * 0.5, y, 2, height)
      }
    }
    for (let i = 0; i < 4; i++) rect('#47809412', random() * 512, 0, random() * 85, 512)
  }
  cell(Tile.Shop, '#041017')
  gradient('#172635', '#233c48', '#09161f')
  for (let i = 0; i < 4; i++) {
    const y = i * 93 + 120
    for (let x = 0; x < 512; x += 13) {
      const h = random() * 44 + 18
      rect(['#4b5564', '#385472', '#7e5946', '#325560'][Math.floor(random() * 4)], x, y - h, 9, h)
    }
    rect('#070e19', 0, y, 512, 18)
    rect('#605246', 0, y, 512, 5)
  }
  for (let i = 0; i < 4; i++) {
    rect('#091119', 128 * i, 0, 9, 512)
    rect('#2c4859', 128 * i + 9, 0, 3, 512)
  }
  rect('#eff5ea', 19, 23, 474, 8)
  rect('#6397b21f', 12, 18, 235, 466)
  cell(Tile.Shutter, '#303a45')
  for (let i = 0; i < 512; i += 11) {
    rect('#59606a', 0, i, 512, 3)
    rect('#071924', 0, i + 7, 512, 4)
  }
  for (const [i, [title, sub, bg, color]] of [
    ['해진커피', 'HAEJIN COFFEE', '#331122', '#ffc186'],
    ['하루 24', 'CONVENIENCE', '#005860', '#9cfff9'],
    ['별밤치킨', 'CHICKEN & BEER', '#9c170b', '#ffde5a'],
    ['강남 약국', 'PHARMACY', '#054031', '#80ffa5'],
    ['호텔 연담', 'YEONDAM HOTEL', '#171a25', '#f1c489'],
    ['서초 문고', 'SEOCHO BOOKS', '#ebf9f8', '#0a274a'],
  ].entries()) {
    cell(Tile.Coffee + i, bg)
    rect(color, 0, 24, 512, 9)
    text(title, 256, 219, 222, color, 424)
    text(sub, 256, 400, 87, color, 415)
    rect(color, 0, 478, 512, 9)
  }
  cell(Tile.Moon, ink)
  gradient('#160e48', '#a42567', '#ff8531')
  disc(255, 224, 132, '#ffe4b0')
  for (let i = 0; i < 11; i++) rect('#d54665', 80, 251 + 9 * i, 361, 1 + i * 0.6)
  for (let i = 0; i < 27; i++) {
    const h = 15 + random() * 110
    rect(ink, i * 20, 407 - h, 20, h + 112)
  }
  text('SEOUL', 256, 64, 67, white)
  text('서울의  밤', 256, 443, 66, '#ffcd84')
  led()
  cell(Tile.Wave, ink)
  gradient('#032263', '#0399bc', '#35dbd4')
  for (let i = 0; i < 63; i++) {
    c.strokeStyle = '#d6ffffa8'
    c.beginPath()
    for (let x = 0; x <= 512; x += 4) c.lineTo(x, 313 + Math.sin(0.011 * x + 0.055 * i) * 85 + 2.6 * i)
    c.stroke()
  }
  text('흐름', 256, 155, 126)
  text('S E O U L    2 0 3 1', 256, 43, 34)
  led()
  for (const [i, [title, sub]] of [
    ['강남대로', 'Gangnam-daero'],
    ['한강대교', 'Hangang Bridge'],
  ].entries()) {
    cell(Tile.Gangnam + i, '#06554b')
    c.strokeStyle = '#d7f8ed'
    c.lineWidth = 7
    c.strokeRect(8, 12, 496, 488)
    text('↑', 84, 253, 375, white, 123)
    text(title, 320, 177, 173, white, 323)
    text(sub, 320, 363, 94, white, 324)
  }
  cell(Tile.Plate, white)
  rect('#175299', 0, 0, 42, 512)
  text('서울  08바  0815', 273, 270, 336, ink, 402)
  cell(Tile.Rescue, white)
  text('긴급구조', 256, 177, 241, red, 404)
  text('S E O U L    R E S C U E', 256, 400, 94, '#293345', 473)
  cell(Tile.Emergency, '#c11321')
  text('119', 99, 265, 279, white, 167)
  rect(white, 194, 64, 5, 384)
  text('서울특별시 소방재난본부', 342, 190, 151, white, 265)
  text('SEOUL FIRE & DISASTER', 342, 372, 79, white, 264)
  cell(Tile.Cabin, ink)
  gradient('#102032', '#283d48', '#090f15')
  rect('#587080', 0, 32, 512, 9)
  rect('#20343f', 0, 105, 512, 225)
  for (let i = 0; i < 3; i++) {
    const x = 54 + i * 160
    rect('#07111a', x, 180, 88, 168)
    rect('#0c151a', x - 13, 265, 114, 207)
    rect('#95784f', x + 7, 265, 70, 6)
  }
  rect('#6397b21f', 87, 0, 135, 512)
  rect('#a99b8b1f', 7, 0, 23, 512)
  for (let i = 0; i < 360; i++) rect('#ccffff32', random() * 512, random() * 512, 1, random() * 42)
  cell(Tile.Back, '#05090c')
  text('긴급 출동', 256, 259, 334, '#ffb530', 427)
  led()
  cell(Tile.Warning, '#181d22')
  for (let j = -1; j < 6; j++) {
    const x = j * 112
    c.fillStyle = '#e59c35'
    c.beginPath()
    c.moveTo(x, 0)
    c.lineTo(x + 55, 0)
    c.lineTo(x + 132, 512)
    c.lineTo(x + 77, 512)
    c.fill()
  }
  for (const [i, [label, fg, bg]] of [
    ['노래방', '#ff4ca1', '#310d21'],
    ['피부과', '#59e4ff', '#010e36'],
    ['호텔', '#ffa763', '#3b182a'],
    ['강남역', '#92ffb1', '#064232'],
  ].entries()) {
    cell(Tile.Karaoke + i, bg)
    c.fillStyle = fg
    c.strokeStyle = fg
    c.lineWidth = 9
    c.strokeRect(10, 6, 492, 500)
    c.save()
    c.scale(3.15, 1)
    for (const [k, letter] of Array.from(label).entries())
      text(letter, 81, ((k + 0.5) * 512) / label.length, 127, fg, 133)
    c.restore()
  }
  cell(Tile.Watch, ink)
  gradient('#020504', '#2d3540', '#0f1013')
  disc(256, 252, 171, '#b39976')
  disc(256, 252, 162, '#070e14')
  c.save()
  c.translate(256, 252)
  for (let j = 0; j < 60; j++) {
    c.rotate(Math.PI / 30)
    rect(j % 5 ? '#b2997d' : '#ffdc9a', -2, 129, 5, j % 5 ? 10 : 21)
  }
  c.rotate(0.9)
  rect('#dbc098', -4, -118, 8, 134)
  c.rotate(-1.96)
  rect('#ffe5b2', -7, -96, 14, 106)
  c.restore()
  text('S I   G A N', 256, 44, 43, '#ffe2c1')
  text('시간을 새기다', 256, 464, 44, '#ffe2c1')
  cell(Tile.Safety, '#0d0c0d')
  text('차량 통제', 259, 163, 184, '#ff5916', 429)
  text('우회하세요', 259, 366, 172, '#ffa644', 417)
  led()
  cell(Tile.City, '#0058a3')
  text('강남대로', 256, 165, 212)
  text('Gangnam-daero', 256, 382, 107)
  cell(Tile.Park, '#0d4778')
  text('P', 256, 210, 335)
  text('주차장', 256, 440, 97)
  c.restore()
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
