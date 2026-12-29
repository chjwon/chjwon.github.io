import * as T from 'three'
import { model, stationFinish } from './asset'
import type { mallMaterials } from './mall-scene'
import { mallWindows, type Mission } from './mission'

// Same child, felt-tip and torn notebook at the two ends of the arcade.
// Artwork lives on physical paper in arcade.glb. Layout is in atlas pixels.
function printRun() {
  const sheet = document.createElement('canvas')
  sheet.width = 1024
  sheet.height = 2048
  const c = sheet.getContext('2d')!
  const bone = '#f1e4bc',
    blue = '#192c50',
    wine = '#aa3734',
    pine = '#103d36',
    gold = '#deb072'
  function block(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function type(str: string, x: number, y: number, size: number, width: number, color = bone, serif = false) {
    c.fillStyle = color
    c.font = serif
      ? `bold ${size}px "AppleMyungjo", Batang, serif`
      : `bold ${size}px "Apple SD Gothic Neo", Arial, sans-serif`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, x, y, width)
  }
  function line(ink: string, w: number, ...coords: number[]) {
    c.beginPath()
    c.strokeStyle = ink
    c.lineWidth = w
    c.moveTo(coords[0], coords[1])
    for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1])
    c.stroke()
  }
  function disk(x: number, y: number, r: number, ink: string) {
    c.fillStyle = ink
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }
  block(0, 0, sheet.width, sheet.height, pine)
  for (const y of [17, 154]) block(19, y, 986, 2, gold)
  for (const x of [19, 1003]) block(x, 17, 2, 137, gold)
  type('한 결 문 고', 498, 95, 99, 522, bone, true)
  type('도서  ·  문구', 875, 66, 31, 194)
  type('아침 첫차부터 막차까지', 875, 110, 20, 190, gold)
  // Open book and a small sunrise cast into the enamel.
  disk(130, 73, 34, '#d86843')
  for (const side of [-1, 1]) {
    for (const y of [71, 83, 95]) {
      line(pine, 11, 130, y + 17, 130 + side * 25, y + 5, 130 + side * 64, y)
      line(bone, 6, 130, y + 17, 130 + side * 25, y + 5, 130 + side * 64, y)
    }
  }
  type('SINCE  1988', 130, 131, 15, 144, gold)
  c.lineJoin = c.lineCap = 'round'
  function scribble(text: string, x: number, y: number, size: number, ink: string) {
    let advance = x
    for (let i = 0; i < text.length; i++) {
      c.save()
      c.translate(advance, y + size * 0.063 * Math.sin(i * 2.8 + x))
      c.rotate(0.12 * Math.cos(i * 2.29 + y))
      type(text[i], 0, 0, size, size * 1.07, ink)
      c.restore()
      advance += size * (text[i] === ' ' ? 0.47 : 0.99)
    }
  }
  for (let k = 0; k < 2; k++) {
    c.save()
    c.translate(k * 512, 180)
    block(0, 0, 512, 296, '#f0dbad')
    for (let j = 0; j < 6; j++) block(0, 43 + j * 46, 512, 2, '#70929061')
    for (let j = 0; j < 21; j++) disk(17 + j * 24, 8, 4, '#7e6547')
    block(28, 0, 2, 296, '#cc745561')
    c.rotate(-0.032)
    if (!k) {
      scribble('엄마!', 76, 68, 57, wine)
      scribble('책방 아저씨랑', 67, 145, 43, blue)
      scribble('4번 출구로 갈게', 65, 216, 45, blue)
      line(wine, 4, 43, 248, 126, 243, 146, 249, 113, 251)
      scribble('지우', 399, 261, 36, blue)
    } else {
      scribble('엄마 찾았다!', 71, 91, 52, wine)
      scribble('같이 갈게요', 64, 172, 44, blue)
      scribble('지우', 207, 248, 42, blue)
      line(wine, 5, 184, 199, 147, 206, 300, 198)
    }
    c.translate(k ? 406 : 414, k ? 177 : 110)
    c.rotate(k ? 0.14 : -0.18)
    for (let i = 0; i < 2; i++) {
      line('#233857c0', 3, -56, 4, -45, -61, -16, -35, 22, -39, 49, -68, 57, -3, 42, 29, 2, 42, -43, 32, -56, 4)
      line(blue, 3, -12, 15, -4, 21, 2, 8, 9, 21, 18, 13)
      for (const s of [-1, 1]) {
        if (k) line(blue, 4, s * 14, -8, s * 25, -18, s * 31, -7)
        else disk(s * 26, -14, 5, blue)
        for (const y of [8, 19]) line(blue, 3, s * 36, y, s * 73, y + (y - 14) * 1.2)
        line(wine, 4, s * 3, 4, s * 7, 4, s * 2, 8)
      }
      c.translate(1.2, 1)
    }
    c.restore()
  }
  const covers = [
    ['한강의 밤', blue, wine],
    ['우리 산책', '#5b6340', gold],
    ['서울 지하철', '#91392d', pine],
    ['나의 서재', '#574130', gold],
    ['철도 수첩', '#465664', '#f1bf4b'],
    ['남산의 새벽', '#613234', '#e8846b'],
    ['도시와 집', '#337177', blue],
    ['비와 우산', '#9a5334', '#2a5548'],
  ]
  covers.forEach(([title, bg, spot], i) => {
    c.save()
    c.translate(i * 128, 480)
    block(0, 0, 128, 204, bg)
    type('한결  /  동호선', 64, 22, 10, 104, gold)
    type(title, 64, 52, 24, 106, bone, !!(i % 2))
    if (i !== 7) disk(37 + 8 * i, 103, 25, spot)
    if (i === 7) {
      for (let j = 0; j < 19; j++) {
        const x = 16 + ((j * 47) % 94),
          y = 85 + ((j * 17) % 68)
        line(gold, 2, x, y, x - 3, y + 8)
      }
      c.fillStyle = bone
      c.beginPath()
      c.arc(63, 126, 42, Math.PI, 2 * Math.PI)
      c.fill()
      line(spot, 2, 62, 84, 50, 100, 49, 125)
      line(spot, 2, 62, 84, 75, 100, 76, 125)
      line(bone, 4, 63, 82, 63, 155, 68, 160, 76, 155)
    } else if (i === 4) {
      for (let j = 0; j < 3; j++) {
        block(19 + j * 32, 91, 28, 57, bone)
        block(22 + j * 32, 98, 21, 24, bg)
        disk(34 + j * 32, 151, 6, spot)
      }
      block(16, 160, 98, 4, bone)
    } else if (i === 5) {
      line(bone, 4, 14, 164, 59, 136, 111, 164)
      line(bone, 5, 60, 144, 60, 92)
      line(bone, 2, 60, 95, 60, 71)
      block(47, 95, 25, 9, bone)
    } else if (i === 2) {
      line(bone, 7, 22, 92, 46, 144, 108, 144)
      line(gold, 5, 16, 144, 33, 144, 68, 94, 105, 94)
      for (const [x, y] of [
        [21, 92],
        [40, 130],
        [73, 144],
        [106, 94],
      ]) {
        disk(x, y, 9, bone)
        disk(x, y, 6, bg)
      }
    } else if (i === 3) {
      for (let j = 0; j < 4; j++) {
        const x = 32 + j * 22
        block(x - 9, 106 + j * 6, 18, 54 - j * 6, bone)
        block(x - 6, 111 + j * 6, 12, 6, bg)
      }
    } else if (i % 2) {
      line(bone, 3, 10, 154, 54, 109, 73, 132, 89, 123, 119, 156)
      line(gold, 2, 10, 166, 54, 121, 73, 144, 89, 135, 119, 168)
    } else {
      for (let b = 0; b < 8; b++) {
        const height = 15 + 34 * Math.abs(Math.sin(1.4 * i + b * 3.73))
        block(13 + b * 13, 154 - height, 11, height, bone)
        for (let j = 0; j < height - 10; j += 9) block(16 + b * 13, 161 - height + j, 4, 4, bg)
      }
      block(12, 160, 104, 2, gold)
    }
    type('동호문학', 64, 183, 10, 79)
    c.restore()
  })
  for (let i = 0; i < 16; i++) {
    const [title, hue] = covers[i % 8]
    const x = i * 64 + 32,
      ink = i > 7 ? hue : bone
    block(x - 32, 688, 64, 241, i > 7 ? bone : hue)
    block(x - 23, 695, 46, 4, ink)
    block(x - 23, 902, 46, 4, ink)
    const text =
      i < 8
        ? title.replace(' ', '')
        : ['서울의숲', '동호야행', '그날의비', '오후세시', '헛걸음', '은하수', '바람의집', '겨울산길'][i - 8]
    for (let j = 0; j < text.length; j++) type(text[j], x, 731 + j * 31, 28, 35, ink, true)
    type(String(i + 1).padStart(2, '0'), x, 884, 16, 33, ink)
    block(x - 27, 691, 4, 235, '#2320174f')
  }
  block(0, 932, 512, 92, bone)
  type('헌책   2,000원', 128, 979, 52, 235, wine)
  type('이달의 신간', 384, 979, 51, 225, pine)
  block(512, 932, 256, 92, '#102220')
  type('₩     3  5  0  0', 635, 979, 56, 222, '#cde9aa')
  // The taped note at Exit 4 stays visible in the fallback scene too.
  c.save()
  c.translate(0, 1025)
  block(0, 0, 458, 260, '#edd9b0')
  for (let i = 0; i < 5; i++) block(0, 34 + i * 48, 458, 2, '#586a8c55')
  c.rotate(-0.023)
  scribble('지우야, 엄마는', 54, 59, 47, blue)
  scribble('4번 출구 앞에서', 46, 131, 46, blue)
  scribble('기다릴게!', 137, 212, 51, blue)
  line(wine, 5, 17, 168, 204, 161, 129, 169)
  block(0, 268, 453, 136, pine)
  type('동호 지하상가', 219, 296, 28, 386, gold)
  type('안 부 게 시 판', 219, 353, 59, 399, bone, true)
  c.restore()
  const letters = [
    ['다들 무사해요', '구호소에 있어요'],
    ['지하에서', '전화 안 돼'],
    ['소연아', '계단 쪽으로 와'],
    ['빛나안경', '전원 대피'],
    ['아빠, 괜찮아', '걱정 마요'],
    ['그 자리에서', '기다릴게'],
    ['준서야', '버스 타고 가'],
    ['약은 챙겼어', '곧 보자'],
    ['서쪽 대피소', '안에 있어!'],
    ['윤지야', '전화 줘'],
    ['막차에서', '내렸어요'],
    ['나는 무사해', '형도 왔어'],
    ['지현 씨', '먼저 가요'],
    ['수선집 아들', '다녀감'],
  ]
  letters.forEach(([a, b], i) => {
    c.save()
    c.translate(459 + 140 * (i % 4), 1024 + 103 * Math.floor(i / 4))
    c.scale(0.76, 0.746)
    block(0, 0, 184, 136, ['#e1d272', '#ddb591', '#96bfac', '#c6d8d4'][i % 4])
    const color = i % 3 === 1 ? wine : blue
    type(a, 92, 48, 26, 152, color)
    type(b, 92, 89, 22, 144, color)
    line(color, 3, 33, 112, 123, 108, 102, 115)
    c.restore()
  })
  // Lower strip of the same atlas as the books. The payphone lettering,
  // LED, keypad and the enamel menus each have a physical face in Blender.
  const vermilion = '#a8311c',
    ivory = '#f6e5bc',
    jade = '#04575a'
  block(0, 1440, 521, 100, vermilion)
  for (const y of [1450, 1526]) block(12, y, 495, 2, gold)
  type('동호손만두', 264, 1493, 66, 307, ivory, true)
  disk(62, 1488, 34, ivory)
  // Dumpling pleats and three rising wisps over a shallow dish.
  line(vermilion, 5, 37, 1499, 45, 1507, 77, 1507, 85, 1499)
  line(vermilion, 4, 40, 1493, 48, 1485, 62, 1480, 76, 1485, 83, 1493, 40, 1493)
  for (const x of [53, 62, 71]) {
    line(vermilion, 3, x, 1475, x + 2, 1470, x, 1465)
    line(vermilion, 3, x, 1484, x - 2, 1488)
  }
  type('매일 빚는', 464, 1480, 17, 65)
  type('옛날 맛', 463, 1504, 21, 65)
  block(0, 1547, 464, 498, ivory)
  for (let j = 0; j < 4; j++) {
    const y = 1694 + 66 * j
    block(31, y + 25, 406, 2, '#be995e')
    type(['고기만두', '김치만두', '왕만두', '찐빵'][j], 126, y, 39, 167, pine, true)
    type(j < 2 ? '6 개' : '3 개', 257, y, 21, 55, pine)
    type(['5,000', '5,000', '4,000', '3,000'][j], 367, y, 39, 117, vermilion)
  }
  block(27, 1574, 410, 77, vermilion)
  type('동호시장 명물', 231, 1617, 56, 370, ivory, true)
  type('포장해 드립니다', 229, 1992, 45, 352, pine)
  block(477, 1920, 547, 119, pine)
  type('마지막 한 판까지  직접 빚습니다', 750, 1985, 41, 508, ivory, true)
  // The booth's battery circuit is independent of the shop lights.
  block(521, 1440, 503, 96, jade)
  line('#e4fff0', 22, 550, 1477, 559, 1467)
  line('#e4fff0', 22, 584, 1510, 594, 1500)
  line('#e4fff0', 14, 552, 1479, 562, 1494, 580, 1508)
  type('공중전화', 733, 1492, 67, 244, '#ddfff7')
  type('Public', 936, 1477, 27, 113, '#ddfff7')
  type('Telephone', 936, 1506, 25, 135, '#ddfff7')
  block(521, 1538, 260, 78, '#102e21')
  type('통 화 중', 647, 1581, 46, 209, '#c2f5a2')
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i < 3; i++) {
      const x = 552 + 54 * i,
        y = 1646 + 50 * j
      block(x - 26, y - 24, 52, 48, '#bdc8c6')
      type('123456789*0#'[j * 3 + i], x, y + 4, 37, 40, '#101618')
    }
  }
  block(690, 1621, 139, 68, '#bc230a')
  type('긴급', 760, 1656, 47, 115, '#fffceb')
  block(834, 1539, 190, 342, '#dfefdf')
  block(841, 1546, 175, 62, jade)
  type('긴급 통화', 929, 1580, 36, 157, '#eefff8')
  type('범죄 신고', 928, 1634, 29, 145, blue)
  type('112', 929, 1681, 55, 136, blue)
  type('화재 · 구조', 928, 1738, 28, 145, vermilion)
  type('119', 930, 1787, 55, 143, vermilion)
  block(849, 1820, 157, 3, jade)
  type('동호역  B1', 929, 1851, 22, 132, jade)
  // Flecks follow the enamel, independent of the mission's random stream.
  for (let j = 1; j <= 995; j++) {
    const x = (j * 73.7) % 1024,
      y = 1440 + (j * 53.93) % 605
    block(x, y, j % 4 === 0 ? 6 : 1.2, 1.5, j % 3 ? '#3a230f26' : '#eacfb82b')
  }
  block(467, 1826, 361, 93, ivory)
  type('수선한 옷은', 643, 1854, 33, 291, wine)
  type('대피소에 맡겼어요', 645, 1895, 33, 319, blue)
  for (let j = 0; j < 3; j++) {
    block(689, 1690 + j * 43, 140, 43, '#39240d')
    type((3 - j) + '초 후', 758, 1714 + j * 43, 32, 122, '#ffd861')
  }
  block(469, 1551, 48, 270, '#073734')
  c.save()
  c.translate(492, 1619)
  c.rotate(Math.PI / 2)
  type('호출 중', 0, 1, 33, 114, '#ccfff5')
  type('종료', 133, 1, 31, 91, '#7eb5ae')
  c.restore()
  const atlas = new T.CanvasTexture(sheet)
  atlas.colorSpace = T.SRGBColorSpace
  atlas.flipY = false
  atlas.anisotropy = 4
  return atlas
}

