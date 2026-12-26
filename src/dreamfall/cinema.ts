import { Art, ease } from './cinema-art'

// Timeline is sampled from the game clock, including when seeking to the
// final stamp. No state or assets need to be loaded before replaying a shot.
export const durations = [18, 4, 5, 13, 5, 4, 12, 6, 13, 20, 20]
// The childhood memories are presented as written lines over the scene.
export const isMemory = (scene: number, row: number) =>
  (scene === 3 && row === 0) ||
  (scene === 6 && row === 1) ||
  (scene === 8 && row === 0) ||
  (scene === 9 && row === 1)
export const dialogue: [number, number, string, string][][] = [
  [
    [0.45, 3.4, '새벽 다섯 시 오십구 분. 마지막 우편물입니다.', '5:59 a.m. Last letter of the morning.'],
    [4.86, 7.95, '주소 없음. 발송인에게 반송합니다.', 'No such address. Return to sender.'],
    [9.35, 13.55, '주소가 없다고? 저기 보이는데…', 'Gone? But I can see the house from here…'],
    [14.35, 17.8, '잠깐, 그 편지는 내가 배달할게.', 'Wait. I’ll take it there myself.'],
  ],
  [[0.35, 3.8, '편지가 저 기울어진 별관으로 들어갔다.', 'The letter went into that tilted annex.']],
  [[0.6, 4.72, '배달로가 끊겼어.', 'The mail route ends in midair.']],
  [
    [3.3, 8.25, '별을 붙여 두면 멀리서도 보이겠지?', 'With a star on it, you’ll see it from far away, right?'],
    [8.6, 12.8, '이 엽서에 다리 건너편이 그려져 있어.', 'This postcard shows the other side of the bridge.'],
  ],
  [
    [
      1.48,
      4.81,
      '표찰에 찍힌 소인… 엽서에도 똑같이 찍혀 있어.',
      'That mark on the tag… it’s on the postcard too.',
    ],
  ],
  [[0.77, 3.79, '또 반송함이야. 저 편지를 꺼내야 해.', 'Back in the returns bin. I need to get it out.']],
  [
    [1.17, 4.82, '이 고래… 어디서 봤더라?', 'That whale… where have I seen it before?'],
    [5.9, 9.3, '작년보다 여기까지 컸어!', 'Look how much I grew since last year!'],
    [9.52, 11.87, '나도 저기서 키를 쟀는데.', 'They measured me here, too.'],
  ],
  [
    [0.31, 2.97, '셔터가 닫혀 있잖아.', 'The shutters are down.'],
    [3.1, 5.8, '우표 안에서 연필 소리가 들려.', 'A pencil scratching… inside the stamp.'],
  ],
  [
    [1.23, 5.23, '이사 가면 우리 집은 누가 기억해?', 'When we move away, who will remember our house?'],
    [7.63, 12.7, '이제 골목 하나만 더 건너면 돼.', 'Just one more street to cross.'],
  ],
  [
    [0.53, 3.85, '수평동 17번지. 여기였어.', '17, Supyeong-dong. Here it is.'],
    [
      5.12,
      10.88,
      '어른이 되면 우리 집이 어디였는지 한 번만 찾아와 줘.',
      'When you grow up, come find our house. Just once.',
    ],
    [11.43, 15.15, '이 글씨는… 아홉 살 때 내 글씨야.', 'That’s my handwriting. I was nine.'],
    [15.66, 19.78, '편지를 기다리고 있던 건 나였구나.', 'I was the one waiting for a letter.'],
  ],
  [
    [3.4, 6.73, '집이 있던 자리는 비어 있었다.', 'The place where my house stood was empty.'],
    [9.58, 11.98, '찾았어.', 'I found it.'],
  ],
]

const ink = '#122935',
  deep = '#081d29',
  paper = '#ffefce',
  amber = '#ffc578',
  bronze = '#ad6b39'
const serif = '"AppleMyungjo", "Batang", Georgia, serif'

