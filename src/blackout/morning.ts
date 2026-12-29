// A small second set for the last phone call. Millimetres in the Blender
// generator, metres in this file. Frame it at macro scale for depth precision.
import * as T from 'three'
import { model, releaseModel } from './asset'
import { familyPhoto } from './family-photo'
import { hospital } from './chapters'
import type { createOptics } from './optics'

function paper(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return { ctx, map }
}

function employeePass() {
  const { ctx: c, map } = paper(864, 534)
  c.fillStyle = '#e6e5d7'
  c.fillRect(0, 0, 864, 534)
  c.fillStyle = '#155364'
  c.fillRect(0, 0, 864, 102)
  c.fillStyle = '#fff2dc'
  c.font = 'bold 45px sans-serif'
  c.fillText('서울 교통', 44, 68)
  c.font = '31px Arial'
  c.fillText('SEOUL   /   RAIL', 572, 64)
  c.fillStyle = '#296174'
  c.font = 'bold 42px sans-serif'
  c.fillText('신호반    SIGNALS', 47, 184)
  c.fillStyle = '#172e36'
  c.font = 'bold 98px sans-serif'
  c.fillText('한 서 진', 43, 317)
  c.font = 'bold 39px Arial'
  c.fillText('HAN  SEOJIN', 49, 380)
  for (let i = 0; i < 86; i++) c.fillRect(52 + i * 5, 427, 1 + (((i * 27) % 7) % 4), 55)
  c.font = 'bold 36px monospace'
  c.fillText('HJ-042', 644, 474)
  c.fillStyle = '#baccbf'
  c.fillRect(542, 135, 280, 266)
  c.strokeStyle = '#346972'
  c.lineWidth = 15
  c.beginPath()
  c.arc(682, 254, 85, 0, 2 * Math.PI)
  c.moveTo(636, 242)
  c.lineTo(727, 242)
  c.moveTo(646, 263)
  c.lineTo(630, 315)
  c.moveTo(717, 263)
  c.lineTo(733, 315)
  c.stroke()
  return map
}

// The half of the 07 transfer form kept by the family. Its opposite
// edge is trapped under the phone, clear of the passenger's name.
function transfer() {
  const { ctx: c, map } = paper(912, 560)
  c.fillStyle = '#f5eddb'
  c.fillRect(0, 0, 912, 560)
  const ink = '#205957'
  c.fillStyle = ink
  c.fillRect(18, 21, 848, 102)
  c.fillStyle = '#fffae4'
  c.font = 'bold 51px sans-serif'
  c.fillText('북단 야전병원', 323, 91)
  c.fillRect(751, 62, 65, 21)
  c.fillRect(773, 40, 21, 65)
  c.fillStyle = ink
  c.font = 'bold 31px sans-serif'
  c.fillText('구조 버스   /   이송 확인증', 320, 180)
  for (const y of [208, 343, 464]) c.fillRect(24, y, 837, 3)
  c.fillRect(554, 208, 2, 249)
  c.font = 'bold 98px Arial'
  c.fillText('07', 361, 306)
  c.font = 'bold 60px sans-serif'
  c.fillStyle = '#223453'
  c.fillText('한 정 호', 588, 297)
  c.fillStyle = ink
  c.font = '33px sans-serif'
  c.fillText('출발', 298, 415)
  c.fillText('동호역', 407, 415)
  for (let j = 0; j < 59; j++) c.fillRect(283 + j * 5, 485, 1 + ((j * 7) % 4), 41)
  c.font = 'bold 23px monospace'
  c.fillText('보호자 보관용', 656, 516)
  c.save()
  c.translate(708, 398)
  c.rotate(-0.135)
  c.strokeStyle = c.fillStyle = '#b13a29e6'
  c.lineWidth = 7
  c.strokeRect(-117, -48, 234, 96)
  c.lineWidth = 2
  c.strokeRect(-108, -39, 216, 78)
  c.font = 'bold 44px sans-serif'
  c.fillText('인계 완료', -96, 17)
  c.restore()
  for (let i = 0; i < 1800; i++) {
    c.fillStyle = i % 2 ? '#fff9e473' : '#46240925'
    c.fillRect(878 * Math.sin(i * 3.89) ** 2, 560 * Math.sin(i * 6.12) ** 2, 1 + (i % 3), 2)
  }
  return map
}

