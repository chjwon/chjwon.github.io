import * as T from 'three'
import { Art } from './cinema-art'
import { total } from './levels'

const { PI, sin, cos } = Math
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

export function starPosition(stage: number, gate = 25) {
  // Keep the child's window beyond the far end of the longest passage.
  const home = stage >= 9 ? v(6, 6, -23) : stage >= 7 ? v(8, 6, -24) : v(11, 6, -25)
  home.z -= gate - 25
  return home
}

// A single sunrise across the campaign, interrupted by the moon in room 16.
export function daylight(level: number) {
  if (level === 0) return 1
  if (level === 16) return 0
  return 0.16 + (0.84 * level) / total
}

export function configureSky(scene: T.Scene, stage: number, layer: number, level = stage) {
  const tint =
    layer === 2
      ? new T.Color(0xd3d8d9)
      : layer === 1
        ? new T.Color(0xf8dcbc)
        : new T.Color(0x344d77).lerp(new T.Color(stage === 10 ? 0xf9d7bf : 0x96b3c4), daylight(level))
  scene.background = tint
  scene.fog = new T.FogExp2(tint, layer ? 0.021 : 0.012)
}

// The sky and the bay share one horizon. Draw the shell behind opaque geometry
// so only visible sky fragments pay for procedural clouds and ripples.
const noise = `
  float hash21(vec2 p) {
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
  }
  float field(vec2 p) {
    vec2 a=floor(p), b=fract(p);
    b=b*b*(3.-2.*b);
    return mix(mix(hash21(a),hash21(a+vec2(1.,0.)),b.x),
               mix(hash21(a+vec2(0.,1.)),hash21(a+1.),b.x),b.y);
  }
`
const palette = `
  uniform float layer;
  uniform float light;
  uniform vec3 sun;
  vec3 paper(vec3 c) {
    vec3 moon=min(c,vec3(1.))*vec3(.45,.58,.76);
    moon+=vec3(.49,.40,.27)*smoothstep(.82,1.,c.g);
    c=mix(moon,c,light);
    if(layer<.5) return c;
    float tone=dot(c,vec3(.28,.56,.16));
    if(layer<1.5) return mix(c*.82+vec3(.14,.13,.11),vec3(1.,.92,.78),.16);
    return mix(vec3(.25,.36,.44),vec3(.95,.93,.88),min(1.,.22+tone*.92));
  }
  vec3 haze(vec3 dir) {
    float scatter=exp(-2.62*length(dir-sun));
    vec3 dawn=mix(vec3(.32,.48,.62),vec3(1.32,.91,.69),scatter);
    return mix(dawn,vec3(.06,.15,.26),smoothstep(.02,.91,dir.y)*.93);
  }
`
const display = `
  gl_FragColor=sRGBTransferEOTF(vec4(clamp(c,0.,1.),1.));
  #include <colorspace_fragment>
`