function clock(a: Art, x: number, y: number, scale: number, tick = 0) {
  a.at(x, y, scale, 0, () => {
    a.box(-148, 119, 296, 41, '#132638', 6)
    a.box(-143, 122, 286, 3, '#8b704d')
    a.circle(0, 0, 151, deep)
    a.circle(
      0,
      -3,
      147,
      a.gradient(-153, 151, [
        [0, '#87abac'],
        [0.5, '#37626a'],
        [1, '#0c2f3e'],
      ]),
    )
    a.circle(0, 0, 131, '#c89558')
    a.circle(0, 0, 128, ink)
    a.circle(
      0,
      0,
      122,
      a.gradient(-120, 145, [
        [0, '#9c9272'],
        [0.16, '#eddfbb'],
        [0.85, '#fdefcc'],
        [1, '#e0b992'],
      ]),
    )
    for (let i = 0; i < 60; i++) {
      const angle = (i * Math.PI) / 30
      const s = Math.sin(angle),
        c = Math.cos(angle),
        len = i % 5 ? 110 : 101
      a.path('#0e2931', i % 5 ? 1 : 3, s * len, c * len, s * 116, c * 116)
    }
    for (let i = 1; i <= 12; i++) {
      if (i % 6 === 0) continue
      const angle = (i * Math.PI) / 6
      a.text(String(i), 88 * Math.sin(angle), -88 * Math.cos(angle), 15, ink, 22, 'serif')
    }
    a.star(-45, 0, 13, '#b16d44')
    a.star(45, 0, 13, '#b16d44')
    a.path(ink, 9, 0, 2, 1.6 - tick * 1.6, 77)
    a.path(ink, 5, 0, 2, -10.8 + tick * 10.8, -105)
    a.circle(0, 0, 10, '#683d2e')
    a.circle(-1, -2, 5, '#d6974b')
    a.path('#fff8d61c', 0, -122, -30, -86, -79, 93, -58, 114, 4)
    a.box(-61, 126, 122, 36, '#b18854', 3)
    a.box(-58, 129, 116, 30, deep, 3)
    a.text(tick > 0.66 ? '06:00' : '05:59', 0, 145, 24, amber, 102, 'monospace')
  })
}

function desk(a: Art, vacant: boolean, tick = 0) {
  a.city(a.drift * 1.3, 0.35, vacant)
  a.box(-1400, -1600, 2800, 1780, vacant ? '#ffbe7430' : '#11355647')
  for (let i = -4; i <= 4; i++) {
    const x = 315 + i * 630
    a.box(x, -1600, 28, 1800, deep)
    a.box(x, -1600, 4, 1800, '#796153')
  }
  a.box(-1400, -225, 2800, 18, deep)
  a.box(-1400, 59, 2800, 19, '#142730')
  a.box(
    -1400,
    78,
    2800,
    880,
    a.gradient(78, 331, [
      [0, '#b66f4f'],
      [0.05, '#77503f'],
      [0.43, '#3c3531'],
      [1, '#101e27'],
    ]),
  )
  a.path('#dd945974', 0, -295, 79, 288, 79, -367, 630, -1200, 630)
  a.box(-1400, 198, 2800, 7, '#1a171e')
  a.letter(-189, 138, 0.44, -0.13, 'back')
  a.at(-241, -100, 1, 0, () => {
    a.path(ink, 19, -132, -235, -132, -57, -30, -124, 0, -69)
    a.circle(-30, -124, 15, '#90784b')
    a.circle(-30, -124, 9, ink)
    a.path('#ffbe5521', 0, -102, 7, 96, 7, 243, 288, -280, 288)
    a.path('#18404b', 0, -38, -63, 37, -63, 89, 4, -92, 4)
    a.box(-90, -3, 179, 11, '#ae8156')
    a.box(-81, 8, 161, 5, '#fff6bc')
    a.glow(0, 6, 144, '#ffba685d')
  })
  for (let i = 0; i < 4; i++) {
    const x = 286 + (i % 3) * 7
    a.box(x, 112 - 42 * i, 330, 41, '#132531')
    a.box(x + 1, 112 - 42 * i, 319, 35, i % 2 ? '#30505a' : '#804533')
    a.box(x + 38, 119 - 42 * i, 61, 19, '#dbbc8d')
    a.box(x + 43, 126 - 42 * i, 42, 3, ink)
  }
  clock(a, vacant ? 177 : 29, -3, vacant ? 0.72 : 1, tick)
  if (vacant) {
    a.glow(-98, -22, 283, '#ffe7a866')
    a.star(-185, 126, 28, '#ffecab')
  }
  a.motes()
}

function rail(a: Art, y: number, end: number) {
  a.box(-1400, y, end + 1400, 32, deep)
  a.box(-1400, y + 2, end + 1400, 4, '#ab875e')
  for (let x = end - 12; x > -1400; x -= 104) {
    a.box(x, y - 66, 7, 68, ink)
    a.path(ink, 6, x, y + 31, x - 100, y + 114)
    a.path('#243d48', 6, x - 100, y + 31, x, y + 114)
  }
  a.box(-1400, y - 68, end + 1400, 5, ink)
  a.box(-1400, y + 113, end + 1400, 8, deep)
}