function screen() {
  const { ctx: c, map } = paper(384, 800)
  const portrait = familyPhoto()
  let second = -1
  function update(t: number, still = false) {
    const n = still || t >= 4 ? Math.floor(t) * 9 : Math.floor(t * 9)
    if (second === n) return
    second = n
    c.save()
    c.beginPath()
    c.roundRect(0, 0, 384, 800, 48)
    c.clip()
    c.drawImage(portrait, 0, 0)
    c.textAlign = 'center'
    c.fillStyle = '#e9fcff'
    c.font = 'bold 17px Arial'
    c.fillText(hospital.hour, 54, 38)
    c.fillRect(310, 24, 23, 11)
    for (let i = 0; i < 4; i++) c.fillRect(272 + 6 * i, 36 - i * 3, 4, 3 + i * 3)
    c.font = '25px sans-serif'
    c.fillText('통화 중', 192, 110)
    c.font = 'bold 67px sans-serif'
    c.fillText('아빠', 192, 206)
    c.font = '27px monospace'
    c.fillText('00:' + String(Math.floor(n / 9) + 4).padStart(2, '0'), 192, 260)
    // Speakerphone indicator and handset icon.
    c.fillStyle = '#112535c4'
    c.beginPath()
    c.roundRect(79, 508, 226, 54, 26)
    c.fill()
    c.fillStyle = '#ffffff'
    for (let i = 0; i < 13; i++) {
      const h = 3 + Math.sin((i / 12) * Math.PI) ** 2 * (7 + 6 * Math.cos(i * 1.62 + n))
      c.fillRect(106 + i * 7, 535 - h, 3, h * 2)
    }
    c.font = '22px sans-serif'
    c.fillText('스피커', 246, 543)
    c.fillStyle = '#e0493f'
    c.beginPath()
    c.arc(192, 655, 51, 0, Math.PI * 2)
    c.fill()
    c.strokeStyle = '#fff'
    c.lineCap = 'round'
    c.lineWidth = 12
    c.beginPath()
    c.arc(192, 693, 45, Math.PI * 1.31, Math.PI * 1.69)
    c.stroke()
    c.fillStyle = '#fefefe'
    c.fillRect(134, 773, 116, 5)
    const reflection = c.createLinearGradient(0, 30, 415, 400)
    reflection.addColorStop(0, '#eef6ff74')
    reflection.addColorStop(0.27, '#f9feff46')
    reflection.addColorStop(0.277, '#f9feff01')
    reflection.addColorStop(0.33, '#f9feff01')
    reflection.addColorStop(0.34, '#f9feff2a')
    reflection.addColorStop(0.54, '#f9feff00')
    c.fillStyle = reflection
    c.fillRect(0, 0, 384, 800)
    c.restore()
    map.needsUpdate = true
  }
  update(0)
  return { map, update }
}

