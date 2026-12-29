import * as T from 'three'
import { type StageParts, model, stationFinish } from './asset'
import { Batch, artwork, canvas, finish, lamps, sequence } from './bridge-mesh'
import { gateSwitch, gateZ, type Mission } from './mission'

const { smoothstep: ease } = T.MathUtils

// Painted route number, a matrix display and a separate service LCD.
// Keep both legible if a weak connection delays the detailed cabinet.
export function trafficPanel() {
  const c = canvas(1536, 360)
  c.fillStyle = '#0d161d'
  c.fillRect(0, 0, 1536, 360)
  c.fillStyle = '#304953'
  c.fillRect(18, 18, 1500, 324)
  c.fillStyle = '#101820'
  c.fillRect(22, 22, 1492, 316)
  c.fillStyle = '#e7ae57'
  c.beginPath()
  c.moveTo(171, 51)
  c.lineTo(306, 289)
  c.lineTo(36, 289)
  c.closePath()
  c.fill()
  c.fillStyle = '#11191e'
  c.fillRect(155, 130, 32, 78)
  c.fillRect(155, 228, 32, 29)
  c.font = '900 144px sans-serif'
  c.fillStyle = '#ffb357'
  c.fillText('한강대교 진입 통제', 355, 186, 1090)
  c.font = 'bold 63px sans-serif'
  c.fillStyle = '#f5e4c9'
  c.fillText('HANGANG BRIDGE     /     ROAD CLOSED', 359, 280, 1093)
  c.fillStyle = '#020e1c88'
  for (let y = 26; y < 338; y += 7) c.fillRect(340, y, 1142, 2)
  const plate = new T.Mesh(new T.PlaneGeometry(7.7, 1.86), new T.MeshBasicMaterial({ map: artwork(c) }))
  plate.position.set(0, 2.88, 0.263)
  return plate
}

function display() {
  const c = canvas(768, 560)
  const screen = new T.Mesh(new T.PlaneGeometry(0.689, 0.505), new T.MeshBasicMaterial({ map: artwork(c) }))
  screen.position.set(-0.236, 0.044, 0.202)
  let state = -1
  function show(open: boolean) {
    if (state === Number(open)) return
    state = Number(open)
    const mint = open ? '#f9bf5b' : '#81f5db'
    const wash = c.createLinearGradient(0, 0, 200, 531)
    wash.addColorStop(0, '#24505d')
    wash.addColorStop(1, '#07121d')
    c.fillStyle = wash
    c.fillRect(0, 0, 768, 560)
    c.fillStyle = mint
    c.font = 'bold 42px sans-serif'
    c.fillText('서울시   /   21번 차단기', 40, 70)
    c.fillRect(40, 101, 684, 4)
    for (let i = 0; i < 4; i++) c.fillRect(629 + i * 26, 69 - 9 * i, 17, 12 + 9 * i)
    c.font = '900 145px sans-serif'
    c.fillStyle = '#effefb'
    c.fillText(open ? '개방 중' : '비상 개방', 29, 287, 703)
    c.font = 'bold 53px sans-serif'
    c.fillStyle = mint
    c.fillText(open ? 'OPENING' : 'EMERGENCY RELEASE', 40, 377, 673)
    c.fillRect(40, 419, 687, 94)
    c.fillStyle = '#0d252f'
    c.font = 'bold 52px sans-serif'
    c.fillText('구조 07호    ' + (open ? '통행 승인' : '이송 요청'), 72, 482, 615)
    c.fillStyle = '#03202844'
    for (let y = 0; y < 560; y += 6) c.fillRect(0, y, 768, 1.6)
    screen.material.map!.needsUpdate = true
  }
  show(false)
  return { screen, show }
}

