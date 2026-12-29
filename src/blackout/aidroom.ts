import * as T from 'three'
import { model, stationFinish } from './asset'
import type { mallMaterials } from './mall-scene'
import type { Mission } from './mission'

type Uniforms = ReturnType<typeof mallMaterials>['uniforms']

// The phosphor scan runs on the instrument itself. A fixed mask keeps
// the trace and the characters sharp without a texture upload per frame.
function instrument() {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 288
  const c = canvas.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, 384, 288)
  c.fillStyle = '#003600'
  for (let i = 0; i < 20; i++) c.fillRect(20 * i, 43, 1, 229)
  for (let i = 0; i < 12; i++) c.fillRect(0, 20 * i + 43, 384, 1)
  c.strokeStyle = '#f00'
  c.lineWidth = 5
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(0, 98)
  for (let i = 0; i < 3; i++) {
    const x = 128 * i
    c.bezierCurveTo(x + 32, 97, x + 27, 83, x + 43, 98)
    c.lineTo(x + 49, 98)
    c.lineTo(x + 54, 108)
    c.lineTo(x + 63, 48)
    c.lineTo(x + 71, 131)
    c.lineTo(x + 79, 98)
    c.bezierCurveTo(x + 102, 98, x + 93, 67, x + 114, 96)
    c.lineTo(x + 128, 98)
  }
  c.stroke()
  c.beginPath()
  c.moveTo(0, 209)
  for (let i = 0; i < 4; i++) {
    const x = 96 * i
    c.bezierCurveTo(x + 19, 209, x + 14, 160, x + 32, 162)
    c.bezierCurveTo(x + 58, 166, x + 46, 214, x + 96, 209)
  }
  c.stroke()
  c.fillStyle = '#0f0'
  c.fillRect(304, 9, 48, 14)
  c.fillRect(357, 11, 5, 10)
  c.font = 'bold 22px monospace'
  c.fillText('DONGHO  04', 10, 28)
  c.fillText('ECG', 15, 68)
  c.fillText('PLETH', 15, 254)
  c.fillStyle = '#00f'
  c.font = 'bold 31px monospace'
  c.fillText('STANDBY', 123, 146)
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  return map
}

// Flush with the battery cabinet on the public side of the wall. Update
// the printed state only when a circuit or destination actually changes.
function transferDisplay(parent: T.Group) {
  const canvas = document.createElement('canvas')
  canvas.width = 612
  canvas.height = 432
  const c = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const panel = new T.Mesh(
    new T.PlaneGeometry(0.814, 0.576),
    new T.MeshBasicMaterial({ map, color: 0xd0d5cd }),
  )
  panel.position.set(3.1, 1.69, 5.3705)
  parent.add(panel)
  const print = (text: string, x: number, y: number, size: number, ink: string) => {
    c.font = 'bold ' + size + 'px "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'
    c.fillStyle = ink
    c.fillText(text, x, y)
  }
  let last = -1
  return (m: Mission) => {
    const index = m.evacArrived ? 4 : m.rescued ? 3 : m.power
    if (index === last) return
    last = index
    const chalk = '#e5e1c8',
      mint = '#8ed3b8',
      amber = '#ecaf66'
    c.fillStyle = '#111c20'
    c.fillRect(0, 0, 612, 432)
    c.fillStyle = '#9daea3'
    c.fillRect(0, 0, 612, 67)
    print('동호역   이송 현황', 24, 46, 36, '#132322')
    print('MED  04', 455, 45, 31, '#324644')
    print('환자  2명', 24, 164, 74, chalk)
    print('구조 07호', 382, 165, 44, chalk)
    const state = ['전원 복구 필요', '전원 복구 중', '개방 가능', '4번 출구로 이송 중', '셔터 앞 대기 중'][index]
    print(state, 25, 259, 57, index < 2 ? amber : mint)
    print(index < 2 ? 'DOOR LOCKED' : index === 2 ? 'READY' : 'TRANSFER   /   EXIT 04', 29, 301, 27, '#839b95')
    c.fillStyle = '#2b393a'
    c.fillRect(0, 337, 612, 95)
    for (let j = 0; j < 2; j++) {
      const live = index > j
      const x = 30 + j * 304
      const col = live ? mint : amber
      c.fillStyle = col
      c.beginPath()
      c.arc(x + 15, 382, 15, 0, 2 * Math.PI)
      c.fill()
      print((j ? 'B' : 'A') + (live ? '   연결' : '   차단'), x + 55, 401, 47, col)
    }
    map.needsUpdate = true
  }
}

