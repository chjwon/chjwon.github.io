import * as T from 'three'
import type { PowerUniforms } from './station-lighting'
import { paths } from './blackout'

// Pack a brushed face, the cut-through glyph and contact shadow into
// separate channels. The dim stamped lettering stays even with no power.
function stamping() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const c = canvas.getContext('2d')!
  c.fillStyle = 'black'
  c.fillRect(0, 0, 1024, 256)
  let seed = 7
  function random() {
    return (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  for (let lane = 0; lane < 4; lane++) {
    c.save()
    c.translate(128 + lane * 256, 128)
    function trim(w: number, h: number, fill: string, r = 6) {
      c.fillStyle = fill
      c.beginPath()
      c.roundRect(-w, -h, w * 2, h * 2, r)
      c.fill()
    }
    trim(77, 91, '#140000', 12)
    trim(74, 88, '#b90000', 10)
    trim(71, 85, '#540000', 9)
    trim(60, 74, '#0b0000')
    trim(56, 70, '#280000')
    for (const x of [-65, 65])
      for (const y of [-78, 78]) {
        c.fillStyle = '#180000'
        c.beginPath()
        c.arc(x, y, 5, 0, 7)
        c.fill()
        c.fillStyle = '#ad0000'
        c.fillRect(x - 3, y - 2, 6, 4)
        c.fillStyle = '#480000'
        c.fillRect(x - 3, y - 1, 6, 1)
      }
    c.fillStyle = '#80ff00'
    c.beginPath()
    c.moveTo(-46, -13)
    c.lineTo(0, -60)
    c.lineTo(46, -13)
    c.lineTo(24, -13)
    c.lineTo(0, -36)
    c.lineTo(-24, -13)
    c.fill()
    c.font = '900 80px Arial, sans-serif'
    c.textAlign = 'center'
    c.fillText('ABC7'[lane], 0, 55)
    for (const x of [-47, 44]) for (let y = 0; y < 50; y += 8) c.fillRect(x, y, 3, 4)
    c.globalAlpha = 0.3
    c.fillStyle = '#090000'
    for (let i = 0; i < 1150; i++)
      c.fillRect((random() - 0.5) * 144, (random() - 0.5) * 170, random() ** 4 * 21, random() * 2)
    c.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

export function createGuide(scene: T.Scene, grid: PowerUniforms) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    lane: number[] = []
  paths.forEach((path, id) => {
    for (let j = 0; j < path.length - 1; j++) {
      const [x, z] = path[j],
        [u, v] = path[j + 1]
      const r = Math.atan2(u - x, z - v)
      const c = Math.cos(r),
        s = Math.sin(r)
      const n = position.length / 3
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        position.push(x + (a * c + b * s) * 0.62, 0.004, z + (a * s - b * c) * 0.62)
        uv.push(a, b)
        lane.push(id)
      }
      index.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
  })
  const g = new T.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('lane', new T.Float32BufferAttribute(lane, 1))
  const pick = { value: -1 }
  const stamps = stamping()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: { stamps: { value: stamps }, pick, circuit: grid.circuit },
    vertexShader: `
      attribute float lane;
      uniform float pick;
      varying vec4 f;
      varying float visibility;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        f=vec4(uv,lane,1.-step(.1,abs(lane-pick)));
        visibility=1.-smoothstep(11.,19.,length(p.xyz));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D stamps;
      uniform vec4 circuit;
      varying vec4 f;
      varying float visibility;
      void main(){
        vec2 ink=texture2D(stamps,vec2((f.z+.5+f.x*.49)*.25,.5+f.y*.49)).rg;
        vec2 d=abs(f.xy)-vec2(.56,.67);
        float e=length(max(vec2(.0),d))+min(max(d.x,d.y),0.);
        float mask=1.-smoothstep(.008,.058,e);
        float on=f.w;
        float live=max(1.-smoothstep(.18,.33,circuit.x),max(smoothstep(0.,.75,circuit.y),smoothstep(0.,.75,circuit.z)));
        float standby=smoothstep(.52,.75,circuit.x);
        vec3 zinc=vec3(.22,.28,.34)*(.07*standby+.73*live);
        vec3 lamp=f.z>2.5?vec3(.18,1.7,1.27):vec3(1.81,.84,.14);
        vec3 face=zinc*ink.x+ink.y*(zinc*1.36+on*lamp);
        float spill=exp(-max(e,0.)*8.)*(1.-smoothstep(.15,.28,e));
        gl_FragColor=vec4(mix(lamp*.095,face,mask),min(1.,mask+spill*(.075+.41*on))*visibility);
        #include <colorspace_fragment>
      }`,
  })
  material.addEventListener('dispose', () => stamps.dispose())
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Haejin / service guides'
  scene.add(mesh)
  return (active: number) => {
    pick.value = active
  }
}