function sill() {
  const { ctx: c, map } = paper(2048, 1024)
  c.scale(2, 2)
  c.fillStyle = '#895234'
  c.fillRect(0, 0, 1024, 512)
  let seed = 45
  const rand = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let j = 0; j < 3400; j++) {
    const y = rand() * 520
    const bend = Math.exp(-((y - 272) ** 2) / 659) * (y - 266)
    c.beginPath()
    c.moveTo(-1, y)
    for (let i = 0; i <= 32; i++) {
      const x = i * 32
      const knot = bend * Math.exp(-((x - 421) ** 2) / 3540)
      const p = Math.sin(x * 0.028 + y * 0.14) * 1.1 + Math.sin(y * 0.23 + x * 0.022)
      c.lineTo(x, y + knot * 1.43 + p + rand() * 1.31)
    }
    c.strokeStyle = rand() < 0.56 ? '#351d1129' : '#f7cb8d1e'
    c.lineWidth = rand() * 0.4 + 0.14
    c.stroke()
  }
  for (let i = 0; i < 4100; i++) {
    c.fillStyle = i % 2 ? '#32180f32' : '#f2d39b26'
    c.fillRect(221 + rand() * 560, 170 + rand() * 221, 1 + rand() ** 2 * 30, 0.41)
  }
  for (let i = 0; i < 360; i++) {
    const x = 239 + 496 * rand()
    const y = 205 + 153 * rand()
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + 66 * (rand() - 0.5), y + 12 * (rand() - 0.5))
    c.strokeStyle = '#f3dbc538'
    c.lineWidth = 0.24
    c.stroke()
  }
  // Fragments of rings left by the previous shift's paper cups.
  for (const [x, y] of [[394, 277], [571, 254], [310, 242]]) {
    for (let i = 0; i < 36; i++) {
      const a = 7 * rand()
      c.beginPath()
      c.arc(x, y, 18 + rand() * 1.54, a, a + 1.6 * rand())
      c.strokeStyle = i % 4 ? '#371b101c' : '#ffefcb32'
      c.lineWidth = 0.59
      c.stroke()
    }
  }
  // Soft contact under the table props. Hard penumbras are projected by
  // the sun separately, including the individual slats behind the window.
  for (const [x, z, w, h] of [
    [0, -0.081, 0.34, 0.061],
    [-0.24, -0.08, 0.35, 0.043],
    [0.188, -0.037, 0.11, 0.051],
    [-0.221, 0.048, 0.057, 0.041],
    [-0.307, -0.002, 0.051, 0.041],
    [-0.101, 0.118, 0.089, 0.062],
    [0.018, 0.068, 0.071, 0.12],
    [0.098, 0.069, 0.083, 0.057],
  ]) {
    c.save()
    c.translate((x + 0.8) * 640, (z + 0.4) * 640)
    c.scale(w * 640, h * 640)
    const g = c.createRadialGradient(0, 0, 0.13, 0, 0, 1)
    g.addColorStop(0, '#241913cf')
    g.addColorStop(1, '#28130900')
    c.fillStyle = g
    c.fillRect(-1, -1, 2, 2)
    c.restore()
  }
  // Contact shadows follow the outline of each object all the way to
  // its edge, including when the window blinds put it in full shade.
  for (const [x, z, w, d, r, angle] of [
    [-221, 48, 58, 58, 29, 0],
    [-307, -2, 58, 58, 29, 0],
    [-101, 118, 95, 64, 5, -0.17],
    [92, 61, 114, 70, 0, -0.19],
    [18, 68, 80, 160, 13, 0.31],
    [183, -7, 43, 12, 5, 0],
    [-20, -83, 40, 18, 9, 0],
  ]) {
    c.save()
    c.translate(512 + x * 0.64, 256 + z * 0.64)
    c.scale(0.64, 0.64)
    c.rotate(-angle)
    c.fillStyle = '#160c0bee'
    c.shadowColor = '#0c0b12'
    c.shadowBlur = 8
    c.beginPath()
    c.roundRect(-w / 2, -d / 2, w, d, r)
    c.fill()
    c.restore()
  }
  // A tall phone sees farther along the table than the original scan.
  // Mirror only the periphery so the centre retains its physical scale.
  map.wrapS = map.wrapT = T.MirroredRepeatWrapping
  map.repeat.set(1.5, 1.5)
  map.offset.set(-0.25, -0.25)
  return map
}