// Open pneumatic tube. The travelling envelope is drawn beneath its glass.
function pipe(a: Art, y: number, end: number, x: number, flip?: number) {
  a.box(
    -1280,
    y - 60,
    end + 1280,
    120,
    a.gradient(y - 60, y + 60, [
      [0, '#0e293bcd'],
      [0.4, '#84c6d852'],
      [1, '#112739de'],
    ]),
  )
  a.box(-1280, y - 64, end + 1280, 6, '#233845')
  a.box(-1280, y + 58, end + 1280, 7, '#102533')
  for (let x0 = end; x0 > -1280; x0 -= 210) {
    a.box(x0 - 16, y - 74, 24, 148, '#162f3e', 5)
    a.box(
      x0 - 11,
      y - 67,
      8,
      132,
      a.gradient(y - 67, y + 65, [
        [0, '#7b5539'],
        [0.3, '#ffce93'],
        [1, '#3a4d50'],
      ]),
    )
  }
  a.at(x, y, 1, 0, () => {
    const xScale = flip === undefined ? 1 : Math.cos(flip * Math.PI)
    a.c.scale(1, Math.max(0.02, Math.abs(xScale)))
    a.letter(0, 0, 0.24, Math.sin(a.drift * 2.3) * 0.035, xScale > 0 ? 'back' : 'whale')
  })
  a.box(-1280, y - 51, end + 1280, 7, '#ffffff52')
  a.box(-1280, y + 31, end + 1280, 18, '#ffffff1a')
}

function annex(a: Art, x: number, y: number) {
  a.at(x, y, 1, -Math.PI * 0.5, () => {
    a.box(-192, -104, 393, 890, ink)
    a.box(-171, -95, 349, 856, '#56656b')
    for (let i = 0; i < 8; i++) {
      a.box(-161, -80 + i * 109, 328, 96, deep)
      for (let j = 0; j < 6; j++) {
        a.box(-155 + j * 54, -74 + i * 109, 48, 81, (i * 3 + j) % 7 === 2 ? '#f8b063' : '#304959')
      }
    }
    a.box(-188, -100, 378, 29, '#31767b')
    a.text(a.l('수 평 동     ─     별 관', 'S U P Y E O N G    /    A N N E X'), 0, -86, 16, paper, 284)
    a.box(-92, -35, 184, 236, '#b79567')
    a.box(-84, -26, 168, 227, '#173844')
    a.box(-75, -17, 150, 213, '#081b27')
    a.text(a.l('별관', 'POST'), 0, 64, 37, '#fdd391', 113, 'serif')
  })
}

function returnChute(a: Art, p: number) {
  a.at(98 - p * 162, 0, 1, 0, () => {
    const wall = a.gradient(-241, 318, [
      [0, '#244858'],
      [0.48, '#507581'],
      [1, '#193240'],
    ])
    a.box(-1300, -1300, 2600, 2600, wall)
    for (let i = -9; i <= 9; i++) {
      a.box(-1300, i * 52, 2600, 2, '#132c3d59')
      for (let j = -7; j <= 7; j++) a.box(j * 109 + (i % 2) * 54, i * 52, 2, 52, '#132c3d59')
    }
    a.box(-1350, -223, 2700, 15, ink)
    a.box(-1350, 140, 2700, 8, ink)
    a.box(-1350, 153, 2700, 6, '#b0794770')
    a.box(-1350, 177, 2700, 714, '#203747')
    a.path('#fbb96526', 0, -160, -209, 14, -209, 91, 241, -367, 241)
    a.box(-169, -208, 191, 11, '#e9c187')
    a.glow(-70, -202, 182, '#ffbb625e')
    pipe(a, 0, 110, -450 + 671 * p)
    a.at(234, 0, 1, -Math.PI / 2, () => {
      a.box(-148, -194, 296, 388, '#20323b')
      a.box(-142, -188, 284, 376, '#e5ad67')
      a.box(-135, -181, 270, 362, '#296465')
      a.box(-112, -150, 224, 142, ink)
      a.box(
        -105,
        -144,
        210,
        128,
        a.gradient(-144, -16, [
          [0, '#fcba69'],
          [1, '#874c44'],
        ]),
      )
      a.box(-135, -81, 270, 6, ink)
      a.box(-4, -150, 8, 144, ink)
      a.box(-135, -158, 22, 189, '#295f5a')
      a.box(86, 17, 27, 53, ink)
      a.circle(100, 45, 10, amber)
      a.text(a.l('반 송', 'RETURNS'), 0, 50, 21, paper, 128)
      for (let j = 0; j < 6; j++) a.box(-93, 94 + j * 9, 186, 5, ink)
      a.glow(-17, -128, 113, '#ffdda363')
    })
  })
  a.motes()
}

