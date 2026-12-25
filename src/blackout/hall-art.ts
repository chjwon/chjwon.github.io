import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { artwork, canvas } from './bridge-mesh'

// One shared, mipmapped sign atlas for the overhead wayfinding, gate
// displays and emergency control panels. Only the active status row renders.
export function hallSigns(scene: T.Scene) {
  const ctx = canvas(2048, 2048)
  const boards: T.BufferGeometry[][] = [[], [], [], []]
  const ink = '#08121a',
    ivory = '#e5eee6',
    yellow = '#ffd255',
    orange = '#ef8a41',
    teal = '#65eed1'
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function type(text: string, x: number, y: number, size: number, width: number, color = ivory) {
    ctx.font = 'bold ' + size + 'px "Arial","Apple SD Gothic Neo",sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color
    ctx.fillText(text, x, y, width)
  }
  function tile(col: number, row: number, background: string, h = 256) {
    const x = col * 1024,
      y = row * 256
    ctx.setTransform(1, 0, 0, 1, x, y)
    rect(0, 0, 1024, h, background)
    return (cx: number, cy: number, cz: number, width: number, height: number, rotation = 0, state = 0) => {
      const geom = new T.PlaneGeometry(width, height).rotateY(rotation).translate(cx, cy, cz)
      const uv = geom.attributes.uv
      for (let i = 0; i < 4; i++)
        uv.setXY(i, (x + 4 + uv.getX(i) * 1016) / 2048, 1 - (y + 4 + (1 - uv.getY(i)) * (h - 8)) / 2048)
      boards[state].push(geom)
    }
  }
  const exit = tile(0, 0, ink)
  rect(12, 12, 232, 232, yellow)
  type('4', 128, 135, 221, 194, ink)
  type('나가는 곳', 507, 105, 111, 433, yellow)
  type('Way out', 507, 204, 46, 432, yellow)
  rect(781, 29, 4, 198, '#6b7569')
  type('↑', 906, 120, 215, 164, yellow)
  exit(0, 3.74, -24.21, 5.95, 1.36)
  const entrance = tile(0, 1, ink)
  rect(20, 20, 214, 214, orange)
  type('3', 126, 134, 189, 164)
  type('동호 환승홀', 612, 99, 108, 738)
  type('Dongho Transfer Hall', 612, 204, 49, 692)
  entrance(0, 3.67, 24.21, 6.1, 1.37, Math.PI)
  for (const side of [-1, 1]) entrance(-6.66 * side, 3.43, -14, 3.1, 0.71, side * Math.PI * 0.5)
  const bus = tile(0, 2, '#074635')
  type('07', 154, 137, 169, 241)
  rect(292, 40, 4, 176, teal)
  type('긴급 수송 버스', 662, 94, 85, 639)
  type('E V A C U A T I O N   B U S', 662, 191, 34, 623, teal)
  for (const side of [-1, 1]) bus(side * 4.62, 2.08, -24.77, 2.85, 0.71)
  // The same split tailgate graphics that face the player on Gangnam-daero.
  const lettering = tile(1, 2, '#b71928')
  type('주민 긴급수송', 512, 87, 119, 917)
  type('동호 지하상가  4번 출구', 512, 197, 62, 847)
  for (const side of [-1, 1]) lettering(side * 1.76, 1.086, -29.836, 0.912, 0.379)
  const number = tile(1, 3, ink)
  type('구조  07', 512, 143, 222, 834, yellow)
  number(0, 2.661, -29.91, 1.38, 0.206)
  const stripe = tile(0, 3, '#121618')
  for (let i = 0; i < 8; i++) {
    const x = i * 138
    ctx.fillStyle = yellow
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + 65, 0)
    ctx.lineTo(x - 126, 256)
    ctx.lineTo(x - 189, 256)
    ctx.fill()
  }
  for (const side of [-1, 1]) {
    stripe(side * 1.37, 0.67, 2.361, 0.65, 0.22)
    stripe(side * 2.46, 0.41, -24.58, 0.71, 0.35)
  }
  const stop = tile(0, 4, '#4a1913')
  type('출 입 통 제', 512, 89, 108, 712)
  type('R E S T R I C T E D    A R E A', 512, 201, 39, 880, '#ffb49a')
  stop(0, 0.67, 2.359, 1.65, 0.46)
  const kiosk = tile(0, 5, '#263b4a')
  rect(15, 18, 202, 222, '#f7cd5c')
  type('!', 112, 131, 198, 158, ink)
  type('비상 개폐기', 612, 95, 101, 657)
  type('EMERGENCY RELEASE', 612, 203, 43, 657)
  kiosk(-3, 1.643, 1.743, 0.83, 0.2)

  const destinations = ['압구정  Apgujeong', '대화  Daehwa', '충무로  Chungmuro', '오금  Ogeum']
  const display = tile(0, 6, ink, 512)
  rect(0, 0, 1024, 102, '#334456')
  type('열차 운행 안내', 218, 55, 49, 367)
  type('SERVICE ALERT', 777, 55, 45, 440)
  destinations.forEach((title, i) => {
    const y = 157 + i * 97
    rect(22, y - 34, 73, 68, orange)
    type('3', 58, y, 49, 72)
    type(title, 351, y, 42, 434)
    type('운행 중지', 802, y, 46, 211, '#ff6a37')
    rect(19, y + 47, 976, 1, '#485362')
  })
  for (const side of [-1, 1]) display(0, 6.3, 24.57 * side, 6.83, 3.4, side > 0 ? Math.PI : 0)

  const station = tile(1, 0, '#e1e7d7')
  rect(0, 20, 1024, 24, orange)
  type('동호', 512, 119, 113, 744, ink)
  type('Dongho', 512, 211, 51, 741, ink)
  for (const x of [-8, 8])
    for (const z of [-14, 0, 14])
      for (const side of [-1, 1]) {
        station(x, 2.29, z + side * 0.918, 1.66, 0.65, side > 0 ? 0 : Math.PI)
      }
  const route = tile(1, 1, ink)
  type('←', 132, 131, 190, 181, orange)
  type('갈아타는 곳', 607, 101, 103, 701)
  type('Transfer', 607, 207, 54, 685, orange)
  for (const side of [-1, 1]) route(side * 5.22, 3.32, side * 14, 3.54, 0.87, side > 0 ? 0 : Math.PI)

  for (const [i, status] of ['대기', '경계', '해제'].entries()) {
    const light = [yellow, '#ff7435', teal][i]
    const screen = tile(1, 4 + i, ink, 128)
    ctx.scale(1, 0.25)
    rect(32, 30, 960, 79, light)
    type('D O N G H O   /   G A T E   0 4', 512, 73, 51, 911, ink)
    type(status, 510, 263, 206, 880, light)
    type(['MANUAL RELEASE', 'HOLD POSITION', 'UNLOCKED'][i], 510, 440, 71, 901)
    screen(-3, 1.292, 1.761, 0.655, 0.38, 0, i + 1)
    const alarm = tile(1, 4.5 + i, ink, 128)
    ctx.scale(1, 0.5)
    const label = ['긴급 봉쇄', '비상 방어', '대피 통로'][i]
    const detail = ['LOCKDOWN', 'DEFEND', 'ALL CLEAR'][i]
    rect(0, 15, 1024, 8, light)
    rect(0, 233, 1024, 8, light)
    type(label, 321, 124, 118, 569, i === 0 ? '#ff5940' : light)
    type(detail, 817, 128, 60, 351)
    for (const side of [-1, 1]) alarm(0, 3.245, side * 0.592, 3.08, 0.642, side > 0 ? 0 : Math.PI, i + 1)
  }
  const atlas = artwork(ctx)
  const material = new T.MeshBasicMaterial({ map: atlas, color: new T.Color(1.28, 1.27, 1.22) })
  const meshes = boards.map((planes) => new T.Mesh(mergeGeometries(planes), material))
  scene.add(...meshes)
  return (state: number) => meshes.forEach((mesh, i) => (mesh.visible = i === 0 || i === state + 1))
}

