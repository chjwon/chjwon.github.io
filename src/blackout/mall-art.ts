import * as T from 'three'

export const enum Tile {
  Metal,
  Cloth,
  Vent,
  Marble,
  Books,
  Clothes,
  Shutter,
  Glass,
  Exit,
  Back,
  Map,
  Level,
  FuseA,
  FuseB,
  Caution,
  Panel,
  Photo,
  Bloom,
  Music,
  Clock,
  Cafe,
  Bookshop,
  Beauty,
  Pharmacy,
  Ice,
  Hair,
  Shoes,
  Optics,
  Print,
  Film,
  Launch,
  Garden,
}

export function paintMall(random: () => number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')!
  function rect(color: string, x = 0, y = 0, w = 512, h = 256) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function begin(id: Tile, color: string) {
    c.setTransform(1, 0, 0, 1, (id % 4) * 512, Math.floor(id / 4) * 256)
    rect(color)
  }
  function label(str: string, x: number, y: number, size: number, width: number, color: string) {
    c.fillStyle = color
    c.font = `bold ${size}px "Arial", "Apple SD Gothic Neo", sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, x, y, width)
  }
  function circle(x: number, y: number, r: number, color: string) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  function streak(x: number, y: number, x2: number, y2: number, w: number, color: string) {
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x2, y2)
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke()
  }
  begin(Tile.Metal, '#fcffff')
  for (let i = 0; i < 150; i++) rect('#07131b05', 0, random() * 256, 512, random() * 4)
  for (let i = 0; i < 32000; i++) rect('#10181620', random() * 512, random() * 256, 1, 1)
  begin(Tile.Cloth, '#d5cebc')
  for (let i = 0; i < 512; i += 4) {
    rect('#544a4219', i, 0, 1, 256)
    rect('#674d451b', 0, i / 2, 512, 1)
  }
  begin(Tile.Vent, '#142834')
  for (let i = 0; i < 23; i++) {
    rect('#020b11', 2, 11 * i, 508, 6)
    rect('#53818b', 2, 11 * i + 6, 508, 1)
  }
  begin(Tile.Marble, '#91a6a6')
  for (let i = 0; i < 3500; i++) {
    const x = random() * 512,
      y = random() * 256
    streak(x, y, x + random() * 21, y + random() * 11, 0.61, '#e7ffff24')
  }
  for (let i = 0; i < 6; i++) {
    rect('#112837', i * 85, 0, 3, 256)
    rect('#b2bec2', i * 85 + 4, 0, 3, 256)
    rect('#293633', 0, i * 42, 512, 2)
  }
  begin(Tile.Books, '#151317')
  const bindings = ['#a28070', '#d8ceac', '#856a54', '#35605b', '#964956', '#3886a1']
  for (let i = 1; i <= 4; i++) {
    for (let x = 0; x < 509; x += 8) {
      const h = 25 + random() * 29
      rect(bindings[Math.floor(random() * 6)], x, i * 64 - h - 5, 7, h)
      rect('#ece5dc', x, i * 64 - h + 3, 7, 3)
      rect('#3e3533', x, i * 64 - 14, 7, 2)
    }
    rect('#563735', 0, i * 64 - 5, 512, 4)
    rect('#baa480', 0, i * 64 - 4, 512, 1)
  }
  begin(Tile.Clothes, '#193242')
  rect('#b5936c', 0, 59, 512, 5)
  for (let x = 0; x < 501; x += 24) {
    const color = bindings[Math.floor(random() * 6)]
    const h = 78 + random() * 75
    const y = 70 + random() * 15
    rect('#d6c691', x + 11, 59, 3, 26)
    rect(color, x, y, 27, h)
    rect('#1e192844', x + 13, y, 11, h)
    rect('#fffff736', x + 3, y, 4, h)
    rect('#f5dfb8', x + 2, y + 8, 7, 9)
  }
  begin(Tile.Shutter, '#636873')
  for (let i = 0; i < 256; i += 9) {
    rect('#151524', 0, i, 512, 3)
    rect('#bdced5', 0, i + 3, 512, 1)
    rect('#3b464e', 0, i + 6, 512, 3)
  }
  for (let i = 0; i < 275; i++) rect('#01151915', random() * 512, 0, random() * 4, random() * 256)
  for (let i = 0; i < 30; i++) {
    const x = random() * 460 + 21,
      y = random() * 213 + 20
    streak(x, y, x + random() * 17, y - random() * 13, 1, '#e2d1a86c')
  }
  begin(Tile.Glass, '#162634')
  for (let i = 0; i < 4; i++) {
    rect('#98dedc78', i * 140, 0, 4, 256)
    rect('#213d4e', i * 140 + 25, 62, 55, 128)
    rect('#96587c', i * 140 + 25, 60, 55, 5)
  }
  c.save()
  c.beginPath()
  c.rect(0, 0, 512, 256)
  c.clip()
  for (let i = 0; i < 19; i++) {
    let x = 317,
      y = 104
    const angle = i / 3
    for (let j = 0; j < 9; j++) {
      const u = x + (random() - 0.5) * 20 + Math.sin(angle) * 27,
        v = y + (random() - 0.5) * 13 + Math.cos(angle) * 26
      streak(x, y, u, v, random() + 0.23, '#c2fdfdb9')
      if (random() > 0.64) streak(x, y, x + random() * 14 - 6, y + random() * 20, 0.7, '#d4dfed92')
      x = u
      y = v
    }
  }
  c.restore()
  begin(Tile.Exit, '#101921')
  rect('#ffbb35', 0, 0, 108, 256)
  label('↑', 54, 119, 211, 80, '#071118')
  label('나가는 곳', 279, 100, 91, 239, '#ffcf59')
  label('Exit   /   Street', 270, 186, 44, 214, '#ffdf85')
  label('03', 452, 126, 111, 88, '#ffe590')
  begin(Tile.Back, '#091723')
  circle(61, 128, 48, '#d94165')
  label('8', 61, 131, 69, 41, '#ffffff')
  label('해진역', 282, 100, 93, 204, '#bcebed')
  label('Haejin Station', 282, 190, 43, 191, '#93cfde')
  label('↑', 452, 110, 154, 58, '#eaffff')
  begin(Tile.Level, '#0d191c')
  rect('#72efe2', 0, 0, 13, 256)
  label('B1', 120, 135, 154, 163, '#8afff1')
  label('해진상가', 356, 102, 73, 227, '#eeffff')
  label('ARCADE', 350, 182, 44, 221, '#bffffe')
  begin(Tile.Map, '#18323b')
  label('상가 안내도   DIRECTORY', 195, 32, 31, 355, '#ffffff')
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 11; i++) {
      rect(['#64beb9', '#cc809b', '#b7a35d'][(row + i) % 3], 17 + 44 * i, 56 + row * 103, 39, 67)
      label(String(101 + row * 11 + i), 36 + 44 * i, 95 + row * 103, 13, 29, '#142127')
    }
  rect('#fffbde', 17, 138, 479, 4)
  circle(282, 140, 11, '#ff6936')
  for (const k of [0, 1]) {
    begin(k ? Tile.FuseB : Tile.FuseA, '#211c11')
    rect('#ffb938', 2, 2, 508, 252)
    rect('#181517', 11, 11, 490, 234)
    label(k ? 'B' : 'A', 124, 143, 248, 159, '#ffca59')
    label('퓨즈함', 344, 101, 67, 179, '#ffffcb')
    label('F U S E', 344, 175, 47, 150, '#ffce6f')
  }
  begin(Tile.Caution, '#d29429')
  c.save()
  c.beginPath()
  c.rect(0, 0, 512, 256)
  c.clip()
  for (let i = -2; i < 6; i++) streak(116 * i, 257, i * 116 + 100, 0, 54, '#0c161a')
  c.restore()
  begin(Tile.Panel, '#0b1a1d')
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 6; j++) {
      const x = 13 + i * 27,
        y = 11 + j * 40
      rect('#3a555c', x, y, 23, 34)
      rect('#142225', x + 2, y + 2, 19, 27)
      rect(random() > 0.76 ? '#ff7539' : '#62b18e', x + 4, y + 4, 12, 4)
    }
  const shops = [
    ['한빛사진', 'STUDIO   /   1994', '#9efffa'],
    ['수연꽃집', 'FLOWER  MARKET', '#ff80cc'],
    ['해진음반', 'VINYL   &   TAPE', '#bda3fd'],
    ['정시당', 'WATCH  REPAIR', '#c0ffec'],
    ['은하다방', 'COFFEE   /   TEA', '#ffba82'],
    ['한결문고', 'BOOKS   B1', '#79ffce'],
    ['미광뷰티', 'COSMETICS', '#ec75ef'],
    ['새봄약국', 'PHARMACY', '#89ffcc'],
    ['빙하당', 'ICE  CREAM', '#beebff'],
    ['미소미용실', 'HAIR  SALON', '#ff88d2'],
    ['동화구두', 'HANDMADE', '#d599eb'],
    ['빛나안경', 'OPTICAL', '#84e9ff'],
  ]
  for (let i = 0; i < shops.length; i++) {
    const [name, sub, color] = shops[i]
    begin(Tile.Photo + i, '#07151c')
    rect(color, 11, 16, 490, 3)
    rect(color, 11, 238, 490, 3)
    c.shadowBlur = 13
    c.shadowColor = color
    label(name, 256, 102, 111, 376, color)
    c.shadowBlur = 0
    label(sub, 256, 197, 38, 274, color)
  }
  for (let k = 0; k < 4; k++) {
    begin(Tile.Print + k, ['#20233d', '#731f52', '#122e37', '#182634'][k])
    const ink = ['#cf9aff', '#ffd295', '#94ffee', '#fb84c6'][k]
    for (let j = 0; j < 10; j++) {
      circle(365, 126, 112 - j * 10, ink)
      circle(365, 126, 108 - j * 10, '#101c2a')
    }
    label(['자정', '심야', '달빛', '정원'][k], 122, 126, 94, 196, ink)
    label(['MIDNIGHT', 'NOIR', 'LUNAR', 'GARDEN'][k], 131, 211, 23, 190, ink)
    rect(ink, 21, 31, 112, 5)
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