function bridge(a: Art, p: number, connected: boolean) {
  const end = connected ? 1400 : -45
  a.city(67 - 29 * p, 1)
  rail(a, 61, end)
  if (!connected)
    a.at(0, -3, 1, 0, () => {
      a.c.scale(-1, 1)
      rail(a, 20, -184)
      pipe(a, -54, -184, -2100)
    })
  pipe(a, -28, end, connected ? -246 + 374 * p : -372 + 229 * ease(p, 0, 0.54))
  for (let i = -12; i < 12; i++) {
    const x = 71 * i
    if (x < end) a.box(x, 78, 19, 3, connected && p * 16 > i + 4 ? '#ffae48' : '#4f5e65')
  }
  if (connected) {
    a.box(100, -220, 288, 173, deep)
    a.box(109, -213, 269, 153, '#a45f42')
    a.box(112, -210, 263, 147, '#e5bc87')
    a.text(a.l('수 평 동', 'SUPYEONG'), 245, -157, 32, ink, 225, serif)
    a.text('1   9   9   7', 245, -110, 19, ink)
    a.box(128, -47, 14, 106, deep)
    a.box(352, -47, 14, 106, deep)
    a.at(-100, 46, 0.29, -0.14, () => postcard(a))
  }
}

function postcard(a: Art, gold = 0) {
  a.box(-318, -178, 653, 386, '#10243366', 5)
  a.box(-325, -190, 650, 380, paper, 5)
  a.c.save()
  a.c.beginPath()
  a.c.rect(-304, -173, 608, 298)
  a.c.clip()
  a.at(-34, 10, 0.66, 0, () => {
    a.city(-48, 0.7)
    rail(a, 101, 780)
    a.box(-84, -89, 157, 186, '#346878')
    for (let i = 0; i < 6; i++) a.box(-82, -81 + 31 * i, 150, 3, ink)
    a.path(ink, 8, -84, -89, 73, 101)
  })
  a.c.restore()
  a.text(a.l('수평동에서  •  17번지', 'Greetings from No. 17'), -108, 155, 23, ink, 294, serif)
  for (let i = 0; i < 3; i++) a.box(103, 142 + 10 * i, 177, 1, '#849a85')
  a.at(232, -106, 1, 0.085, () => {
    a.box(-55, -61, 110, 122, paper)
    for (let s = -50; s < 55; s += 10) {
      for (const side of [-1, 1]) {
        a.circle(s, side * 61, 3, ink)
        a.circle(side * 55, s, 3, ink)
      }
    }
    a.box(-47, -52, 94, 104, '#396e79')
    a.circle(0, -14, 29, '#ffcb7d')
    a.path(ink, 0, -47, -14, -15, 6, 16, -4, 47, -33, 47, 52, -47, 52)
    a.text('17', 22, 28, 23, paper, 29, 'serif')
    if (gold) a.seal(-28, 9, gold * 1.6, amber)
  })
}

function sorting(a: Art, p: number, tag: boolean) {
  a.box(-1500, -1400, 3000, 2800, deep)
  for (let i = -6; i < 6; i++)
    for (let j = -5; j < 6; j++) {
      const x = i * 172,
        y = j * 115
      a.box(x + 2, y + 3, 166, 108, (i + j) % 2 ? '#254653' : '#31525e', 4)
      a.box(x + 12, y + 18, 147, 25, ink, 3)
      a.box(x + 47, y + 62, 75, 25, '#a9754b')
      a.box(x + 50, y + 65, 69, 19, '#e8c898')
      if (Math.abs(y) < 268 && Math.abs(x) < 620)
        a.text(String(173 + j * 12 + i), x + 84, y + 74, 13, ink, 52, 'monospace')
    }
  a.glow(-249, -202, 484, '#ffb6745c')
  if (tag) {
    pipe(a, -60, 1400, -388 + ease(p, 0.03, 0.48) * 297)
    a.at(16, -312 + 246 * ease(p, 0.1, 0.38), 1, 0, () => {
      a.box(-6, -757, 12, 674, ink)
      a.path('#c2915c', 0, -70, -60, -24, -103, 24, -103, 70, -60, 70, 99, -70, 99)
      a.box(-65, -58, 130, 150, ink)
      a.circle(0, -76, 9, deep)
      a.seal(0, 0, 1.68, amber)
    })
    a.at(169, 120, 0.56, 0.067, () => postcard(a, ease(p, 0.47, 0.71)))
  } else {
    a.box(-283, -145, 570, 270, '#c5844d', 12)
    a.box(-275, -135, 554, 251, '#0e2330', 8)
    a.text(a.l('반  송  함', 'R E T U R N S'), 0, -93, 29, '#cc855b', 299)
    a.box(-253, -59, 508, 77, '#020e17', 5)
    const q = ease(p, 0.26, 0.65)
    a.letter(-46, -78 + 135 * q - Math.sin(ease(p, 0.65, 0.84) * Math.PI) * 22, 0.41, -0.17 + q * 0.26)
    if (q < 1) a.box(-267, -146, 535, 86 - 85 * q, '#193442')
    a.box(-277, 98, 556, 17, '#ab6f47')
    a.glow(-19, 35, 211, '#ffbf6b33')
  }
}