// Rainwater thrown clear of the six cylinder wells. One short burst
// with a fixed seed so pausing and restoring the graphics context do
// not respawn droplets or move the spray ahead of the sinking barrier.
export function slotSpray(scene: T.Scene) {
  const random = sequence(1318)
  const geometry = new T.BufferGeometry()
  const directions: number[] = []
  const seeds: number[] = []
  for (const x of [-12, -8, -4, 4, 8, 12]) {
    for (let i = 0; i < 94; i++) {
      const side = i % 3 === 0 ? -1 : 1
      const speed = random()
      seeds.push(x + random() * 0.37 - 0.19, 0.04, gateZ + side * 0.52)
      directions.push(
        (random() - 0.5) * 2.61,
        1.47 + speed * 3.6,
        (0.48 + random() * 2.51) * side,
        0.55 + random() * 0.49,
      )
    }
  }
  geometry.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  geometry.setAttribute('launch', new T.Float32BufferAttribute(directions, 4))
  const material = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec4 launch;
      varying float glint;
      uniform float clock;
      void main(){
        float t=max(.0,clock-launch.w);
        vec3 p=position+launch.xyz*t;
        p.y-=6.8*t*t;
        vec4 eye=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((12.+launch.y*3.)/max(.3,-eye.z),1.,6.);
        glint=smoothstep(.0,.12,p.y)*step(.001,t)*(.28+.06*launch.y);
      }`,
    fragmentShader: `
      varying float glint;
      void main(){
        vec2 q=gl_PointCoord-.5;
        gl_FragColor=vec4(.34,.53,.74,glint*(1.-smoothstep(.01,.25,dot(q,q))));
      }`,
  })
  const jets = new T.Points(geometry, material)
  jets.frustumCulled = false
  scene.add(jets)
  let primed = false
  return (age: number) => {
    jets.visible = !primed || (age > 0.54 && age < 1.9)
    // A single transparent warm-up on the establishing shot.
    if (jets.visible) {
      material.uniforms.clock.value = Math.min(age, 2)
      primed = true
    }
  }
}

export function controlBox(gate: T.Group, probe: T.Texture | null, stage?: StageParts) {
  const mount = new T.Group()
  mount.position.set(gateSwitch.x - 0.381, gateSwitch.y, gateSwitch.z - gateZ - 0.273)
  const body = new Batch(),
    arm = new Batch(),
    edge = new Batch()
  body.box(0, 0, 0, 1.49, 0.95, 0.31, 0xd57023, 0, true)
  body.box(0, 0, 0.165, 1.291, 0.81, 0.06, 0x172632)
  for (const s of [-1, 1]) edge.box(0.677 * s, 0, 0.202, 0.019, 0.556, 0.012, 0x77ffd8)
  arm.box(0, 0.112, 0, 0.14, 0.267, 0.078, 0xbfbbaa)
  arm.box(0, 0.245, 0, 0.283, 0.099, 0.1, 0xe94621)
  const status = display()
  const light = edge.mesh(lamps())
  const casing = body.mesh(finish())
  const pivot = new T.Group()
  pivot.position.set(0.381, 0, 0.273)
  const handle = arm.mesh(finish())
  pivot.add(handle)
  mount.add(casing, pivot, light, status.screen)
  gate.add(mount)
  const ready = model(mount, 'control', (asset) => {
    const box = asset.getObjectByName('GateBox')
    const lever = asset.getObjectByName('Throw')
    const ram = asset.getObjectByName('Hydraulic')
    if (!box || !lever || !(ram instanceof T.Mesh)) throw Error('Missing gate assembly')
    stationFinish(asset, probe)
    const metal = ram.material as T.MeshStandardMaterial
    metal.envMapIntensity = 0.36
    metal.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec3 gatePoint;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        gatePoint=position;
      `,
        )
      s.fragmentShader =
        'varying vec3 gatePoint;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
        #include <emissivemap_fragment>
        // Cool strip underneath the drip lip, warmer spill from the LCD.
        float rim=exp(-4.6*abs(gatePoint.y-.397)-1.6*abs(gatePoint.x));
        float lcd=exp(-1.96*length(gatePoint.xy+vec2(.24,-.036)));
        totalEmissiveRadiance+=diffuseColor.rgb*(vec3(.71,.78,.87)*rim+vec3(.28,.79,.70)*lcd);
      `,
        )
    }
    const posts = [-12, -8, -4, 4, 8, 12]
    const hydraulic = new T.InstancedMesh(ram.geometry, ram.material, posts.length)
    const offset = new T.Matrix4()
    posts.forEach((x, i) => hydraulic.setMatrixAt(i, offset.makeTranslation(x, 0, 0.168)))
    gate.add(hydraulic)
    mount.add(box)
    pivot.add(lever)
    const reveal = () => {
      casing.visible = handle.visible = false
    }
    if (stage) stage([box, lever, hydraulic], reveal)
    else reveal()
  })
  return {
    ready,
    update(m: Mission) {
      status.show(m.gateOpen)
      pivot.rotation.x = Math.PI * ease(m.gateAge, 0, 0.241)
      light.material.color.setScalar(m.gateOpen ? 0.27 : 1.9 + 0.55 * Math.sin(m.time * 4))
    },
  }
}