// Three layers of roofs, apartment blocks, rooftop aerials and office
// windows around a long, cold dawn. The interior roof and columns silhouette
// against the skyline from every playable angle.
export function skyline(scene: T.Scene, random: () => number) {
  const c = canvas(3072, 768)
  const gradient = c.createLinearGradient(0, 0, 0, 768)
  gradient.addColorStop(0, '#112232')
  gradient.addColorStop(0.37, '#43627f')
  gradient.addColorStop(0.53, '#cc9474')
  gradient.addColorStop(0.89, '#385471')
  c.fillStyle = gradient
  c.fillRect(0, 0, 3072, 768)
  for (let k = 0; k < 3; k++) {
    for (let x = 0; x < 3072; ) {
      const w = 28 + Math.floor(random() * 63)
      const y = 275 + k * 66 + Math.floor(random() * 171)
      c.fillStyle = ['#486378', '#2c4358', '#142839'][k]
      c.fillRect(x, y, w, 768 - y)
      c.fillRect(x + w * 0.3, y - 6, w * 0.4, 6)
      if (random() < 0.37) {
        c.fillRect(x + w * 0.5, y - 42, 1, 39)
        c.fillStyle = '#f47154'
        c.fillRect(x + w * 0.5, y - 42, 2, 2)
      }
      for (let i = x + 3; i < x + w - 6; i += 8)
        for (let j = y + 6; j < 656; j += 9) {
          c.fillStyle = random() < 0.18 ? (random() < 0.53 ? '#ecbe86' : '#90c5d1') : '#a3bec414'
          c.fillRect(i, j, 5, 3)
        }
      x += w + Math.floor(random() * 19)
    }
  }
  const city = new T.Mesh(
    new T.CylinderGeometry(58, 58, 85, 64, 1, true),
    new T.MeshBasicMaterial({ map: artwork(c), fog: false, side: T.BackSide }),
  )
  scene.add(city)
  const rain: number[] = []
  for (let i = 0; i < 4600; i++) {
    const x = (random() < 0.5 ? -1 : 1) * (13.7 + random() * 12)
    const y = random() * 19
    const z = random() * 68 - 34
    rain.push(x, y, z, x + 0.034, y, z - 0.02)
  }
  const drops = new T.BufferGeometry()
  drops.setAttribute('position', new T.Float32BufferAttribute(rain, 3))
  const time = { value: 0 }
  const rainGlass = new T.ShaderMaterial({
    uniforms: { time },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float alpha;
      void main(){
        float edge=float(gl_VertexID%2);
        vec3 p=position;
        // Wrap both ends around the same point to avoid vertical streaks.
        float phase=mod(p.y-time*11.,19.);
        p.y=phase-edge*.31;
        p.x+=(9.5-phase)*.11;
        alpha=(.22-edge*.17)*smoothstep(0.,.5,p.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main(){
        gl_FragColor=vec4(.63,.83,1.,alpha);
        #include <colorspace_fragment>
      }`,
  })
  scene.add(new T.LineSegments(drops, rainGlass))
  return (t: number) => {
    time.value = t
  }
}