function shutter(a: Art, opened: number) {
  const y = 351 - 812 * opened
  a.box(-1400, y - 1350, 2800, 1350, '#254255')
  for (let i = 0; i < 35; i++) {
    const line = y - 32 * i
    a.box(-1400, line - 32, 2800, 8, '#112b38')
    a.box(-1400, line - 28, 2800, 2, '#48616b')
  }
  a.box(-1400, y, 2800, 17, deep)
  a.text('17', 0, y - 452, 187, '#d9986488', 400, 'serif')
  for (const edge of [-1, 1]) a.box(edge * 350 - 12, -1400, 24, 2800, deep)
}

function rooftop(a: Art, p: number) {
  a.city(33 + p * 25)
  rail(a, 161, 1300)
  a.box(-108, -1500, 213, 2900, ink)
  a.box(
    -100,
    -1500,
    196,
    2900,
    a.gradient(
      -100,
      96,
      [
        [0, '#916646'],
        [0.13, '#caa270'],
        [0.79, '#f6ce8b'],
        [1, '#b67948'],
      ],
      true,
    ),
  )
  a.box(-126, -1500, 25, 2900, '#376069')
  a.box(100, -1500, 18, 2900, '#122032')
  for (let i = -30; i < 30; i++) {
    const y = i * 27 + 37
    a.box(-94, y, i % 5 ? 12 : 43, 2, '#714b39')
    if (!(i % 5)) a.text(String(130 - i), -72, y - 12, 12, '#634837', 34, 'monospace')
  }
  a.path('#446077', 3, -96, 70, 32, 66)
  a.path('#8b3f35', 3, -96, -19, 78, -21)
  a.text(a.l('여덟 살', '8'), 38, 86, 22, ink, 83, serif)
  a.text(a.l('아홉 살!', '9!'), 37, 2, 24, '#8b3f35', 95, serif)
  a.whale(3, -94, 1.23)
  a.glow(-112, -24 - 89 * p, 160, '#ffde8d7a')
  a.box(-362, -1200, 43, 2510, ink)
  a.box(346, -1200, 43, 2510, ink)
  a.box(-371, -1200, 7, 2510, '#997855')
  a.rain(90)
}

function room(a: Art, p: number) {
  // View back from the star window. Warm paper and a worn desk replace
  // the public sorting machine in the earlier shots.
  a.city(74 - 27 * p)
  a.box(-1100, -1150, 2200, 1450, '#fdddac35')
  for (const side of [-1, 1]) {
    const edge = side * 278
    a.box(edge, -1400, side * 1400, 1660, '#996f57')
    for (let i = 0; i < 6; i++) {
      const x = edge + side * (i * 35 + Math.sin(i + a.drift) * 3)
      a.box(
        x,
        -1100,
        side * 43,
        1270,
        a.gradient(
          x,
          x + side * 36,
          [
            [0, '#a64e399d'],
            [1, '#d78f60'],
          ],
          true,
        ),
      )
    }
  }
  a.box(-300, 11, 604, 25, '#624538')
  a.box(-299, -249, 599, 17, '#624538')
  a.box(38, -254, 12, 287, '#624538')
  a.star(-99, -109, 75, '#fff3be')
  a.glow(-106, -111, 154, '#ffffc258')
  a.path('#453127', 2, 146, -1020, 146, -122)
  a.whale(146, -99, 1.83, true)
  a.box(
    -1150,
    32,
    2300,
    1350,
    a.gradient(32, 256, [
      [0, '#e49d5b'],
      [1, '#482e34'],
    ]),
  )
  a.box(-1150, 178, 2300, 14, '#3e2a30')
  for (let k = 0; k < 3; k++) {
    a.box(148 + k * 5, 99 - 32 * k, 207, 30, k % 2 ? '#684144' : '#194049', 5)
    a.box(151 + k * 5, 103 - 32 * k, 188, 19, '#eac186')
  }
  a.box(-284, 8, 66, 109, '#103340', 5)
  for (let i = 0; i < 5; i++) {
    a.at(-253, 35, 1, (i - 2) * 0.198, () => {
      a.box(-8, -119 + (i % 3) * 12, 14, 119 - (i % 3) * 12, ['#925038', '#345d6b', '#fac66f'][i % 3])
    })
  }
  a.box(-284, 8, 66, 109, '#2a5463', 5)
  a.star(-252, 63, 16, amber)
  a.letter(-45, 90, 0.55, -0.093, 'whale')
  a.glow(-162, -177, 220, '#ffd79538')
  a.motes()
}