// The storm is over. The only beads left are on the outside of the
// window, with the marks of a few long runs through the condensation.
function pane() {
  const { ctx: c, map } = paper(1024, 512)
  let seed = 277
  const noise = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  for (let i = 0; i < 1860; i++) {
    const x = noise() * 1024
    const y = 420 - noise() * 403
    const r = 0.8 + 3.2 * noise() ** 4
    if (r > 3.46) {
      c.beginPath()
      c.moveTo(x, y)
      c.bezierCurveTo(x + 2, y - 41, x - 4, y - 32, x + 1, y - 89)
      c.lineWidth = 2.2
      c.strokeStyle = '#445a7339'
      c.stroke()
    }
    const g = c.createLinearGradient(x, y - r, x + 0.53 * r, y + r)
    g.addColorStop(0, '#284152b4')
    g.addColorStop(0.62, '#718a9a3f')
    g.addColorStop(1, '#fffbeeca')
    c.fillStyle = g
    c.beginPath()
    c.ellipse(x, y, r, r * 1.36, 0, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#fffdf8fe'
    c.beginPath()
    c.arc(x - r * 0.36, y - r * 0.43, r * 0.43, 0, Math.PI * 2)
    c.fill()
  }
  return map
}

// Warm tea in the cooler window draft. Each plume is one view-facing
// ribbon. Its width, drift and opacity evolve on the same clock as the cut.
function air(scene: T.Scene) {
  const tick = { value: 0 }
  const wisps = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1),
    new T.ShaderMaterial({
      uniforms: { tick },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      varying vec2 st;
      varying float phase;
      void main(){
        st=uv;
        phase=instanceMatrix[3].x*50.;
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        center.xy+=position.xy*vec2(.116,.146);
        gl_Position=projectionMatrix*center;
      }`,
      fragmentShader: `
      uniform float tick;
      varying vec2 st;
      varying float phase;
      void main(){
        float a=st.y;
        float t=phase-tick*2.;
        float x=st.x-.5-.16*a*a-.075*sin(a*6.+t)*a;
        float v=.0;
        for(int i=0;i<3;i++){
          float w=float(i);
          float d=x+(.03+.08*a)*sin(t*(.66+.22*w)+a*(3.+5.*w)+w);
          v+=exp(-abs(d)/(.027+.061*a))*(.45+.39*sin(t*1.77+13.*a+w*2.));
        }
        gl_FragColor=vec4(.86,.81,.72,v*.165*smoothstep(.0,.08,a)*(1.-smoothstep(.1,.93,a)));
      }`,
    }),
    2,
  )
  wisps.setMatrixAt(0, new T.Matrix4().makeTranslation(-0.221, 0.165, 0.048))
  wisps.setMatrixAt(1, new T.Matrix4().makeTranslation(-0.307, 0.165, -0.002))
  wisps.frustumCulled = false
  scene.add(wisps)
  const positions = []
  for (let i = 1; i <= 147; i++)
    positions.push(Math.sin(34 * i) * 0.59, 0.13 + 0.12 * Math.cos(i * 13), Math.sin(i * 73) * 0.33)
  const motes = new T.Points(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(positions, 3)),
    new T.ShaderMaterial({
      uniforms: { tick },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float tick;
      varying float fade;
      void main(){
        vec3 p=position;
        p.xy+=vec2(.009*tick,.012*sin(tick*1.1+p.x*34.));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        fade=(.36+.24*sin(p.z*82.+tick*1.3))*smoothstep(.06,.21,-eye.z);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp(.81/max(.037,-eye.z),1.15,8.);
      }`,
      fragmentShader: `
      varying float fade;
      void main(){
        gl_FragColor=vec4(1.,.82,.59,fade*(1.-smoothstep(.0,.49,length(gl_PointCoord-.5))));
      }`,
    }),
  )
  motes.frustumCulled = false
  scene.add(motes)
  return tick
}