function makeSky(uniforms: SkyUniforms) {
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 24, 12),
    new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 ray;
      void main() {
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position.z=gl_Position.w*.999999;
      }
    `,
      fragmentShader: `
      varying vec3 ray;
      uniform float time;
      ${noise}
      ${palette}
      void main(){
        vec3 d=normalize(ray);
        float r=length(d-sun);
        vec3 c=haze(d);
        float h=max(0.,d.y);
        vec2 p=d.xz/(h+.12)*vec2(2.,4.)+time*.004;
        float density=.54*field(p)+.29*field(2.2*p+7.)+.17*field(5.7*p);
        float cloud=smoothstep(.34,.73,density)*smoothstep(.012,.17,h);
        c=mix(c,vec3(.94,.79,.71),.22*exp(-h*7.));
        c=mix(c,mix(vec3(.21,.34,.49),vec3(1.,.71,.59),exp(-3.*r)),cloud*.66);
        c+=mix(.25,1.,light)*(vec3(.55,.35,.19)*exp(-11.*r)+vec3(.28,.27,.36)*exp(-43.*r));
        float glint=exp(-abs(d.y-sun.y)*87.-abs(d.x-sun.x)*4.)*max(0.,-d.z);
        c+=vec3(1.,.82,.63)*glint*.26;
        c=mix(c,mix(vec3(1.),vec3(1.,.995,.89),light),1.-smoothstep(.037,.0388,r));
        vec2 dome=d.xy*280.;
        float star=hash21(floor(dome));
        c+=.62*(1.-light)*smoothstep(.996,1.,star)*smoothstep(.08,.37,h)
              *(1.-smoothstep(.03,.43,length(fract(dome)-.5)));
        // Banked silhouettes. Keep a notch in the ridgeline under the sun.
        float a=atan(d.x,-d.z);
        for(int k=0;k<3;k++) {
          float s=float(k);
          float ridge=.013-s*.019+(.03+.05*abs(sin(a*3.)))
            *(field(vec2(a*12.,s))+.35*field(vec2(a*45.,s))+.08*field(vec2(a*156.,s)));
          vec3 rock=mix(vec3(.31,.43,.55),vec3(.93,.60,.49),exp(-r*2.1));
          c=mix(c,mix(c,rock,.36+.15*s),1.-smoothstep(ridge,ridge+.0016,d.y));
        }
        if(d.y<-.012){
          vec2 water=cameraPosition.xz+d.xz*(cameraPosition.y+16.)/-d.y;
          vec2 w=water*vec2(.65,4.);
          float ripples=field(w+vec2(.6,.2)*time)+.48*field(w*2.5-time*.47);
          ripples=mix(.72,ripples,smoothstep(.08,.26,-d.y));
          float stripe=abs(d.x-sun.x+(.72-ripples)*.12);
          float sunPath=exp(-12.*stripe)*smoothstep(0.,.55,-d.z);
          vec3 sea=mix(vec3(.08,.22,.31),vec3(.57,.72,.8),.32*ripples+.49*exp(4.*d.y));
          sea+=vec3(1.,.49,.22)*sunPath*(.21+.78*smoothstep(.67,1.14,ripples));
          c=mix(c,sea,smoothstep(.024,.15,-d.y));
        }
        c=paper(c)+(hash21(gl_FragCoord.xy)-.5)*.016;
        ${display}
      }
    `,
    }),
  )
  dome.renderOrder = 20
  dome.frustumCulled = false
  return dome
}

type SkyUniforms = {
  sun: { value: T.Vector3 }
  layer: { value: number }
  time: { value: number }
  light: { value: number }
}

// Each instance has metric dimensions. A whole facade fits in one box and
// its lit rooms, mullions and edge shadows stay put when a block folds.
function architecture(uniforms: SkyUniforms) {
  return new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute float kind;
      varying vec3 paint,world,n;
      varying vec2 metric, span;
      varying float typeId,seed;
      void main(){
        mat4 m=modelMatrix*instanceMatrix;
        world=(m*vec4(position,1.)).xyz;
        n=normalize(mat3(m)*normal);
        span=vec2(abs(normal.x)>.5?length(m[2].xyz):length(m[0].xyz),
                  abs(normal.y)>.5?length(m[2].xyz):length(m[1].xyz));
        metric=uv*span;
        typeId=abs(normal.y)>.5?0.:kind;
        seed=float(gl_InstanceID);
        paint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader: `
      varying vec3 paint,world,n;
      varying vec2 metric, span;
      varying float typeId,seed;
      ${noise}
      ${palette}
      void main(){
        vec3 eye=world-cameraPosition;
        float dist=length(eye);
        vec3 d=eye/dist;
        float shade=.42+.23*n.y+.22*dot(n,vec3(-.72,.2,-.4));
        vec3 c=paint*shade;
        float edge=0.;
        vec2 aa=max(fwidth(metric),vec2(.001));
        vec2 outer=min(metric,span-metric);
        float contour=min(outer.x/aa.x,outer.y/aa.y);
        if(typeId>.5) {
          vec2 grid=floor(span/vec2(typeId>1.5?2.8:2.35,2.92)+.5);
          vec2 uv=metric/span*max(vec2(1.),grid);
          vec2 cell=floor(uv), local=fract(uv);
          float odd=hash21(cell+vec2(seed,0.));
          vec2 q=abs(local-.5);
          vec2 delta=(vec2(typeId>1.5?.37:.315,.245)-q)*span/max(grid,vec2(1.));
          float inset=min(delta.x/aa.x,delta.y/aa.y);
          float pane=smoothstep(-.3,1.,inset);
          float slit=smoothstep(.013,.029,q.x);
          float joint=smoothstep(.015,.035,local.y);
          c*=.74+.26*smoothstep(0.,.23,outer.y);
          c*=1.-.32*exp(-max(0.,-delta.y)*3.)*step(0.,delta.x)*step(.5,local.y);
          c*=.79+.21*joint;
          // These streaks and the shallow shadow below each eave are only
          // resolved in the foreground. Distant blocks simplify into haze.
          if(dist<61.){
            float drip=field(metric*vec2(14.,.46));
            float plaster=hash21(floor(metric*32.));
            c*=.88+.14*drip+.10*plaster;
            c*=1.-.47*exp(-8.*(1.-local.y));
            c*=.77+.23*smoothstep(.0,.097,abs(min(delta.x,delta.y)));
          }
          vec3 glass=vec3(.071,.164,.239)*(.6+odd*.55+.20*local.y);
          if(odd>.76) {
            glass=mix(vec3(.93,.49,.22),vec3(1.,.88,.60),smoothstep(.76,1.,odd));
            glass*=.68+.32*local.y;
          } else if (odd<.09) glass=vec3(.53,.80,.9)*(.73+.23*local.y);
          if(typeId>1.5 && local.y>.69) glass*=.52;
          if(dist<53.) {
            glass*=.73+.36*smoothstep(.0,.33,delta.y);
            float drapes=smoothstep(.13,.31,q.x)*smoothstep(.13,.26,odd);
            glass*=1.-drapes*(.28+.21*sin(66.*local.x));
            glass+=vec3(.052,.092,.14)*smoothstep(.4,.57,local.y)*(1.-step(.76,odd));
            if(odd>.76) c+=vec3(.13,.06,.015)*exp(-2.1*length(min(delta,0.)));
          }
          c=mix(c,glass*(.24+.76*slit),pane);
          c+=vec3(.106,.12,.12)*smoothstep(.015,.035,q.x)*pane*(1.-step(.04,odd));
          edge=1.-smoothstep(.4,1.25,abs(inset));
        }
        // Glowing lights bypass face shading. The outer side of towers
        // catches the last cool skylight above the denser sea fog.
        if(typeId<.5 && paint.r>.80) c=paint;
        float sunward=max(0.,dot(n,sun));
        // A narrow sunlit return separates the silhouettes of folded blocks.
        float facing=distance(d,sun);
        float rim=(1.-smoothstep(0.,2.5,contour))*exp(-1.9*facing);
        c+=vec3(1.,.74,.48)*(.39*sunward*exp(-1.2*facing)+.68*rim);
        c*=.77+.23*smoothstep(-12.,6.,world.y);
        float depth=dist*.0125+max(-world.y-5.,0.)*.035+.15*smoothstep(59.,98.,dist);
        float veil=min(.98,1.-exp(-depth*depth));
        c=paper(mix(c,haze(d),veil));
        if(layer>.5) {
          float line=1.-smoothstep(.44,1.14,contour);
          if(layer>1.5){
            float hatch=step(.87,fract((gl_FragCoord.x+gl_FragCoord.y)*.18));
            c=mix(c,vec3(.11,.20,.29),.63*max(edge,line)+hatch*.13);
          } else {
            c+=.064*step(metric.x/span.x,metric.y/span.y);
            c+=line*.09;
          }
        }
        c+=.18*mix(vec3(.55,.79,1.),vec3(1.,.63,.35),light)*exp(-distance(d,sun)*8.);
        ${display}
      }
    `,
  })
}

type Piece = { m: T.Matrix4; color: number; kind: number }

// A collection of boxes under one articulated pivot.
function block(parent: T.Group, material: T.ShaderMaterial) {
  const pieces: Piece[] = []
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    depth: number,
    color: number,
    kind = 0,
    tilt = 0,
    yaw = 0,
    roll = 0,
  ) => {
    const m = new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, yaw, roll, 'YXZ'))
    m.scale(v(w, h, depth)).setPosition(x, y, z)
    pieces.push({ m, color, kind })
  }
  function finish() {
    if (!pieces.length) return
    const geo = new T.BoxGeometry()
    const instances = new T.InstancedMesh(geo, material, pieces.length)
    const kinds = new Float32Array(pieces.length)
    pieces.forEach(({ m, color, kind }, i) => {
      instances.setMatrixAt(i, m)
      instances.setColorAt(i, new T.Color(color).convertLinearToSRGB())
      kinds[i] = kind
    })
    geo.setAttribute('kind', new T.InstancedBufferAttribute(kinds, 1))
    parent.add(instances)
  }
  return { box, finish }
}
type Box = ReturnType<typeof block>['box']

function sequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

function panel(
  parent: T.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  additive = false,
) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = Math.max(96, Math.round((512 * h) / w))
  paint(canvas.getContext('2d')!, canvas.width, canvas.height)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mesh = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
    }),
  )
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function halo(c: CanvasRenderingContext2D, w: number, h: number) {
  c.scale(w, h)
  const light = c.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, 0.5)
  light.addColorStop(0, '#ffd986a3')
  light.addColorStop(0.18, '#ff933960')
  light.addColorStop(0.33, '#ff602829')
  light.addColorStop(1, '#e4391a00')
  c.fillStyle = light
  c.fillRect(0, 0, 1, 1)
}

function starRoom(parent: T.Group, material: T.ShaderMaterial, home: T.Vector3) {
  const room = new T.Group()
  room.position.copy(home)
  room.rotation.y = -0.27
  parent.add(room)
  const { box, finish } = block(room, material)
  // A rooftop extension on an older four-storey house. The window and
  // folded whale match the uncluttered shapes in the undelivered postcard.
  box(0, -12, -4.1, 8.8, 19, 8, 0xaa8b7e, 1)
  box(0, -2.57, -4, 9.15, 0.28, 8.33, 0x495364)
  box(0.26, -0.1, -3.3, 8.25, 4.7, 6.41, 0xbcb7ad)
  box(-0.6, 2.23, -3.3, 7.06, 0.25, 7.64, 0x944939, 0, 0, 0, 0.107)
  box(3.61, 2.37, -3.3, 2.13, 0.25, 7.64, 0x803836, 0, 0, 0, -0.238)
  box(2.5, 2.65, -3.3, 0.18, 0.13, 7.61, 0xe5905e)
  box(-0.6, 2.115, 0.53, 7.05, 0.15, 0.18, 0x343344, 0, 0, 0, 0.107)
  box(3.6, 2.25, 0.53, 2.13, 0.15, 0.18, 0x343344, 0, 0, 0, -0.238)
  for (let i = 0; i < 13; i++) box(-3.83 + i * 0.43, 2.02 + 0.046 * i, -3.32, 0.055, 0.067, 7.63, 0x793c32)
  box(0, -0.13, -0.035, 5.57, 3.43, 0.2, 0x493943)
  box(0, -1.8, 0.11, 5.86, 0.17, 0.46, 0x303646)
  box(0, 1.51, 0.11, 5.82, 0.15, 0.38, 0x333643)
  // Warm frosted panes, fabric, a paper star and the silhouette of a desk.
  panel(room, 0, -0.12, 0.072, 5.32, 3.05, (c, w, h) => {
    const inner = c.createRadialGradient(190, 119, 4, 190, 147, 331)
    inner.addColorStop(0, '#ffed94')
    inner.addColorStop(0.5, '#ffab42')
    inner.addColorStop(0.88, '#dc5826')
    inner.addColorStop(1, '#9b3821')
    c.fillStyle = inner
    c.fillRect(0, 0, w, h)
    for (let j = 0; j < 34; j++) {
      c.fillStyle = j % 2 ? '#fff1c12e' : '#c14c2019'
      c.fillRect(j * 15, 0, 7, h)
    }
    c.fillStyle = '#78362284'
    for (const [i, size] of [28, 56, 42, 60, 80, 56, 66, 49, 28, 54].entries())
      c.fillRect(w - 13 * i - 9, h - size, 11, size)
    c.fillStyle = '#6b322599'
    c.fillRect(18, h - 54, 136, 12)
    c.fillRect(49, h - 50, 10, 50)
    c.fillRect(34, h - 76, 30, 22)
    for (const k of [0, 1]) {
      c.save()
      if (k) {
        c.translate(w, 0)
        c.scale(-1, 1)
      }
      c.fillStyle = '#b34822a4'
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(92, 0)
      c.bezierCurveTo(102, 62, 4, 152, 61, h)
      c.lineTo(0, h)
      c.fill()
      c.restore()
    }
    c.shadowColor = '#fff3a7'
    c.shadowBlur = 22
    c.fillStyle = '#fffde2'
    c.beginPath()
    for (let j = 0; j < 10; j++) {
      const a = j * 0.2 * PI,
        r = j % 2 ? 32 : 78
      c.lineTo(201 + r * sin(a), 131 - r * cos(a))
    }
    c.closePath()
    c.fill()
    c.fill()
  })
  for (const x of [-1.49, 0.4, 2.03]) box(x, -0.12, 0.13, 0.078, 3.15, 0.1, 0x493645)
  box(0, 1.01, 0.14, 5.5, 0.089, 0.13, 0x493645)
  const whale = panel(room, 1.27, 0.12, 0.23, 1.31, 1.91, (c, w, h) => {
    c.fillStyle = '#713c38'
    c.fillRect(w * 0.47, 0, 4, h * 0.71)
    new Art(c, true, 0, true).whale(0.47 * w, 0.66 * h, w / 127, true)
  })
  const glow = panel(room, -0.45, 0, 0.48, 11, 8, halo, true)
  for (let i = 0; i < 5; i++) {
    // Concrete ledges, railed terraces and overhanging utility boxes.
    const y = -2.35 - i * 3.86
    box(0, y, -3.66, 9.32, 0.18, 9.56, 0x797577)
    box(0.08, y + 0.62, 1.05, 9.21, 0.052, 0.046, 0x293244)
    box(0.08, y + 0.98, 1.05, 9.21, 0.07, 0.068, 0x293244)
    for (let k = 0; k <= 24; k++) box(-4.51 + k * 0.38, y + 0.49, 1.05, 0.032, 0.97, 0.049, 0x293244)
    if (i === 0) continue
    box(-3, y + 0.55, 0.33, 1.17, 0.75, 0.66, 0xbcbebd)
    for (let j = 0; j < 5; j++) box(-3, y + 0.32 + j * 0.1, 0.68, 1, 0.046, 0.043, 0x293244)
    box(2.36, y + 2.95, 0.27, 2.55, 0.13, 1.1, 0x377580, 0, 0.23)
  }
  for (const x of [-4.1, 3.89]) {
    box(x, -11, 0.1, 0.112, 17, 0.1, 0x222e40)
    for (let i = 0; i < 6; i++) box(x, -3 - i * 2.9, 0.14, 0.17, 0.12, 0.12, 0xd58c63)
  }
  panel(room, 3.52, 0.21, 0.12, 1.25, 1.04, (c, w, h) => {
    c.fillStyle = '#193865'
    c.fillRect(0, 0, w, h)
    c.strokeStyle = '#ffefbf'
    c.lineWidth = 11
    c.strokeRect(15, 15, w - 30, h - 30)
    c.fillStyle = '#ffefbf'
    c.textAlign = 'center'
    c.font = 'bold 91px sans-serif'
    c.fillText('수평동', w / 2, 126)
    c.font = 'bold 258px sans-serif'
    c.fillText('17', w / 2, h - 46)
  })
  box(3.02, 3.5, -4.4, 1.34, 4.25, 1.11, 0x804636)
  box(3.02, 5.58, -4.4, 1.55, 0.23, 1.43, 0x48363e)
  // A TV aerial and planters on the child's balcony.
  box(-2.31, 3.78, -0.89, 0.068, 4.25, 0.068, 0x243348)
  box(-2.31, 5.37, -0.89, 2.9, 0.06, 0.053, 0x253142, 0, 0, -0.52)
  for (let i = 0; i < 6; i++)
    box(-3.41 + i * 0.44, 5.38, -1.52 + i * 0.25, 0.036, 0.052, 0.69 + i * 0.22, 0x243046, 0, 0, -0.52)
  const rand = sequence(110)
  for (const x of [-3.22, -2.57, 2.66, 3.57]) {
    const pot = 0.32 + rand() * 0.24
    box(x, -2.04, 0.62, pot, 0.38, pot, 0x6f342b)
    box(x, -1.86, 0.62, pot + 0.05, 0.096, pot + 0.05, 0xce7442)
    const size = 0.29 + rand() * 0.6
    for (let j = 0; j < 16; j++) {
      const angle = rand() * 2 - 1,
        height = size * (0.45 + 0.5 * rand())
      box(
        x - sin(angle) * height * 0.49,
        -1.82 + cos(angle) * height * 0.49,
        0.48 + rand() * 0.3,
        0.09,
        height,
        0.065,
        rand() > 0.5 ? 0x37634a : 0x5f8861,
        0,
        0.15,
        rand(),
        angle,
      )
    }
  }
  finish()
  return (time: number) => {
    whale.rotation.z = 0.068 * sin(1.2 * time)
    glow.material.opacity = 0.52 + 0.1 * sin(2.2 * time)
  }
}

const walls = [0x9f8c80, 0x456786, 0x788b9a, 0xc7baab, 0x88a1aa, 0x914f41, 0x667889, 0x667889, 0x587673]
const roofs = [0x305567, 0x2c6d70, 0x833d39, 0x35515e, 0x32374f, 0x526274]
function district(parent: T.Group, material: T.ShaderMaterial, seed: number) {
  const { box, finish } = block(parent, material)
  const rand = sequence(seed)
  const pick = (colors: number[]) => colors[Math.floor(colors.length * rand())]
  const iron = 0x273747
  function tower(x: number, y: number, z: number, w: number, h: number, depth: number, near = false) {
    const top = y + h,
      glass = rand() > 0.57,
      roof = pick(roofs)
    box(x, y + h / 2, z, w, h, depth, pick(walls), glass ? 2 : 1)
    box(x, top, z, w + 0.36, 0.32, depth + 0.35, roof)
    box(x - w * 0.17, top + 0.77, z - depth * 0.21, w * 0.44, 1.35, depth * 0.38, pick(walls))
    const mast = 1 + rand() * 4
    box(x - w * 0.28, top + 1.21 + mast * 0.5, z - depth * 0.25, 0.078, mast, 0.074, iron)
    if (rand() < 0.52) box(x - w * 0.28, top + 1.24 + mast, z - depth * 0.25, 0.18, 0.17, 0.18, 0xff5234)
    if (!near) return
    const front = z + depth * 0.5,
      trim = pick(walls)
    box(x, top + 0.34, front - 0.05, w, 0.72, 0.17, trim)
    box(x - w * 0.5, top + 0.34, z, 0.17, 0.72, depth, trim)
    box(x + w * 0.5, top + 0.34, z, 0.17, 0.72, depth, trim)
    // Corrugated canopies, bay windows, conduits, raised roof tanks.
    box(x - w * 0.18, top + 1.49, z - depth * 0.2, w * 0.56, 0.19, depth * 0.49, roof)
    box(x + w * 0.21, top + 0.86, z - depth * 0.12, 1.34, 1.67, 1.45, 0x397786)
    box(x + w * 0.21, top + 1.72, z - depth * 0.12, 1.48, 0.18, 1.58, 0x284762)
    const levels = Math.max(1, Math.floor(h / 2.92 + 0.5)),
      cell = h / levels
    for (let i = 1; i <= levels; i++) {
      const base = top - i * cell
      box(x, base + 0.01, front + 0.19, w + 0.11, 0.15, 0.67, 0x545c65)
      for (const s of [-1, 1]) box(x + s * w * 0.5, base + 0.01, z, 0.32, 0.12, depth, 0x51606f)
      if (rand() < 0.66) {
        box(x - w * 0.17, base + cell * 0.82, front + 0.37, w * 0.54, 0.085, 0.98, roof, 0, 0.27)
        box(x - w * 0.17, base + 0.76, front + 0.48, w * 0.53, 0.071, 0.05, iron)
        for (let j = 0; j < 6; j++)
          box(x - w * (0.43 - j * 0.103), base + 0.4, front + 0.48, 0.045, 0.78, 0.045, iron)
      }
      if (rand() < 0.48) {
        const x0 = x + w * 0.32
        box(x0, base + 0.62, front + 0.25, 1.11, 0.78, 0.61, 0xb5bab6)
        for (let k = 0; k < 4; k++) box(x0, base + 0.39 + k * 0.14, front + 0.56, 0.89, 0.05, 0.022, iron)
      }
    }
    for (const sx of [-1, 1]) {
      box(x + sx * w * 0.46, top - h * 0.5, front + 0.07, 0.096, h, 0.09, iron)
      box(x + sx * (w * 0.5 + 0.02), top - h * 0.5, z + depth * 0.35, 0.09, h, 0.09, iron)
    }
  }
  return { box, tower, finish, rand }
}

function waterfront(
  builder: ReturnType<typeof district>,
  home: T.Vector3,
  detail: boolean,
  level: number,
  roofLift: boolean,
) {
  const { tower, box, rand } = builder
  const relief = level === 0 ? 0 : sin(level * 1.6)
  // Four depths of buildings on each lip of the flooded neighbourhood.
  for (const side of [-1, 1]) {
    for (let z = -12; z <= 21; z += 8.7) {
      // The lift and its dead-end sidings cross this inlet at street height.
      if (roofLift && z > 0) continue
      const peak = (side > 0 ? 1.3 : 6.1) + relief * 6 * side
      tower(side * (16 + rand() * 3), -16, z, 7 + rand(), 16 + peak + rand() * 3.7, 7.7, detail)
    }
    for (let z = -35; z <= 25; z += 10.4) {
      tower(side * (27 + rand() * 4), -16, z, 10.2, 24 + rand() * 10, 9.3)
    }
    for (let j = 0; j < 5; j++) {
      const x = home.x + side * (8.25 + j * 7.45)
      if (side < 0 && j < 2) continue
      tower(x, -16, home.z - 5 - rand() * 5, 6.8, 13.5 + rand() * 8, 8.4, detail)
    }
    for (let i = 0; i < 6; i++) {
      const x = side * ((side > 0 && home.z < -35 ? 21 : 14) + i * 9.6)
      tower(x, -16, -53 + rand() * 5, 8.3, 18 + rand() * 11, 11, detail && i === 0)
      tower(x, -16, 44 + rand() * 4, 8.9, 12 + rand() * 18, 12)
    }
    for (let i = 0; i < 10; i++) {
      const z = -66 + 12 * i
      tower(side * (44 + rand() * 5), -16, z, 10 + rand() * 6, 20 + rand() * 28, 10)
    }
    // A low causeway cuts across the inlet with light on the waterline.
    for (let i = 0; i < 17; i++) {
      const x = side * (2.6 + i * 5.2)
      box(x, -13, -64, 0.62, 6, 0.66, 0x445263)
      box(x, -9.95, -64, 5.28, 0.76, 3.4, 0x4f6274)
      box(x, -8.77, -62.9, 0.088, 2.2, 0.09, 0x22374c)
      box(x, -7.65, -62.9, 0.24, 0.19, 0.22, 0xffb24b)
    }
  }
  for (let i = 0; i < 24; i++) {
    const x = (i - 11.5) * 9.1
    const farH = 8 + rand() * 9 + Math.min(1, Math.abs(x - 7) * 0.029) * rand() * 18
    tower(x, -16, -92 - rand() * 8, 7 + 2 * rand(), farH, 11)
    if (detail)
      tower(
        x,
        -16,
        -118 - rand() * 3,
        9.1,
        8 + rand() * 12 + Math.min(1, Math.abs(x - 5) * 0.023) * rand() * 14,
        9.3,
      )
  }
  // Two floating stair-step streets continue around the back of the level.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      tower(side * (4.1 + i * 8.3), -16, 27, 7.3, 13 + rand() * 8, 6.8, i < 2 && detail)
      tower(side * (4.6 + i * 9.4), -16, 67, 8.75, 28 + rand() * 16, 10)
    }
  }
  tower(-12.48, -16, -25, 7.27, 21 + relief * 6, 8.5, true)
  tower(-21, -16, -24, 8, 26 - relief * 8, 9, true)
  tower(home.x + 8.81, -16, home.z + 3, 7.84, 21 - relief * 6, 8.27, true)
  // Fire escape linking the letter's destination to the descending roofs.
  for (let i = 0; i < 34; i++) {
    const x = home.x + 5.1 + i * 0.24,
      y = home.y - 1.97 - i * 0.21
    box(x, y, home.z + 3.9, 0.32, 0.095, 1.68, 0x735c50)
    if (i % 2 === 0) box(x, y + 0.49, home.z + 4.66, 0.03, 1.06, 0.03, 0x2b3944)
  }
  box(home.x + 9.05, home.y - 4.37, home.z + 4.66, 10.8, 0.059, 0.061, 0x2b3944, 0, 0, 0, -0.719)
}

// Far terraces are built in their own coordinate system. The pivot stays
// well beyond the play area even at the midpoint of a moving street.
function foldedBlocks(parent: T.Group, material: T.ShaderMaterial, level: number, detail: boolean) {
  const pivots: Array<(fold: number) => void> = []
  const avenue = (side: number, x: number, y: number, z: number, angle: number, travel: number, count: number) => {
    const pivot = new T.Group()
    pivot.position.set(x, y, z)
    parent.add(pivot)
    const { tower, box, finish, rand } = district(pivot, material, 832 + level * 31 + Math.round(z + angle * 10))
    const width = count * 8
    box(0, 0, 0, width, 0.94, 15.83, 0x425469)
    box(0, 0.47, 5.79, width, 0.11, 4.4, 0x505969)
    box(0, 0.55, 7.82, width, 0.106, 0.2, 0xd07053)
    for (let j = 0; j < count; j++) {
      const along = (j - (count - 1) / 2) * 8
      tower(along, 0.4, -1.3, 6.58 + rand(), 7 + rand() * 9, 7 + rand() * 1.75)
      box(along, 2.24, 6.69, 0.12, 3.45, 0.09, 0x2c394b)
      box(along, 3.97, 6.36, 0.16, 0.1, 0.86, 0xffbc66)
      box(along, 0.56, 5.52, 3, 0.08, 0.16, 0xb1aa98)
    }
    finish()
    pivots.push((t) => {
      pivot.rotation.z = angle + side * travel * t
    })
    pivot.rotation.y = 0.16 * side
  }
  // Offset the aerial streets to form a widening channel around the dawn.
  const shift = sin(level * 2.64)
  avenue(1, 24 + shift * 19, 39 + Math.abs(shift) * 4, -58, PI + 0.25 - 0.52 * shift, 0.23, 11)
  avenue(-1, -31 + shift * 9, 43 + Math.abs(shift) * 5, -75, PI - 0.15 - 0.54 * shift, 0.28, 9)
  avenue(1, 47, 15, -45, PI * 0.47 - 0.44 * shift, 0.31, 6)
  avenue(-1, -48, 18, -60, -PI * 0.42 - 0.31 * shift, 0.22, 6)
  avenue(-1, -26, 39, 10, PI + 0.31, 0.21, 8)
  if (detail) {
    avenue(1, 34, 39, 12, PI - 0.27, 0.24, 7)
    avenue(1, 7, 36, 51, PI - 0.09, 0.24, 9)
    avenue(-1, -9, 57, -103, PI - 0.13, 0.18, 12)
  }
  return (t: number) => {
    for (const move of pivots) move(t)
  }
}

function lines(parent: T.Group, box: Box, rise: number) {
  const wire: number[] = []
  function line(a: T.Vector3, b: T.Vector3, dip: number) {
    const sample = (t: number) =>
      v()
        .lerpVectors(a, b, t)
        .add(v(0, -4 * t * (1 - t) * dip, 0))
    for (let j = 0; j < 28; j++) wire.push(...sample(j / 28).toArray(), ...sample((j + 1) / 28).toArray())
  }
  function pole(x: number, y: number, z: number) {
    box(x, (y - 16) / 2, z, 0.29, y + 16, 0.29, 0x354558)
    box(x - 0.3, y - 2.46, z, 1.42, 1.64, 0.79, 0x47536a)
    box(x - 0.3, y - 1.61, z, 1.62, 0.15, 0.95, 0x172840)
    for (let j = 0; j < 7; j++) box(x - 0.31, y - 3.07 + j * 0.18, z + 0.42, 1.28, 0.051, 0.03, 0x243144)
    for (let j = 0; j < 3; j++) {
      box(x, y - j * 0.49, z, 2.12, 0.086, 0.12, 0x203043)
      for (const s of [-0.85, -0.59, 0.59, 0.85]) box(x + s, y - j * 0.49 + 0.09, z, 0.109, 0.19, 0.12, 0x6b8697)
    }
    box(x + 0.16, y - 0.42, z, 0.063, 2.24, 0.076, 0x19263b)
    box(x + 0.16, y + 0.71, z, 0.095, 0.11, 0.12, 0xff6140)
  }
  for (const side of [-1, 1]) {
    pole(11.43 * side, 10.46, -7.26)
    pole(16.03 * side, 12.81 + rise, -33.1)
    for (let j = 0; j < 5; j++) {
      const dx = j % 2 === 0 ? 0.83 : -0.6
      const source = v(11.43 * side + dx, 10.57 - 0.23 * j, -7.26)
      line(source, v(16.03 * side + dx, 12.88 + rise - 0.24 * j, -33.1), 2.5 + sin(j * 0.34) * 1.24)
      line(source, v(11.8 * side - dx, 12 - 0.31 * j, 16.24), 2 - j * 0.1)
    }
  }
  for (let j = 0; j < 3; j++) {
    const y = 12.89 + rise - j * 0.55
    line(v(-16.9 + j * 0.32, y, -33.1), v(16.65 - j * 0.27, y, -33.1), 1.82 + 0.46 * j)
    line(v(-11.4, 8.69 - j * 0.23, -7.26), v(-9.1, 1.4 - j * 0.23, -22), 1.83 + j)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(wire, 3))
  parent.add(
    new T.LineSegments(geo, new T.LineBasicMaterial({ color: 0x142438, transparent: true, opacity: 0.83 })),
  )
}

function lighthouse(parent: T.Group, box: Box) {
  const x = -5.74,
    z = -46
  box(x, -14.88, z, 6.6, 3, 6.3, 0x444759)
  box(x, -4.91, z, 2.36, 17.4, 2.38, 0xe5ddbf)
  for (let j = 0; j < 3; j++) box(x, 2.57 - 5.09 * j, z, 2.42, 2.52, 2.45, 0xbf4736)
  box(x, 3.92, z, 3.47, 0.37, 3.5, 0x344353)
  box(x, 4.86, z, 1.72, 1.68, 1.7, 0xffe6a3)
  for (const side of [-1, 1]) box(x + side * 0.78, 4.84, z + 0.83, 0.113, 1.65, 0.11, 0x352f3d)
  for (let j = 0; j < 11; j++) {
    box(x - 1.64 + j * 0.328, 4.36, z + 1.65, 0.04, 0.76, 0.04, 0x20304a)
    if (j % 4 === 0) box(x, 1 - j, z + 1.23, 0.58, 1.03, 0.08, 0x284359)
  }
  box(x, 4.71, z + 1.65, 3.35, 0.059, 0.058, 0x273647)
  for (const side of [-1, 1]) {
    box(x + side * 1.64, 4.71, z, 0.057, 0.059, 3.37, 0x293750)
    box(x + side * 1.04, -4.9, z + 1.21, 0.097, 17.2, 0.064, 0x705141)
  }
  box(x, 5.82, z, 2.35, 0.33, 2.39, 0x803b3c)
  box(x, 6.12, z, 1.62, 0.36, 1.62, 0x603544)
  box(x, 6.8, z, 0.073, 1.6, 0.071, 0x283245)
  const light = panel(parent, x, 4.92, z + 1, 10, 7, halo, true)
  return (time: number) => {
    light.material.opacity = 0.29 + 0.69 * Math.pow(Math.max(0, sin(time * 1.18)), 4)
  }
}

function weather(parent: T.Group, uniforms: SkyUniforms, detail: boolean, sideways: boolean) {
  const rand = sequence(1612)
  const positions: number[] = []
  const rain = uniforms.layer.value === 0
  const count = (detail ? 3900 : 1650) * (rain ? 1 : 0.14)
  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * 41
    const y = rand() * 37
    const z = rand() * 56 - 33
    positions.push(x, y, z, x, y, z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const material = new T.ShaderMaterial({
    uniforms: { ...uniforms, sideways: { value: sideways } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float time,layer;
      uniform bool sideways;
      varying float bright;
      void main(){
        float i=float(gl_VertexID/2), end=float(gl_VertexID%2);
        vec3 p=position;
        float rainy=1.-step(.5,layer);
        float speed=(1.+.21*sin(i*97.))*mix(.73,13.,rainy);
        p.z=mod(p.z-cameraPosition.z+28.,56.)+cameraPosition.z-28.;
        p.y=mod(position.y-time*speed,37.)-15.;
        p.x+=rainy*p.y*.10+(1.-rainy)*sin(i+time*.7);
        p+=end*mix(vec3(.09,.054,.01),vec3(.057,.58,0.),rainy);
        if(sideways) p.xy=vec2(-p.y,p.x);
        float dist=length(p-cameraPosition);
        bright=(1.-smoothstep(18.,34.,dist))*smoothstep(.7,6.,dist)*(.16+.09*cos(i*.234));
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      varying float bright;
      void main(){gl_FragColor=vec4(.86,.96,1.,bright);}
    `,
  })
  const drops = new T.LineSegments(geo, material)
  drops.frustumCulled = false
  drops.renderOrder = 12
  parent.add(drops)
}

export function createCity(stage: number, layer: number, detail: boolean, level = stage, gate = 25, rise = 0) {
  const group = new T.Group()
  const light = daylight(level)
  const uniforms: SkyUniforms = {
    layer: { value: layer },
    light: { value: light },
    time: { value: 0 },
    sun: { value: v(0.078 + 0.11 * sin(level * 2), level === 16 ? 0.14 : 0.045 + light * 0.065, -1).normalize() },
  }
  group.add(makeSky(uniforms))
  const material = architecture(uniforms)
  const streets = district(group, material, 311 + level * 5)
  const home = starPosition(stage, gate)
  waterfront(streets, home, detail, level, stage === 9)
  const lamp = lighthouse(group, streets.box)
  lines(group, streets.box, rise)
  streets.finish()
  const turn = foldedBlocks(group, material, level, detail)
  const windowLight = starRoom(group, material, home)
  weather(group, uniforms, detail, level === 15)
  return {
    group,
    update(seconds: number, fold = 0, depth = layer) {
      uniforms.time.value = seconds
      uniforms.layer.value = depth
      turn(fold)
      windowLight(seconds)
      lamp(seconds)
    },
  }
}