function note(a: Art, t: number) {
  a.table()
  a.letter(-114, 108, 0.85, -0.2, 'whale')
  const p = ease(t, 4, 5.6)
  a.at(14, 158 - p * 178, 0.85 + 0.15 * p, 0.12 - 0.16 * p, () => {
    a.box(-276, -163, 612, 390, '#0519286b', 3)
    a.box(
      -295,
      -182,
      604,
      376,
      a.gradient(-182, 194, [
        [0, '#fbe5b9'],
        [0.48, paper],
        [0.55, '#e7c89d'],
        [1, '#fff0d4'],
      ]),
    )
    for (let i = 0; i < 7; i++) a.box(-294, -125 + i * 45, 602, 1, '#46627337')
    a.box(-251, -174, 1, 359, '#c3735760')
    a.star(-219, -128, 18, '#d78338')
    a.whale(215, 108, 0.83)
    a.text(a.l('어른이 되면', 'When you grow up,'), 0, -80, 36, ink, 467, serif)
    a.text(a.l('우리 집이 어디였는지', 'come find our house.'), 4, -26, 36, ink, 473, serif)
    a.text(a.l('한 번만 찾아와 줘.', 'Just once.'), 0, 26, 36, ink, 458, serif)
    a.text(a.l('아홉 살의 내가', 'Me, age nine'), 47, 115, 22, '#754a38', 168, serif)
  })
  if (t > 11) {
    const p = ease(t, 11, 12.4)
    a.at(356 - 119 * p, 468 - 360 * p, 1, -0.61, () => {
      // The star is embossed on a blue wool cuff, next to the old drawing.
      a.box(-101, -88, 196, 680, '#102739', 16)
      a.box(-105, -90, 204, 151, '#1e4458', 10)
      for (let i = -98; i <= 95; i += 6) a.box(i, -89, 1, 149, '#153247')
      a.box(-103, -74, 199, 6, '#bf8e50')
      a.box(-103, 41, 199, 3, '#d7be86')
      a.seal(0, -12, 1.5, amber)
      a.glow(0, -12, 119, '#ffa34578')
    })
  }
}

function ascension(a: Art, p: number) {
  a.city(-101 * p)
  a.box(
    -1400,
    -1200,
    2800,
    2400,
    a.gradient(-180, 155, [
      [0, '#fff1b4b0'],
      [1, '#082638df'],
    ]),
  )
  a.glow(0, -197, 390, '#ffebac')
  a.star(0, -181, 52, '#fff8df')
  a.at(0, 66 - p * 260, 1.1 - 0.84 * p, 0, () => {
    // A small paper cut-out of the courier with a shoulder satchel.
    a.circle(0, -64, 16, ink)
    a.box(-16, -73, 41, 7, ink, 4)
    a.path(ink, 0, -17, -46, 13, -46, 21, -34, 33, 39, -32, 39)
    a.path(ink, 10, -15, -36, -36, -10, -42, 21)
    a.path(ink, 10, 16, -36, 29, -2, 39, 7)
    a.path(ink, 12, -12, 38, -19, 76, -11, 80)
    a.path(ink, 12, 10, 38, 11, 57, 22, 83, 28, 83)
    a.path(bronze, 4, -11, -44, 14, 4)
    a.box(-4, 4, 38, 27, bronze, 2)
    a.star(13, 17, 10, paper)
  })
  a.rain()
}

