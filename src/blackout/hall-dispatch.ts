import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model, stationFinish } from './asset'
import { artwork, canvas, sequence } from './bridge-mesh'

// The city map, clipboard, illuminated header and call box share a single
// sheet. Pixels are inset at every edge so the mips do not bleed at spawn.
function lettering() {
  const c = canvas(2048, 1024)
  const random = sequence(7407)
  const pages: T.BufferGeometry[] = []
  const navy = '#143344',
    cream = '#f3edcf',
    pen = '#174174',
    stamp = '#ac281f'
  function rect(color: string, x: number, y: number, w: number, h: number) {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  function label(text: string, x: number, y: number, size: number, width: number, color = navy) {
    c.fillStyle = color
    c.font = 'bold ' + size + 'px Arial, "Apple SD Gothic Neo", sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, x, y, width)
  }
  function frame(
    x: number, y: number, w: number, h: number,
    px: number, py: number, pz: number, width: number, height: number,
  ) {
    const geo = new T.PlaneGeometry(width, height).translate(px, py, pz)
    const uv = geo.attributes.uv
    for (let i = 0; i < 4; i++) {
      uv.setXY(i, (x + 3 + uv.getX(i) * (w - 6)) / 2048, 1 - (y + 3 + (1 - uv.getY(i)) * (h - 6)) / 1024)
    }
    pages.push(geo)
    c.setTransform(1, 0, 0, 1, x, y)
  }
  function stroke(path: string, color: string, width: number) {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke(new Path2D(path))
  }
  function tack(x: number, y: number, color: string) {
    c.beginPath()
    c.arc(x, y, 14, 0, Math.PI * 2)
    c.fillStyle = color
    c.shadowColor = '#0008'
    c.shadowOffsetY = 6
    c.shadowBlur = 5
    c.fill()
    c.shadowBlur = c.shadowOffsetY = 0
    c.strokeStyle = '#17252f99'
    c.lineWidth = 2
    c.stroke()
    c.beginPath()
    c.ellipse(x - 4, y - 5, 5, 3, -0.45, 0, Math.PI * 2)
    c.fillStyle = '#fff9'
    c.fill()
  }
  function paper(w: number, h: number) {
    for (let i = 0; i < w * 3; i++) {
      rect(random() < 0.6 ? '#6d49222a' : '#ffffff54', w * random(), h * random(), 1 + random(), 1 + random())
    }
    const shade = c.createLinearGradient(0, 0, 0, h)
    shade.addColorStop(0, '#28160436')
    shade.addColorStop(0.09, '#ffdf9614')
    shade.addColorStop(0.7, '#70432318')
    shade.addColorStop(1, '#220d0064')
    c.fillStyle = shade
    c.fillRect(0, 0, w, h)
  }

  frame(0, 0, 1440, 148, -4.64, 2.28, 0.107, 2.88, 0.292)
  rect('#113337', 0, 0, 1440, 148)
  // Match the star on the rear doors of 07.
  c.save()
  c.translate(81, 73)
  c.beginPath()
  c.arc(0, 0, 65, 0, Math.PI * 2)
  c.fillStyle = cream
  c.fill()
  for (let j = 0; j < 3; j++) {
    rect('#214f84', -15, -53, 30, 106)
    c.rotate(Math.PI / 3)
  }
  rect(cream, -3, -39, 6, 78)
  c.restore()
  label('동호역   임시 이송소', 544, 79, 88, 703, cream)
  rect('#9fb0a4', 942, 26, 3, 96)
  label('DONGHO   /   EXIT 04', 1186, 55, 33, 388, '#cde9d5')
  label('PATIENT  TRANSFER', 1186, 100, 37, 408, '#ecbe5f')

  frame(0, 166, 1440, 850, -5.124, 1.56, 0.115, 1.86, 1.069)
  c.save()
  c.beginPath()
  c.rect(0, 0, 1440, 850)
  c.clip()
  rect('#e7dfc9', 0, 0, 1440, 850)
  c.save()
  c.translate(795, 274)
  c.rotate(-0.27)
  for (let i = -14; i <= 13; i++) {
    for (let k = -7; k <= 8; k++) {
      const color = ['#c7c5b1', '#d2c7b0', '#d8cbb2', '#b2c1a7'][Math.floor(random() * 4)]
      rect(color, i * 77, k * 98, 59 + random() * 11, 82 + random() * 10)
      rect('#ede4c8', i * 77, k * 98 + 42, 68, 3)
    }
  }
  c.restore()
  const river = 'M-70 342 C180 275 311 479 646 380 S1153 226 1511 290'
  stroke(river, '#f5f2d9', 206)
  stroke(river, '#86a886', 178)
  stroke(river, '#648d9a', 141)
  stroke(river, '#8eb4c2', 126)
  for (const road of [
    'M-23 612 L379 575 L704 471 L1058 384 L1470 395',
    'M208 28 L408 215 L552 659 L686 873',
    'M825 891 L692 592 L673 385 L577 -10',
    'M1186 -44 L1169 461 L1114 557 L1082 873',
    'M1448 581 L925 606 L622 672 L116 890',
    'M1147 736 L961 571 L985 148 L965 -57',
    'M624 712 L566 477 L499 300 L452 110',
  ]) {
    stroke(road, '#869388', 22)
    stroke(road, '#faf0cf', 14)
  }
  c.beginPath()
  c.ellipse(530, 398, 63, 24, -0.23, 0, 2 * Math.PI)
  c.fillStyle = '#97ac82'
  c.fill()
  label('한      강', 834, 319, 39, 173, '#385c69')
  rect(navy, 0, 0, 347, 112)
  label('이송 경로 약도', 174, 59, 43, 296, cream)
  c.lineCap = c.lineJoin = 'round'
  const route = 'M1193 492 L1165 594 L974 608 Q726 615 620 662 L558 477 L492 292 L441 129'
  stroke(route, '#fff9db', 32)
  stroke(route, '#c12419df', 21)
  stroke('M1199 482 L1171 601 L928 614 L622 667 L485 290 L435 133', '#a1171a84', 7)
  stroke('M864 586 l-39 38 40 21 M501 401 l9 -54 41 29', stamp, 12)
  for (const [x, y] of [[1170, 593], [436, 127]]) tack(x, y, stamp)
  rect(navy, 1087, 408, 249, 75)
  label('동호역', 1212, 451, 51, 204, cream)
  label('강남대로', 1194, 702, 48, 252)
  label('한강대교', 335, 392, 49, 224)
  rect('#b02d20', 470, 71, 448, 108)
  label('북단 야전병원', 701, 132, 61, 398, '#fff9ec')
  label('노들섬', 648, 415, 27, 115)
  // Ballpoint cancellation marks across the two closed crossings.
  stroke('M936 210 l95 126 M1036 213 l-97 120 M1133 228 l74 107 M1214 224 l-92 106', pen, 12)
  c.save()
  c.translate(187, 692)
  c.rotate(-0.102)
  c.shadowColor = '#4022075e'
  c.shadowBlur = 11
  c.shadowOffsetY = 10
  rect('#f8dd8c', -143, -85, 344, 174)
  c.shadowOffsetY = c.shadowBlur = 0
  label('한강대교만', 28, -26, 43, 283, pen)
  label('통행 가능', 28, 28, 47, 246, pen)
  stroke('M-80 60 Q40 54 148 61', stamp, 5)
  tack(21, -68, '#375576')
  c.restore()
  for (const x of [474, 947]) {
    const fold = c.createLinearGradient(x - 11, 0, x + 14, 0)
    fold.addColorStop(0, '#46250d00')
    fold.addColorStop(0.39, '#371d1043')
    fold.addColorStop(0.48, '#fff8da9e')
    fold.addColorStop(1, '#fff8da00')
    c.fillStyle = fold
    c.fillRect(x - 11, 0, 25, 850)
  }
  paper(1440, 850)
  for (const x of [34, 1406]) for (const y of [29, 817]) tack(x, y, '#9f7544')
  c.restore()

  frame(1460, 268, 580, 750, -3.667, 1.553, 0.13, 0.765, 1.019)
  rect('#ede8d3', 0, 0, 580, 750)
  rect(navy, 18, 55, 544, 101)
  label('긴급 이송 요청서', 295, 111, 58, 490, '#fffbec')
  label('구 조 버 스', 114, 217, 30, 157)
  label('07', 117, 306, 111, 166, pen)
  label('이송 대상', 383, 216, 29, 199)
  label('환자 2명', 383, 300, 63, 301, stamp)
  for (const y of [175, 363, 435, 507, 578]) rect(navy, 24, y, 532, 3)
  rect(navy, 213, 175, 3, 403)
  for (const [i, [head, body]] of [
    ['동행', '구급대원 윤지'],
    ['출발', '동호역 4번 출구'],
    ['도착', '북단 야전병원'],
  ].entries()) {
    label(head, 118, 400 + i * 71, 30, 170)
    label(body, 383, 400 + i * 71, 40, 310, pen)
  }
  label('구조 1팀', 136, 651, 32, 192)
  c.save()
  c.translate(395, 643)
  c.rotate(-0.091)
  c.strokeStyle = stamp
  c.lineWidth = 6
  c.strokeRect(-130, -47, 260, 94)
  c.lineWidth = 2
  c.strokeRect(-122, -40, 244, 80)
  label('수술팀 요청', 0, 5, 43, 212, stamp)
  c.restore()
  paper(580, 750)
  frame(1460, 0, 570, 120, 3.782, 1.516, 0.175, 0.635, 0.127)
  rect(navy, 0, 0, 570, 120)
  label('비상 통화', 283, 64, 83, 487, '#ffedba')
  for (let i = 0; i <= 1; i++) {
    frame(1460 + i * 291, 135, 274, 119, 4.737 + i * 0.795, 1.06, 0.181, 0.485, 0.25)
    rect('#9f2016', 0, 0, 274, 119)
    label(i ? '소화기' : '소화전', 137, 49, 50, 222, '#fffceb')
    label(i ? 'EXTINGUISHER' : 'FIRE HYDRANT', 137, 93, 21, 215, '#efe1c3')
  }
  const sheet = new T.Mesh(mergeGeometries(pages), new T.MeshBasicMaterial({ map: artwork(c), color: 0xcac4b6 }))
  for (const geo of pages) geo.dispose()
  return sheet
}

// Both the temporary gate and the Blender door use the same wired
// glass. This links the program before a late delivery during combat.
function wiredGlass() {
  const pane = new T.MeshBasicMaterial({ color: 0x879fa9, transparent: true, opacity: 0.23, depthWrite: false })
  pane.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 pane;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n pane=position.xy-vec2(.45,1.785);',
      )
    s.fragmentShader =
      'varying vec2 pane;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
          #include <color_fragment>
          // Fine diagonal safety mesh, fading below a pixel.
          vec2 wire=vec2(pane.x+pane.y,pane.x-pane.y)*24.;
          vec2 width=max(fwidth(wire),vec2(.006));
          vec2 mask=1.-smoothstep(vec2(.01),width+.01,abs(fract(wire)-.5));
          vec2 grid=mask*(1.-smoothstep(.12,.45,width));
          float edge=smoothstep(.76,1.,max(abs(pane.x)*4.,abs(pane.y)*2.32));
          float steel=max(grid.x,grid.y);
          diffuseColor.a+=.44*edge+.19*steel;
          diffuseColor.rgb*=1.-.52*steel;
        `,
      )
  }
  return pane
}

export function dispatch(
  scene: T.Scene,
  probe: T.Texture | null,
  left: T.Group,
  right: T.Group,
  indicator: T.MeshBasicMaterial,
) {
  const pane = wiredGlass()
  const panel = new T.Mesh(new T.PlaneGeometry(0.605, 0.982).translate(0.45, 1.785, 0.15), pane)
  left.children[0].add(panel)
  right.children[0].add(panel.clone())
  // Both doors retain their existing parent transforms, including if the
  // model arrives during the opening stroke or after the bus has departed.
  return model(scene, 'dispatch', (asset) => {
    const leaf = asset.getObjectByName('SafetyDoor')
    if (!leaf || !asset.getObjectByName('Dispatch') || !asset.getObjectByName('FirePoint')) {
      throw Error('Missing evacuation post')
    }
    stationFinish(asset, probe)
    // Reuse the same standard enamel shader as the nearby release console
    // and the existing unlit lamp variants. Dispatch can load mid-combat.
    const lamps = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(2.5, 2.5, 2.5) })
    const relay = new T.MeshBasicMaterial()
    relay.color = indicator.color
    asset.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const m = o.material as T.MeshStandardMaterial
      if (m.name === 'Lamps') {
        o.material = o.parent === leaf ? relay : lamps
        // The opaque glTF lamps carry an unused fourth component.
        // Match the RGB hall lights to reuse their existing program.
        const tint = o.geometry.getAttribute('color')
        if (o.material === lamps && tint?.itemSize === 4) {
          const rgb = new T.Float32BufferAttribute(new Float32Array(tint.count * 3), 3)
          for (let i = 0; i < tint.count; i++) rgb.setXYZ(i, tint.getX(i), tint.getY(i), tint.getZ(i))
          o.geometry.setAttribute('color', rgb)
        }
      } else if (m.name === 'WireGlass') {
        o.material = pane
        o.layers.disable(7)
      }
    })
    const other = leaf.clone()
    other.scale.x *= -1
    const posts = new T.Group()
    posts.position.z = -24.903
    posts.add(asset, lettering())
    // The original panels remain available until *both* the hardware and
    // printed surfaces are ready, including when the GLB fails to decode.
    left.children[0].visible = right.children[0].visible = false
    left.add(leaf)
    right.add(other)
    scene.add(posts)
  })
}