function ambient(scene: T.Scene, paint: (() => void)[]) {
  scene.background = new T.Color(0x76a9c2)
  const table = new T.Mesh(new T.PlaneGeometry(2.4, 1.2), new T.MeshStandardMaterial({ roughness: 0.42 }))
  paint.push(() => { table.material.map = sill() })
  table.rotation.x = -Math.PI / 2
  table.receiveShadow = true
  scene.add(table)
  const metal = new T.MeshStandardMaterial({ color: 0x92a9b3, metalness: 0.11, roughness: 0.62 })
  const frame = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const slat = new T.Mesh(new T.BoxGeometry(w, h, d), metal)
    slat.position.set(x, y, z)
    slat.castShadow = true
    scene.add(slat)
    return slat
  }
  frame(0, 0.024, -0.337, 1.9, 0.048, 0.08)
  frame(-0.42, 0.39, -0.344, 0.06, 0.84, 0.062)
  frame(0.243, 0.4, -0.344, 0.033, 0.79, 0.035)
  for (let i = 0; i < 9; i++) frame(0, 0.092 + i * 0.078, -0.33, 2, 0.003, 0.054).rotation.x = -0.216
  const windowGlass = new T.Mesh(
    new T.PlaneGeometry(1.02, 0.51),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
  )
  paint.push(() => { windowGlass.material.map = pane() })
  windowGlass.position.set(-0.087, 0.177, -0.382)
  scene.add(windowGlass)
  const sky = paper(1024, 384)
  const c = sky.ctx
  const a = c.createLinearGradient(0, 0, 0, 384)
  a.addColorStop(0, '#629dbc')
  a.addColorStop(0.36, '#97bdca')
  a.addColorStop(0.51, '#fde3b5')
  a.addColorStop(0.59, '#f0bc91')
  a.addColorStop(1, '#627895')
  c.fillStyle = a
  c.fillRect(0, 0, 1024, 384)
  const glare = c.createRadialGradient(396, 190, 1, 396, 190, 78)
  glare.addColorStop(0, '#fff8dbff')
  glare.addColorStop(0.25, '#ffe7c5ad')
  glare.addColorStop(1, '#ffe2cc00')
  c.fillStyle = glare
  c.fillRect(0, 0, 1024, 384)
  c.translate(0, 98)
  c.scale(1, 0.573)
  // Trace the same ridge as the bridge shot. Layers become cooler and
  // softer towards the mountains at the edge of the basin.
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ['#7e94a86b', '#637b997d', '#45667a99'][j]
    c.beginPath()
    c.moveTo(0, 384)
    for (let i = 0; i <= 1024; i++) {
      const w = i + j * 173
      const h = 12 * Math.sin(w * 0.039) + 3.5 * Math.sin(w * 0.168) + 1.2 * Math.cos(w * 1.26)
      const slope = Math.exp(-((i - 494) ** 2) / 2390)
      c.lineTo(i, 171 + 13 * j + h * (1 - 0.74 * slope) - 44 * slope * (j / 2))
    }
    c.lineTo(1024, 384)
    c.fill()
  }
  c.fillStyle = '#41536c'
  c.fillRect(492, 122, 4, 34)
  c.fillRect(488, 123, 12, 7)
  c.fillRect(489, 119, 10, 2)
  c.fillRect(493, 98, 2, 22)
  c.fillStyle = '#f6c28a'
  c.fillRect(488, 125, 11, 2)
  c.fillStyle = '#b33721'
  c.fillRect(493, 99, 2, 5)
  for (let i = 0; i < 148; i++) {
    const x = i * 7,
      h = 142 + Math.sin(i * 49.1) ** 4 * 68
    c.fillStyle = i % 3 ? '#899ca1a2' : '#708798c4'
    c.fillRect(x, 384 - h, 12 + (i % 17), h)
    c.fillStyle = '#ebdbba97'
    c.fillRect(x, 384 - h, 4, h)
  }
  for (let i = 0; i < 37; i++) {
    const x = 533 + 150 * Math.cos(i * 28)
    const h = 157 + 41 * Math.cos(i * 1.3)
    c.fillStyle = i % 2 ? '#3c536294' : '#6491a19f'
    c.fillRect(x, 384 - h, 17, h)
    c.fillStyle = '#f7e7cbb9'
    for (let j = 0; j < h; j += 7) c.fillRect(x, 384 - h + j, 15, 2)
  }
  const horizon = new T.Mesh(
    new T.PlaneGeometry(6, 2.25),
    new T.MeshBasicMaterial({ map: sky.map, color: new T.Color(1.64, 1.38, 1.24) }),
  )
  horizon.position.set(0, 0.084, -1.4)
  scene.add(horizon)
  const sun = new T.DirectionalLight(0xffd89d, 5.6)
  sun.position.set(-0.45, 0.49, -0.74)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -0.66, right: 0.66, top: 0.51, bottom: -0.51, near: 0.12, far: 2.1 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00018
  sun.shadow.normalBias = 0.00045
  sun.shadow.autoUpdate = false
  sun.shadow.needsUpdate = true
  const edge = new T.DirectionalLight(0xa7daff, 1.02)
  edge.position.set(1, 0.52, -0.54)
  scene.add(sun, edge, new T.HemisphereLight(0xdbeaff, 0xffb273, 1.53))
  return sun
}