export function bookstall(
  parent: T.Group,
  probe: T.Texture | null,
  backup: T.Mesh,
  cover: number[],
  mall: ReturnType<typeof mallMaterials>['uniforms'],
) {
  parent.add(backup)
  const [x, z, w, , depth] = cover
  const front = z + depth / 2
  const pane = mallWindows.findIndex((p) => p.z === front && p.x > x && p.x < x + w / 2)
  const paperWave = { value: 0 }
  let previous: Mission | undefined
  let phase = 0
  let struck = -10
  const ready = model(parent, 'arcade', (scene) => {
    const shop = scene.getObjectByName('Hangyeol')
    const reply = scene.getObjectByName('Reply')
    const payphone = scene.getObjectByName('Payphone')
    const kitchen = scene.getObjectByName('Mandu')
    const tailor = scene.getObjectByName('Needlework')
    if (!shop || !reply || !payphone || !kitchen || !tailor) throw Error('Incomplete arcade frontage')
    tailor.position.set(2, 0, 14)
    payphone.rotation.y = -Math.PI / 2
    payphone.position.set(2.98, 0, 26.35)
    kitchen.rotation.y = Math.PI / 2
    kitchen.position.set(-9.05, 0, 21)
    shop.position.set(x, 0, front)
    reply.position.set(4.13, 1.704, -42.975)
    stationFinish(scene, probe)
    let print: T.CanvasTexture | undefined
    scene.traverse((node) => {
      if (!(node instanceof T.Mesh)) return
      const material = node.material as T.MeshStandardMaterial
      const page = material.name === 'Newsprint'
      const lamp = material.name === 'Porcelain'
      if (page) {
        print ??= printRun()
        material.map = print
        material.metalness = 0
        material.roughness = 0.78
      }
      material.envMapIntensity = page ? 0.06 : 0.27
      material.customProgramCacheKey = () => 'hangyeol' + material.name
      material.onBeforeCompile = (shader) => {
        shader.uniforms.call = mall.call
        shader.uniforms.headlamp = mall.state
        shader.uniforms.bank = mall.bank
        shader.uniforms.paperWave = paperWave
        shader.uniforms.aim = mall.direction
        shader.uniforms.player = mall.eye
        shader.vertexShader =
          'varying vec3 pageAt;uniform vec4 headlamp;uniform float paperWave;uniform vec2 call;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
          #include <begin_vertex>
          pageAt=(modelMatrix*vec4(position,1.)).xyz;
          ${
            page
              ? `
            // Switch the LCD between its printed states with the same atlas.
            // Restrict the substitution to four corners on the front of the LCD.
            if(pageAt.x>3.05&&pageAt.x<3.08&&abs(pageAt.z-26.453)<.16&&abs(pageAt.y-1.74)<.054){
              vec2 lcd=(uv*vec2(1024.,2048.)-vec2(525.,1542.))/vec2(246.,70.);
              if(call.x>=0. && call.x<3.)vMapUv=(vec2(693.,1693.+43.*floor(call.x))+lcd*vec2(132.,37.))/vec2(1024.,2048.);
              if(call.x>=3.)vMapUv=(vec2(512.,1557.+step(5.,call.x)*133.)+vec2(-lcd.y*40.,lcd.x*124.))/vec2(1024.,2048.);
            }
            // Only curled sheets move. The line under the clips stays pinned.
            if(uv.y>.088&&uv.y<.233){
              float loose=smoothstep(.102,.224,uv.y);
              float airflow=sin(11.*pageAt.x+headlamp.z*2.1)*.005;
              float impulse=pageAt.z>0.?paperWave*(1.+.15*sin(19.*pageAt.x)):0.;
              transformed.z+=loose*(airflow+impulse);
            }
          `
              : ''
          }
        `,
          )
        shader.fragmentShader =
          'varying vec3 pageAt;uniform vec4 headlamp;uniform vec3 aim,player;uniform vec2 bank,call;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `
          #include <emissivemap_fragment>
          vec3 ray=pageAt-player;
          float d=length(ray);
          float beam=headlamp.x*smoothstep(.93,.996,dot(aim,ray/max(.01,d)))/(1.+.03*d*d);
          vec3 glow=vec3(1.,.61,.31);
          vec3 shop=pageAt-vec3(-2.5,0.,23.6);
          float warm=exp(-length((shop-vec3(1.60,1.33,-.28))*vec3(2.14,2.6,2.4)));
          float shelf=shop.x<0. ? fract((shop.y-.37)/.397):0.;
          shelf=max(shelf,step(.22,shop.y)*step(shop.y,.97)*step(0.,shop.x)*.86);
          float deck=smoothstep(.33,1.,max(0.,shop.x))*exp(-length((shop-vec3(1.6,1.17,-.28))*vec3(2.,6.,3.)));
          float shadow=smoothstep(1.43,1.91,shop.y)*smoothstep(.18,.59,-shop.z);
          float light=smoothstep(2.52,2.55,shop.y);
          vec3 spill=glow*(.08+.41*shelf+.19*warm+1.32*deck)+vec3(.78,.74,.60)*light;
          if(pageAt.z<0.) {
            vec3 board=pageAt-vec3(4.13,2.4,-42.89);
            spill=glow*exp(-abs(board.y)*1.9-max(0.,abs(board.x)-1.34)*3.)*.99+vec3(.095,.13,.15);
          }
          diffuseColor.rgb*=1.-.19*shadow;
          if(pageAt.x>2.&&pageAt.z>23.){
            // Cyan canopy and the little busy lamp on its own battery.
            vec3 phone=pageAt-vec3(2.98,2.11,26.35);
            float hood=exp(-max(0.,abs(phone.z)-.69)*5.-abs(phone.y)*1.6);
            spill=vec3(.058,.14,.14)+vec3(.26,.84,.74)*(hood+.47*step(2.19,pageAt.y));
            float phase=fract(headlamp.z);
            float pulse=call.x<0. ? smoothstep(0.,.015,phase)*(1.-smoothstep(.375,.44,phase)) : 0.;
            float lcd=step(length((phone-vec3(.087,-.37,.103))*vec3(3.,2.73,1.)),.165);
            spill+=vec3(.51,1.,.76)*lcd*(.84+.75*pulse);
            if(call.x>=0.){
              if(call.x<5.)spill+=vec3(1.,.97,.6)*lcd;
              else spill*=1.-lcd*.68;
              float keypad=1.-smoothstep(.17,.36,length(phone.yz-vec2(-.7,.09)));
              totalEmissiveRadiance+=vec3(.052,.219,.148)*call.y*(.16*hood+keypad);
            }
          }else if(pageAt.z>13.&&pageAt.z<14.1){
            vec3 windowPos=pageAt-vec3(2.,2.24,13.69);
            float casing=1.-smoothstep(.29,.85,abs(windowPos.z));
            float fabric=sin(1579.*pageAt.y)*cos(1597.*pageAt.x);
            float weave=1.-smoothstep(.5,1.5,d);
            diffuseColor.rgb*=.97+.065*fabric*weave;
            spill=vec3(.09,.17,.21)+mix(vec3(.38,.22,.09),vec3(.97,.85,.61),bank.x)
              *(.41+.71*casing)*exp(-.68*abs(windowPos.y));
          }else if(pageAt.x< -7.){
            vec3 counter=pageAt-vec3(-9.34,1.83,21.45);
            vec3 strip=mix(vec3(1.,.53,.19),vec3(.98,.89,.67),bank.x);
            float tungsten=exp(-abs(counter.y)*1.53-max(0.,abs(counter.z)-.86)*2.2);
            float lantern=exp(-length((counter-vec3(.12,-.22,-1.91))*vec3(1.9,1.83,.93)));
            spill=strip*(.19+.96*tungsten+step(2.6,pageAt.y)*.73)+vec3(1.,.26,.05)*lantern;
            // A narrow streak traces each rolled lip as the eye moves.
            vec3 viewNormal=inverseTransformDirection(normal,viewMatrix);
            vec3 delta=vec3(counter.xy,sign(counter.z)*max(0.,abs(counter.z)-.81));
            vec3 h=normalize(normalize(-ray)-delta/max(.001,length(delta)));
            totalEmissiveRadiance+=strip*pow(max(0.,dot(viewNormal,h)),37.)*.61*tungsten;
          }

          spill+=vec3(.31,.34,.37)*beam+headlamp.y*glow/(.9+.06*d*d);
          ${
            page
              ? `vec2 fiberUV=((pageAt.x>2.&&pageAt.z>20.)||pageAt.x< -7.) ? pageAt.zy : pageAt.xy;
                     float fiber=fract(sin(dot(floor(fiberUV*837.),vec2(.77,21.32)))*1581.64);
                     float blur=smoothstep(.001,.002,length(fwidth(fiberUV)));
                     diffuseColor.rgb*=.89+.11*mix(fiber,.5,blur);`
              : ''
          }
          totalEmissiveRadiance+=diffuseColor.rgb*${lamp ? 'vec3(1.54)' : 'spill'};
        `,
          )
      }
    })
    parent.add(scene)
    backup.visible = false
    mall.frontage.value = 1
  })
  return {
    ready,
    update(m: Mission) {
      // Debris displaces the sheet behind the right pane. Loading an
      // old checkpoint restores the broken window at rest.
      const hit = m.brokenWindows.has(pane) ? 2 : m.crackedWindows.has(pane) ? 1 : 0
      if (previous !== m) struck = -10
      else if (hit !== phase) struck = m.time
      previous = m
      phase = hit
      const t = m.time - struck
      paperWave.value = t < 1.4 ? -Math.sin(t * 26) * Math.exp(-t * 4) * (hit === 2 ? 0.039 : 0.016) : 0
    },
  }
}
