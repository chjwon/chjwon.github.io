import * as THREE from 'three'

// The bottom half holds pairs of carriage door markings.
export const enum Finish {
  Paint,
  Concrete,
  Louvre,
  Breaker,
  Rescue,
  Bread,
  Guard,
  Vent,
  Platform,
}

export function detailAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const c = canvas.getContext('2d')!
  const rect = (x: number, y: number, w: number, h: number, ink: string) => {
    c.fillStyle = ink
    c.fillRect(x, y, w, h)
  }
  function title(text: string, x: number, y: number, h: number, ink: string) {
    c.fillStyle = ink
    c.font = 'bold ' + h + 'px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText(text, x, y)
  }
  function tile(index: Finish, color: string) {
    c.setTransform(1, 0, 0, 1, (index % 4) * 256, (index >> 2) * 256)
    rect(0, 0, 256, 256, color)
  }
  const black = '#14202b',
    paper = '#ebeadc',
    red = '#ac332d',
    yellow = '#f3bc3c'
  tile(Finish.Paint, '#ffffff')

  // Grain, vertical runoff and aggregate pits on the precast cladding.
  let seed = 875
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  tile(Finish.Concrete, '#bebdb3')
  for (let i = 0; i < 1100; i++) {
    const x = rand() * 255,
      h = rand() * 99
    rect(x, 0, 1, h, 'rgba(21,16,7,.025)')
    rect(x, 256 - h, 1, h, 'rgba(28,17,7,.017)')
    rect(x, rand() * 253, rand() * 1.35, rand() * 1.4, 'rgba(27,16,9,.39)')
  }
  for (let i = 0; i < 4; i++) {
    const x = i & 1 ? 231 : 25,
      y = i < 2 ? 25 : 231
    rect(x, y + 1, 4, 4, '#eeeeeb')
    rect(x, y, 4, 4, '#68695f')
  }

  tile(Finish.Louvre, '#18232b')
  for (let y = 0; y < 256; y += 16) {
    rect(0, y, 256, 9, '#637077')
    rect(0, y + 7, 256, 2, '#a6b5b6')
  }
  tile(Finish.Breaker, paper)
  rect(8, 8, 240, 240, black)
  rect(14, 14, 228, 228, paper)
  rect(14, 14, 228, 56, red)
  title('고압 위험', 128, 57, 42, paper)
  c.fillStyle = yellow
  c.beginPath()
  c.moveTo(128, 76)
  c.lineTo(198, 191)
  c.lineTo(58, 191)
  c.fill()
  title('ϟ', 128, 165, 72, black)
  title('관계자 외 조작 금지', 128, 225, 21, black)

  tile(Finish.Rescue, '#176958')
  rect(9, 9, 238, 238, paper)
  rect(13, 13, 230, 230, '#176958')
  rect(107, 34, 42, 107, paper)
  rect(74, 66, 108, 42, paper)
  title('비상 구호용품', 128, 185, 29, paper)
  title('FIRST  AID', 128, 219, 23, paper)

  tile(Finish.Bread, '#e7d8b5')
  rect(7, 7, 242, 242, '#803222')
  rect(12, 12, 232, 232, '#f2e3c2')
  title('갓 구운', 128, 51, 28, '#692b1c')
  title('소금빵', 128, 109, 61, '#862f1c')
  for (let i = 0; i < 3; i++) {
    c.fillStyle = ['#a35628', '#c97630', '#efa44e'][i]
    c.beginPath()
    c.ellipse(128, 165 - i * 4, 82 - i * 19, 27 + i * 4, -0.14, 0, Math.PI * 2)
    c.fill()
  }
  for (let i = 0; i < 28; i++) rect(91 + rand() * 78, 133 + rand() * 30, 2, 3, paper)
  title('매일 아침  06:00', 128, 231, 20, '#692b1c')

  tile(Finish.Guard, black)
  c.save()
  c.beginPath()
  c.rect(0, 0, 256, 256)
  c.clip()
  for (let i = -1; i < 4; i++) {
    c.fillStyle = yellow
    c.beginPath()
    c.moveTo(i * 96, 0)
    c.lineTo(i * 96 + 44, 0)
    c.lineTo(i * 96 - 20, 256)
    c.lineTo(i * 96 - 64, 256)
    c.fill()
  }
  c.restore()
  tile(Finish.Vent, '#7f8d95')
  for (let i = 0; i < 32; i++) for (let j = 0; j < 32; j++) rect(i * 8, j * 8, 6, 6, black)

  // The front of the approaching four-car train points toward +Z.
  for (let i = 0; i < 16; i++) {
    if (i % 2 === 0) tile(Finish.Platform + (i >> 1), black)
    c.save()
    if (i % 2) c.translate(128, 0)
    c.scale(0.5, 1)
    rect(8, 8, 240, 240, paper)
    rect(17, 17, 222, 222, black)
    title('▲', 128, 82, 66, yellow)
    title(1 + (i >> 2) + '-' + ((i % 4) + 1), 128, 170, 87, paper)
    title('내리는 곳', 128, 218, 29, paper)
    c.restore()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

// A small tile of value noise, filtered by the GPU. Several world-space
// projections break up the otherwise identical cladding panels and steel.
export function wearTexture() {
  const n = 128
  const pixels = new Uint8Array(n * n)
  let seed = 7819
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    pixels[i] = seed >>> 24
  }
  const tex = new THREE.DataTexture(pixels, n, n, THREE.RedFormat)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.generateMipmaps = true
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}