function proxy(scene: T.Scene, phone: T.Group, id: T.Group) {
  // The call can be reached with downloads disabled. Keep the same
  // silhouette, strap, grip and table contacts with a coarse pleat mesh.
  const cloth = new T.CylinderGeometry(1, 1, 1, 32, 16)
  const pos = cloth.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) + 0.5
    const a = Math.atan2(pos.getX(i), pos.getZ(i))
    const r = (0.009 + 0.046 * (1 - (1 - t) ** 2)) * (0.92 + 0.08 * Math.sin(8 * a + 9 * t))
    const y = 0.013 + 0.039 * t - pos.getX(i) * r * 0.91
    pos.setXYZ(i, -0.46 + t * 0.54, Math.max(0, y), -0.083 + pos.getZ(i) * r)
  }
  cloth.computeVertexNormals()
  const grip = new T.CatmullRomCurve3([
    new T.Vector3(0.059, 0.051, -0.083),
    new T.Vector3(0.2, 0.058, -0.083),
    new T.Vector3(0.239, 0.033, -0.046),
    new T.Vector3(0.213, 0.014, -0.009),
    new T.Vector3(0.169, 0.013, -0.007),
  ])
  const blocks: T.Mesh[] = [
    new T.Mesh(new T.BoxGeometry(0.079, 0.012, 0.159), new T.MeshStandardMaterial({ color: 0x132431 })),
    new T.Mesh(new T.BoxGeometry(0.096, 0.004, 0.064), new T.MeshStandardMaterial({ color: 0x202535 })),
    new T.Mesh(cloth, new T.MeshStandardMaterial({ color: 0xffb723 })),
    new T.Mesh(new T.TubeGeometry(grip, 36, 0.012, 12), new T.MeshStandardMaterial({ color: 0x743e1e })),
    new T.Mesh(new T.CylinderGeometry(0.055, 0.055, 0.027, 24), new T.MeshStandardMaterial({ color: 0xd67b21 })),
  ]
  phone.add(blocks[0])
  id.add(blocks[1])
  blocks[0].position.y = 0.006
  blocks[1].position.y = 0.002
  blocks[4].position.set(-0.02, 0.046, -0.083)
  blocks[4].scale.z = 0.84
  blocks[4].rotation.set(Math.PI / 2, 0, -Math.PI / 2)
  for (const [x, z, color] of [
    [-0.221, 0.048, 0x276b68],
    [-0.307, -0.002, 0x845b42],
  ]) {
    const cup = new T.Mesh(
      new T.CylinderGeometry(0.039, 0.027, 0.094, 24),
      new T.MeshStandardMaterial({ color: 0xf3e5d5 }),
    )
    cup.position.set(x, 0.047, z)
    const sleeve = new T.Mesh(new T.CylinderGeometry(0.037, 0.032, 0.044, 24), new T.MeshStandardMaterial({ color }))
    sleeve.position.copy(cup.position)
    blocks.push(cup, sleeve)
  }
  scene.add(...blocks.slice(2))
  for (const b of blocks) b.castShadow = true
  return blocks
}