export function aidroom(parent: T.Group, probe: T.Texture | null, fallback: T.Mesh, mall: Uniforms) {
  // Shared Blender coordinates. X points north, Y up and Z down the
  // bay towards the players. Keep exterior furniture visible from spawn.
  const bay = new T.Group()
  bay.position.set(-14, 0, -20)
  bay.rotation.y = Math.PI * 0.5
  const exterior = new T.Group()
  exterior.position.copy(bay.position)
  exterior.rotation.y = bay.rotation.y
  bay.visible = false
  parent.add(bay, exterior, fallback)
  let dispatch: ReturnType<typeof transferDisplay> | undefined
  const scan = { value: new T.Vector2() }
  const ready = model(bay, 'aidroom', (unit) => {
    for (const part of ['AidCart', 'PulseMonitor', 'BayCurtain', 'ServiceRail']) {
      if (!unit.getObjectByName(part)) throw Error('Incomplete shelter furnishings')
    }
    const signal = unit.getObjectByName('ShelterSignal')
    if (!signal) throw Error('Missing shelter signal')
    stationFinish(unit, probe)
    unit.traverse((o) => {
      if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
      const material = o.material
      material.envMapIntensity = 0.15
      material.customProgramCacheKey = () => 'dongho-ward'
      material.onBeforeCompile = (shader) => {
        shader.uniforms.scan = scan
        shader.uniforms.headlamp = mall.state
        shader.uniforms.look = mall.direction
        shader.uniforms.viewer = mall.eye
        shader.vertexShader =
          'varying vec3 aidAt;uniform vec2 scan;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            aidAt=position;
            // Air displaced by the door moves only the free hem. Positions
            // are in metres in the bay, the suspension rail runs along Z.
            if(position.x<-.8 && position.x>-1.16 && position.z>.92 && position.y<2.62){
              float cloth=1.-smoothstep(.28,2.62,position.y);
              float flap=sin(position.z*5.7-scan.x*2.4+sin(position.y*2.5));
              transformed.x+=cloth*flap*(.013+.03*exp(-abs(scan.x-.65)*1.6));
            }
          `,
          )
        shader.fragmentShader =
          'varying vec3 aidAt;uniform vec4 headlamp;uniform vec3 look,viewer;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `
            #include <emissivemap_fragment>
            vec3 p=aidAt;
            vec3 beam=vec3(p.z-14.,p.y,-20.-p.x)-viewer;
            float torch=headlamp.x*smoothstep(.946,.995,dot(look,normalize(beam)));
            float lamp=step(1.693,p.y)*step(p.y,1.737)*step(.081,p.z)*step(1.20,p.x)*step(p.z,.25);
            float strip=step(2.174,p.y)*step(p.y,2.212)*step(.865,p.z)*step(p.z,1.089)*step(abs(p.x+.068),.35);
            vec3 bulb=p-vec3(-.068,2.214,.982);
            bulb.x=max(0.,abs(bulb.x)-.334);
            float task=exp(-length(bulb*vec3(4.9,1.92,3.8)))*step(p.y,2.215);
            vec3 under=p-vec3(1.59,1.72,.16);
            under.x=max(0.,abs(under.x)-.46);
            float spill=exp(-length(under*vec3(4.8,2.8,4.)));
            float shade=.24+.34*smoothstep(.07,2.85,p.y)+.19*smoothstep(1.,2.5,p.z);
            if(p.x<-.81 && p.x>-1.16 && p.z>.8){
              vec3 fold=normal;
              shade*=.82+.27*abs(fold.z);
            }
            diffuseColor.rgb*=mix(shade,1.,step(4.6,p.z));
            vec3 light=vec3(1.,.41,.145)*(spill*2.85+lamp*5.3);
            light+=vec3(1.,.64,.35)*(task*2.1+strip*5.1);
            // Two slim bands traverse each smoked glass cabinet door.
            if(abs(p.z-.266)<.004 && p.y>1.81 && p.y<2.27 && p.x>.33){
              float streak=reflect(normalize(beam),vec3(1.,0.,0.)).z+.23*p.y;
              totalEmissiveRadiance+=vec3(.62,.73,.74)*(.036+.093*exp(-abs(streak-.41)*22.));
            }
            light+=vec3(.23,.44,.46)*smoothstep(.5,2.45,p.y)*exp(-abs(p.x+.96)*2.);
            light+=(.4*torch+headlamp.y*1.2)*vec3(.86,.83,.74)/(1.+dot(beam,beam)*.05);
            totalEmissiveRadiance+=diffuseColor.rgb*light;
          `,
          )
      }
    })
    const traces = instrument()
    const screen = new T.Mesh(
      new T.PlaneGeometry(0.317, 0.238),
      new T.ShaderMaterial({
        uniforms: { traces: { value: traces }, scan },
        vertexShader: `
          varying vec2 v;
          void main(){
            v=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }
        `,
        fragmentShader: `
          varying vec2 v;
          uniform sampler2D traces;
          uniform vec2 scan;
          void main(){
            vec3 mask=texture2D(traces,v).rgb;
            float age=fract(scan.x*.44-v.x);
            vec3 tint=v.y>.47?vec3(.14,.94,.62):vec3(.17,.61,1.);
            vec3 c=vec3(.013,.028,.038)+vec3(.02,.04,.052)*v.y;
            c+=tint*mask.r*(.26+2.21*exp(-age*4.2))*scan.y;
            c+=vec3(.64,.86,.79)*mask.g*(.21+.54*scan.y);
            c+=vec3(.91,.67,.28)*mask.b*(1.-scan.y);
            gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
          }
        `,
      }),
    )
    screen.material.addEventListener('dispose', () => traces.dispose())
    screen.position.set(-0.0765, 1.189, 0.876)
    bay.add(unit, screen)
    exterior.add(signal)
    dispatch = transferDisplay(exterior)
    fallback.visible = false
  })
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  return {
    ready,
    update(m: Mission, dt: number) {
      dispatch?.(m)
      // Allow the hidden room to upload as the player approaches
      // the closed door, before the close-up begins.
      bay.visible = m.rescued || (m.power === 2 && Math.abs(m.player.z + 20) < 12)
      const v = scan.value
      if (!m.rescued) v.x = 0
      else if (!motion.matches) v.x += dt
      v.y = 1 - T.MathUtils.smoothstep(m.evacDistance, 0.02, 0.8)
    },
  }
}