function scene(a: Art, index: number, t: number) {
  const progress = (lo: number, hi: number) => (a.reduced ? Number(t >= (lo + hi) * 0.5) : ease(t, lo, hi))
  const pan = (lo: number, hi: number) => (a.reduced ? 0.5 : ease(t, lo, hi))
  const p = progress(0, durations[index])
  switch (index) {
    case 0:
      if (t < 3.65) {
        a.at(-12, -12, 1.02 + 0.25 * pan(0, 3.65), 0, () => desk(a, false))
      } else if (t < 8.15) {
        a.table()
        const arrival = progress(3.65, 4.32)
        a.at((1 - arrival) * -690, -17, 1.03 + 0.08 * pan(4, 8), -0.053, () => {
          a.letter(0, 0, 1, 0, 'front')
          a.imprint(126, 76, t - 4.8, false)
        })
      } else if (t < 13.82) {
        const z = 1 + pan(8, 13.8) * 0.34
        a.at(0, 0, z, 0, () => a.city(-54 + 62 * pan(8, 13.9), ease(t, 8.8, 9.65)))
        a.box(-1700, -310, 3400, 51, deep)
        for (const x of [-315, 300]) a.box(x, -1250, 23, 2430, ink)
        a.box(-1650, 198, 3300, 44, ink)
        a.rain(309)
      } else {
        const q = progress(13.8, 17.5)
        returnChute(a, q)
      }
      break
    case 1:
      a.city(-28 + 103 * p)
      rail(a, 135, 1400)
      pipe(a, 43, 800, -301 + 414 * p)
      annex(a, 284 - 105 * p, 0)
      a.rain()
      break
    case 2:
      bridge(a, p, false)
      break
    case 3:
      if (t < 5.4) bridge(a, progress(0, 4.86), true)
      else {
        a.city(127 - 113 * pan(5, 13))
        rail(a, 198, 1500)
        const q = pan(5.4, 13)
        a.at(0, 19 - 52 * q, 0.7 + 0.29 * q, -0.093 + q * 0.06, () => postcard(a))
        a.rain(55)
      }
      break
    case 4:
      sorting(a, p, true)
      break
    case 5:
      sorting(a, p, false)
      break
    case 6:
      if (t < 5.1) {
        const q = pan(0, 5)
        a.at(0, q * 31, 1 + q * 2.6, 0, () => {
          a.city(-52 + q * 84)
          pipe(a, -13, 823, -310 + progress(0.05, 1.5) * 310, progress(1.18, 2.08))
        })
      } else rooftop(a, pan(5, 11))
      break
    case 7: {
      a.city(-28)
      shutter(a, 0)
      const q = pan(0.35, 6)
      a.at(-210 * q, 114 + q * 6, 0.63 + 0.54 * q, -0.14 + 0.18 * q, () => postcard(a))
      break
    }
    case 8:
      if (t < 5.53) {
        bridge(a, 1, false)
        shutter(a, progress(0.23, 2.92))
      } else {
        const z = 3.5 + 1.6 * pan(5.53, 12.93)
        a.at(-112 * z, 24 * z, z, 0, () => a.city(0))
        a.rain(128)
      }
      break
    case 9:
      if (t < 4) {
        const q = pan(0, 4)
        a.at(0, 4 - 14 * q, 1 + 0.16 * q, 0, () => room(a, q))
      } else if (t < 15.45) note(a, a.reduced ? (t > 11 ? 14 : 10) : t)
      else {
        a.table()
        const z = 1.16 - pan(15.45, 20) * 0.28
        a.at(0, -22, z, 0, () => {
          a.box(-340, -190, 680, 380, paper, 8)
          a.c.save()
          a.c.beginPath()
          a.c.rect(-318, -168, 636, 336)
          a.c.clip()
          a.at(0, 0, 0.72, 0, () => desk(a, false))
          a.c.restore()
          for (let x = -315; x <= 315; x += 24) for (const sign of [-1, 1]) a.circle(x, 190 * sign, 7, ink)
          for (let y = -168; y <= 168; y += 24) for (const sign of [-1, 1]) a.circle(340 * sign, y, 7, ink)
          a.seal(-186, 68, 1.83, amber)
        })
      }
      break
    case 10:
      if (t < 3.15) ascension(a, progress(0.24, 3.03))
      else if (t < 6.95) {
        a.at(0, 0, 1.16 - 0.13 * pan(3.15, 7), 0, () => desk(a, true))
      } else if (t < 12.08) {
        a.table()
        a.at(0, -24, 1.06, -0.031, () => {
          a.letter(0, 0, 1, 0, 'reply')
          a.imprint(36, 49, t - 9.35, true)
          if (t < 9.01) {
            a.c.strokeStyle = '#ab693ba8'
            a.c.setLineDash([6, 6])
            a.c.lineWidth = 2
            a.c.strokeRect(-72, 8, 216, 82)
          }
        })
      } else if (t < 15.58) {
        desk(a, true, progress(12.25, 12.63))
        a.glow(-103, -20, 80 + pan(12, 15.58) * 1114, '#ffefbdee')
        a.star(-176, 114, 35 + pan(12, 15.58) * 55, '#fffada')
      } else {
        a.city(0, 0, true)
        a.box(-1500, -1500, 3000, 3000, '#0f2d3cdc')
        a.whale(0, -139 + Math.sin(a.drift * 1.7) * 4, 1.12, true)
        a.star(10, -204, 8, amber)
        a.text('D R E A M F A L L', 0, -38, 51, paper, 569, serif, 500)
        a.text(a.l('수평동 17번지', '17, Supyeong-dong'), 0, 16, 24, amber, 495, serif)
        a.text(a.l('기획과 제작  ·  Jae Won Choi', 'Created by Jae Won Choi'), 0, 103, 20, paper, 495)
        a.text(
          a.l('함께 배달해 주셔서 고맙습니다.', 'Thank you for taking the letter home.'),
          0,
          150,
          23,
          paper,
          600,
          serif,
        )
      }
      break
  }
}

