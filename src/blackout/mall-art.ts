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
  Tailor,
  Hair,
  Shoes,
  Optics,
  Print,
  Note,
  Shelter,
  Warning,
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
  // Slow seepage below the grout and dust around the tile skirting.
  for (let i = 0; i < 226; i++) {
    const x = random() * 502,
      y = Math.floor(random() * 6) * 42
    rect('#46362414', x, y, random() * 7, 6 + random() * 36)
  }
  for (let i = 0; i < 320; i++) {
    const height = random() * 26
    rect('#51423218', random() * 507, 256 - height, random() * 5, height)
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
  label('Exit   Gangnam-daero', 270, 186, 44, 214, '#ffdf85')
  label('04', 452, 126, 111, 88, '#ffe590')
  begin(Tile.Back, '#091723')
  circle(61, 128, 48, '#d94165')
  label('8', 61, 131, 69, 41, '#ffffff')
  label('동호역', 282, 100, 93, 204, '#bcebed')
  label('Dongho Station', 282, 190, 43, 191, '#93cfde')
  label('↑', 452, 110, 154, 58, '#eaffff')
  begin(Tile.Level, '#0d191c')
  rect('#ccb077', 0, 0, 13, 256)
  label('B1', 120, 135, 154, 163, '#ecd098')
  label('동호지하상가', 356, 102, 73, 227, '#eeffff')
  label('Dongho Arcade', 350, 182, 44, 221, '#cfdad2')
  const paper = '#e4e1cb',
    ink = '#1f2830',
    red = '#a02c22'
  // South entrance on the left. The two rows of bays match the playable mall.
  begin(Tile.Map, paper)
  rect(ink, 0, 0, 512, 50)
  label('동호지하상가 안내도', 184, 28, 29, 295, '#ffffff')
  label('B1', 451, 28, 26, 85, paper)
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 14; i++) {
      const x = 39 + 31 * i,
        y = 66 + row * 125,
        shelter = row === 0 && i === 10
      rect(shelter ? red : i % 3 ? '#95ac9d' : '#c6a66e', x, y, 28, 45)
      if (!shelter) label(String(101 + row * 14 + i), x + 14, y + 21, 13, 24, ink)
    }
  rect(red, 88, 149, 312, 5)
  streak(398, 136, 414, 151, 6, red)
  streak(413, 150, 398, 164, 6, red)
  label('동호역', 45, 153, 22, 72, ink)
  label('출구 4', 463, 153, 22, 72, ink)
  label('대피소', 363, 126, 18, 75, red)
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
  // Painted signs use different local business identities and slightly
  // sun-faded inks instead of a template or an emissive halo on every bay.
  begin(Tile.Photo, '#243b42')
  for (const x of [32, 457]) for (let y = 15; y < 251; y += 32) rect('#91afa4', x, y, 23, 19)
  label('한빛사진관', 256, 102, 92, 361, paper)
  label('증명사진   ·   즉석 인화', 256, 194, 31, 320, paper)
  begin(Tile.Bloom, '#e8d7b6')
  label('수 연 꽃 집', 251, 145, 102, 442, '#5e392c')
  rect('#50754f', 0, 0, 512, 24)
  begin(Tile.Music, '#322f28')
  circle(116, 128, 87, '#160f0e')
  circle(116, 128, 32, '#b7833e')
  circle(116, 128, 7, paper)
  label('청음사', 335, 107, 82, 223, paper)
  label('중고 음반 매입', 335, 189, 30, 210, '#d4ae81')
  begin(Tile.Clock, '#673a29')
  rect('#e7c894', 12, 15, 488, 226)
  rect('#673a29', 17, 21, 478, 214)
  label('정 시 당', 246, 110, 82, 339, paper)
  label('시계 수리  ·  귀금속', 256, 192, 32, 312, '#e7c894')
  begin(Tile.Cafe, '#403129')
  label('은하 다방', 254, 117, 99, 405, '#f7d39a')
  label('커피  ·  쌍화차', 254, 203, 30, 215, paper)
  begin(Tile.Bookshop, '#2b503e')
  label('한결문고', 203, 130, 108, 328, paper)
  rect(paper, 385, 43, 3, 169)
  label('도서', 447, 93, 41, 88, paper)
  label('문구', 447, 163, 41, 88, paper)
  begin(Tile.Beauty, '#e9dbcb')
  label('미광화장품', 252, 137, 95, 407, '#632f3a')
  rect('#632f3a', 0, 228, 512, 28)
  begin(Tile.Pharmacy, '#ffffef')
  rect('#1a7761', 36, 108, 123, 42)
  rect('#1a7761', 77, 63, 41, 135)
  label('새봄약국', 325, 134, 91, 278, red)
  begin(Tile.Tailor, '#203049')
  label('옷 수 선', 248, 106, 110, 330, paper)
  label('지퍼 교체   ·   기장 수선', 252, 199, 31, 321, '#bbcdcc')
  begin(Tile.Hair, '#bfad93')
  rect('#524539', 16, 12, 480, 230)
  label('미소 미용실', 251, 140, 87, 426, '#ffedcb')
  begin(Tile.Shoes, '#163125')
  label('동화구두', 251, 109, 92, 343, paper)
  label('맞춤   /   수선', 251, 195, 32, 230, paper)
  begin(Tile.Optics, '#cedcd9')
  label('빛나안경', 246, 125, 108, 380, '#1c4145')
  rect('#29605e', 0, 222, 512, 34)

  begin(Tile.Print, paper)
  rect(red, 0, 0, 154, 256)
  label('07', 75, 136, 101, 122, paper)
  label('구조 버스', 327, 86, 63, 287, ink)
  label('4번 출구 집결', 326, 181, 46, 296, red)
  begin(Tile.Note, '#eee3bc')
  for (let i = 0; i < 6; i++) rect('#71829755', 0, i * 43 + 36, 512, 2)
  c.save()
  c.translate(5, 13)
  c.rotate(-0.042)
  label('지우야, 엄마는', 220, 60, 48, 400, '#263665')
  label('4번 출구 앞에서', 257, 129, 49, 435, '#263665')
  label('기다릴게!', 319, 199, 50, 346, '#263665')
  streak(89, 157, 289, 159, 5, red)
  c.restore()
  for (const x of [14, 392]) rect('#a87f3b70', x, 0, 105, 29)
  begin(Tile.Shelter, '#245447')
  label('←', 91, 115, 142, 118, paper)
  label('임시 대피소', 329, 98, 64, 308, paper)
  label('SHELTER', 328, 186, 46, 257, paper)
  begin(Tile.Warning, paper)
  rect(red, 8, 8, 496, 71)
  label('긴 급 공 지', 256, 47, 42, 349, paper)
  label('경비 로봇 오작동', 256, 130, 49, 432, ink)
  label('순찰 구역 접근 금지', 256, 208, 38, 392, red)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