export function createMorning(probe: T.Texture | null) {
  const scene = new T.Scene()
  scene.environment = probe
  scene.environmentIntensity = 0.38
  const camera = new T.PerspectiveCamera(38, 1, 0.009, 7)
  // Paint the ward while the convoy crosses the bridge. None of these
  // large canvases are needed during the fight, including retries.
  const paint: (() => void)[] = []
  const sun = ambient(scene, paint)
  const tick = air(scene)
  const phone = new T.Group(),
    id = new T.Group()
  phone.position.set(0.018, 0.0005, 0.068)
  phone.rotation.y = 0.31
  id.position.set(-0.101, 0.0002, 0.118)
  id.rotation.y = -0.17
  scene.add(phone, id)
  const display = screen()
  const glass = new T.Mesh(
    new T.PlaneGeometry(0.071, 0.148),
    new T.MeshBasicMaterial({ map: display.map, alphaTest: 0.48 }),
  )
  glass.rotation.x = -Math.PI / 2
  glass.position.y = 0.01222
  phone.add(glass)
  const badge = new T.Mesh(
    new T.PlaneGeometry(0.0864, 0.0534),
    new T.MeshStandardMaterial({ roughness: 0.42 }),
  )
  paint.push(() => { badge.material.map = employeePass() })
  badge.rotation.x = -Math.PI / 2
  badge.position.y = 0.00536
  badge.receiveShadow = true
  id.add(badge)
  const form = new T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>(
    new T.PlaneGeometry(0.114, 0.07).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({ roughness: 0.81 }),
  )
  paint.push(() => { form.material.map = transfer() })
  form.position.set(0.092, 0.00018, 0.061)
  form.rotation.y = -0.19
  form.receiveShadow = form.castShadow = true
  scene.add(form)
  const fallback = proxy(scene, phone, id)
  let pending: T.Texture[] | undefined
  const ready = model(scene, 'morning', (root) => {
    const device = root.getObjectByName('Handset'),
      pass = root.getObjectByName('Pass')
    if (!device || !pass || !root.getObjectByName('Canopy')) throw Error('Incomplete morning props')
    root.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    phone.add(device)
    id.add(pass)
    const receipt = root.getObjectByName('Transfer')
    if (receipt instanceof T.Mesh && receipt.material instanceof T.MeshStandardMaterial) {
      // Keep the generated print if the file arrives during the call.
      // Blender exports glTF UVs with the V origin at the top edge.
      const uv = receipt.geometry.getAttribute('uv')
      for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
      form.geometry.dispose()
      form.geometry = receipt.geometry
      receipt.material.dispose()
      receipt.removeFromParent()
    }
    scene.add(root)
    for (const b of fallback) b.visible = false
    pending = undefined
    sun.shadow.needsUpdate = true
  })
  const focus = new T.Vector3()
  function render(
    renderer: T.WebGLRenderer,
    optics: ReturnType<typeof createOptics>,
    aspect: number,
    time: number,
    still: boolean,
  ) {
    // A WebGL context restore can resume directly in the ward.
    while (paint.length) paint.pop()!()
    tick.value = still ? 0 : time
    display.update(time, still)
    const end = time >= 4
    const f = still ? 0.46 : T.MathUtils.smoothstep((time % 4) / 4, 0, 1)
    camera.aspect = aspect
    if (!end) {
      const narrow = 1 - T.MathUtils.smoothstep(aspect, 0.85, 1.55)
      camera.position.set(-0.021 + f * 0.074, 0.305 - f * 0.062, 0.276 - 0.028 * f)
      // With less width the camera reads the ID before panning across
      // Dad's name on the other side, keeping the call on screen.
      focus.set(-0.012 + f * 0.023 + narrow * (f * 0.091 - 0.044), 0.012, 0.069)
    } else {
      camera.position.set(0.18 - f * 0.115, 0.223 - 0.07 * f, 0.614 - 0.065 * f)
      focus.set(-0.045, 0.058, -0.044 - 0.018 * f)
    }
    camera.fov = Math.max(end ? 34 : 35, Math.min(84, (end ? 46 : 36.5) / aspect))
    camera.lookAt(focus)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const enabled = renderer.shadowMap.enabled
    renderer.shadowMap.enabled = true
    try {
      optics.draw(
        scene,
        camera,
        time,
        0,
        0,
        0,
        undefined,
        undefined,
        undefined,
        false,
        camera.position.distanceTo(focus),
      )
    } finally {
      renderer.shadowMap.enabled = enabled
    }
  }
  return {
    ready,
    render,
    prepare(renderer: T.WebGLRenderer, optics: ReturnType<typeof createOptics>) {
      const draw = paint.pop()
      if (draw) return draw()
      if (!pending) {
        optics.primeScene(scene, camera)
        const maps = new Set<T.Texture>()
        scene.traverseVisible((o) => {
          if (!(o instanceof T.Mesh)) return
          for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
            for (const value of Object.values(material)) if (value instanceof T.Texture) maps.add(value)
          }
        })
        pending = [...maps]
        return
      }
      // One upload per frame, including the desk grain and phone display.
      const texture = pending.pop()
      if (texture) renderer.initTexture(texture)
    },
    dispose() {
      sun.shadow.dispose()
      // The weapon scene owns the shared environment.
      scene.environment = null
      releaseModel(scene)
    },
  }
}