const cuts: number[][] = [
  [3.65, 8.15, 13.82],
  [],
  [],
  [5.4],
  [],
  [],
  [5.1],
  [],
  [5.53],
  [4, 15.45],
  [3.15, 6.95, 12.08, 15.58],
]

export function drawScene(
  ctx: CanvasRenderingContext2D,
  index: number,
  time: number,
  ko: boolean,
  reduced: boolean,
) {
  const w = ctx.canvas.width,
    h = ctx.canvas.height
  if (!w || !h || !durations[index]) return
  const t = Math.max(0, Math.min(durations[index], time))
  const a = new Art(ctx, ko, t, reduced)
  const unit = Math.min(w / 760, h / 600)
  ctx.save()
  ctx.resetTransform()
  ctx.globalAlpha = 1
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  a.box(0, 0, w, h, deep)
  a.at(w / 2, h / 2, unit, 0, () => scene(a, index, t))
  const vignette = ctx.createRadialGradient(w / 2, h * 0.41, unit * 160, w / 2, h * 0.45, Math.max(w, h) * 0.65)
  vignette.addColorStop(0, '#06172900')
  vignette.addColorStop(0.65, '#06172938')
  vignette.addColorStop(1, '#030f1cdd')
  a.box(0, 0, w, h, vignette)
  const bar = Math.min(0.054 * h, 0.065 * w)
  a.box(0, 0, w, bar, '#050e17')
  a.box(0, h - bar, w, bar, '#050e17')

  const line = dialogue[index].find(([start, end]) => t >= start && t <= end)
  if (line) {
    const [start, end, korean, english] = line
    ctx.globalAlpha = Math.min(ease(t, start, start + 0.15), 1 - ease(t, end - 0.13, end))
    const y = Math.min(h * 0.86, h / 2 + unit * 268)
    const textSize = Math.min(h * 0.047, w * 0.046)
    const max = w * 0.86
    const memory = isMemory(index, dialogue[index].indexOf(line))
    const spoken = ko ? korean : english
    const words = (memory ? '“' + spoken + '”' : spoken).split(' ')
    const lines: string[] = ['']
    ctx.font = '500 ' + textSize + 'px sans-serif'
    for (const word of words) {
      const last = lines.length - 1
      const next = (lines[last] + ' ' + word).trim()
      if (ctx.measureText(next).width > max && lines[last]) lines.push(word)
      else lines[last] = next
    }
    const top = y - (lines.length - 1) * textSize * 1.28
    a.box(
      0,
      top - textSize * 3,
      w,
      h - top + textSize * 3,
      a.gradient(top - textSize * 3, h, [
        [0, '#06152100'],
        [0.52, '#051621d1'],
        [1, '#051521ed'],
      ]),
    )
    ctx.shadowColor = '#020d14'
    ctx.shadowBlur = 3
    lines.forEach((text, i) =>
      a.text(
        text,
        w / 2,
        top + i * textSize * 1.28,
        textSize,
        memory ? '#ffda94' : '#fff6dc',
        max,
        memory ? serif : 'sans-serif',
        500,
      ),
    )
    ctx.shadowBlur = 0
    ctx.globalAlpha = 1
  }

  const iris = Math.min(t, durations[index] - t)
  const inCut = cuts[index].find((cut) => Math.abs(cut - t) < 0.21)
  if (inCut) {
    ctx.globalAlpha = 1 - ease(Math.abs(t - inCut), 0, 0.21)
    a.box(0, 0, w, h, index === 10 && inCut === 15.58 ? '#fff4cc' : deep)
  } else if (iris < 0.37) {
    ctx.globalAlpha = 1 - ease(iris, 0, 0.37)
    a.box(0, 0, w, h, deep)
  }
  ctx.restore()
}
