import * as T from 'three'
import { Batch, finish } from './bridge-mesh'
import { clamp, waveClearance, waveLead, type Mission } from './mission'

const salvoSize = 6
const plumeLength = 64

// Axis +Y is the nose. All six rounds share one indexed draw.
function rocket() {
  const b = new Batch()
  b.part(new T.CylinderGeometry(0.145, 0.168, 0.95, 12), 0xb6b1a1, 0, 0, 0)
  b.part(new T.CylinderGeometry(0.036, 0.145, 0.37, 12), 0x992e1d, 0, 0.66, 0)
  b.part(new T.CylinderGeometry(0.148, 0.15, 0.08, 12), 0x242c33, 0, 0.39, 0)
  b.part(new T.CylinderGeometry(0.158, 0.158, 0.058, 12), 0xf09b21, 0, 0.277, 0)
  b.part(new T.CylinderGeometry(0.166, 0.167, 0.029, 12), 0x2a3943, 0, -0.164, 0)
  b.part(new T.CylinderGeometry(0.168, 0.17, 0.135, 12), 0xe3581b, 0, -0.29, 0)
  b.part(new T.CylinderGeometry(0.173, 0.119, 0.21, 12), 0x222e37, 0, -0.567, 0)
  for (const s of [-1, 1]) {
    b.box(0.155 * s, 0.024, 0, 0.012, 0.25, 0.047, 0x38444f)
    b.box(0, 0.024, 0.155 * s, 0.047, 0.25, 0.012, 0x38444f)
    b.box(0.21 * s, -0.435, 0, 0.205, 0.32, 0.024, 0x343a40, 0.36 * s)
    b.box(0, -0.432, 0.228 * s, 0.023, 0.284, 0.193, 0x343a40)
  }
  return new T.InstancedMesh(b.geometry(), finish(), salvoSize)
}

// A fixed outer boundary marks the exact damage radius. It turns from
// amber to vermilion on launch, the inner ring reaches it at impact.
function targeting() {
  const shape = new Batch()
  shape.part(new T.PlaneGeometry(2.15, 2.15), 0xffffff, 0, 0, 0, [-Math.PI / 2, 0, 0])
  // A low curtain of sparks keeps the edge visible underfoot in first person.
  shape.part(new T.CylinderGeometry(1, 1, 1, 64, 1, true), 0xffffff, 0, 0.5, 0)
  const ink = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 local;
      varying float altitude;
      varying float progress;
      void main(){
        local=position.xz;
        altitude=position.y;
        progress=instanceColor.x;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 local;
      varying float altitude;
      varying float progress;
      void main(){
        float r=length(local);
        float aa=clamp(fwidth(r),.004,.047);
        float a=atan(local.y,local.x);
        float p=max(0.,progress);
        float live=step(0.,progress);
        vec3 tint=mix(vec3(1.,.34,.015),vec3(1.,.046,.006),live);
        if(altitude>.0001) {
          float u=a*21.;
          float stroke=pow(max(cos(u*2.),0.),44.);
          float flicker=sin(altitude*4.-p*31.+sin(u*.5)*7.);
          float dash=stroke*smoothstep(.09,1.,flicker)*(.43+p);
          float emission=(.155+dash)*exp(-altitude*3.7)*(1.-smoothstep(.73,.97,altitude));
          gl_FragColor=vec4(tint,emission*live*(.45+1.7*p));
          return;
        }
        float ring=1.-smoothstep(.014,.014+aa,abs(r-1.));
        float dashes=smoothstep(.05,.16,sin(18.*a))*(1.-smoothstep(.038,.038+aa,abs(r-.923)));
        float center=1.-smoothstep(.035,.035+aa,min(abs(local.x),abs(local.y)));
        float lock=center*smoothstep(.08,.11,r)*(1.-smoothstep(.22,.25,r));
        float count=exp(-55.*abs(r-p))*live;
        float warning=smoothstep(.62,.98,p);
        float halo=exp(-abs(r-.992)*10.)+exp(-5.*r);
        float paint=ring+(.33+.55*warning)*dashes+lock+.21*halo;
        paint+=(.025+.22*warning)*(1.-smoothstep(.93,1.,r));
        vec3 hot=vec3(1.,.43,.042)*count*(.47+warning);
        gl_FragColor=vec4(tint*paint*(.62+.55*live+warning)+hot,1.);
      }`,
  })
  ink.forceSinglePass = true
  return new T.InstancedMesh(shape.geometry(), ink, salvoSize)
}

const turbulence = `
  float hash(vec2 p) {
    vec3 v=fract(p.xyx*vec3(.1031,.103,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
  }`

function exhaust() {
  const shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // Expand in view space to keep the plume volumetric in both the main
    // and reflected camera. The hottest puffs also light the HDR bloom pass.
    vertexShader: `
      varying vec3 state;
      varying vec2 local;
      void main(){
        local=uv*2.-1.;
        state=instanceColor;
        vec4 p=modelViewMatrix*instanceMatrix[3];
        p.xy+=position.xy*instanceMatrix[0].x;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `
      ${turbulence}
      varying vec3 state;
      varying vec2 local;
      void main(){
        float age=state.x;
        vec2 uv=local+state.yz;
        float n=noise(uv*3.)*.63+noise(uv*6.)*.26+noise(uv*12.)*.11;
        float d=length(local)+.5*(.5-n);
        float alpha=(1.-smoothstep(.02,.98,d))*(1.-age);
        float fire=exp(-17.*age)*clamp(1.-d,0.,1.);
        vec3 soot=mix(vec3(.047,.047,.052),vec3(.58,.55,.5),n*n);
        vec3 heat=vec3(7.,1.55,.057)*fire+vec3(3.,4.,2.8)*fire*fire;
        gl_FragColor=vec4(soot+heat,alpha*(.41+.56*exp(-10.*age)));
      }`,
  })
  const cloud = new T.InstancedMesh(new T.PlaneGeometry(), shader, salvoSize * plumeLength)
  cloud.renderOrder = 2
  return cloud
}

function missiles(scene: T.Scene) {
  const rounds = rocket(),
    marks = targeting(),
    clouds = exhaust()
  const meshes = [rounds, marks, clouds]
  for (const mesh of meshes) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }
  const position = new T.Vector3(),
    axis = new T.Vector3(),
    up = new T.Vector3(0, 1, 0)
  const state = new T.Color(),
    matrix = new T.Matrix4(),
    angle = new T.Quaternion(),
    scale = new T.Vector3(1, 1, 1)

  return (m: Mission) => {
    for (const mesh of meshes) mesh.count = 0
    for (const shot of m.missiles) {
      const { from, at, progress, radius } = shot
      // Tracking rockets have no fixed destination until they actually fire.
      if (progress < 0 && shot.track) continue
      const slot = marks.count++
      marks.setMatrixAt(slot, matrix.makeScale(radius, 1, radius).setPosition(at.x, at.y, at.z))
      marks.setColorAt(slot, state.setRGB(progress, 0, 0))
      if (progress < 0) continue

      // Sample the same arc for hull, tangent and trail. No history buffer:
      // pausing, changing quality or retrying cannot leave smoke in space.
      const dx = at.x - from.x,
        dy = at.y - from.y,
        dz = at.z - from.z
      const peak = clamp(4.6 + Math.abs(dz) * 0.19, 5.3, 11.7)
      const sweep = shot.side * 1.8
      for (let j = plumeLength - 1; j >= 0; j--) {
        const u = j / plumeLength,
          age = u * (0.67 + 0.33 * u),
          t = progress - age * 0.445
        if (t < 0) continue
        const arc = 4 * t * (1 - t),
          slope = 4 - 8 * t
        position.set(from.x + dx * t + sweep * arc, from.y + dy * t + peak * arc, from.z + dz * t)
        axis.set(dx + sweep * slope, dy + peak * slope, dz).normalize()
        if (!j) {
          angle.setFromUnitVectors(up, axis)
          rounds.setMatrixAt(rounds.count++, matrix.compose(position, angle, scale))
        }
        position.addScaledVector(axis, -0.66)
        position.x += age * 0.43
        position.y += age * 0.61
        const span = 0.82 + 1.54 * age
        const index = clouds.count++
        clouds.setMatrixAt(index, matrix.makeScale(span, span, span).setPosition(position))
        clouds.setColorAt(index, state.setRGB(age, from.x + t * 9, at.z * 0.47 + age))
      }
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
}

// The crown, churning curtain and rail warnings all use the same height
// as the boots clearance check. Only the soft corona extends above it.
function wave(scene: T.Scene) {
  const height = waveClearance + 0.4
  const uniforms = { time: { value: 0 }, charge: { value: 0 }, front: { value: -49 }, crown: { value: waveClearance } }
  const vertexShader = `
    varying vec3 p;
    void main(){
      p=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`
  function plane(g: T.BufferGeometry, body: string) {
    const material = new T.ShaderMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms,
      vertexShader,
      fragmentShader: `
        ${turbulence}
        uniform float time,charge,front,crown;
        varying vec3 p;
        const vec3 blue=vec3(.028,.36,1.);
        const vec3 white=vec3(.87,1.,1.);
        void main(){
          ${body}
        }`,
    })
    material.forceSinglePass = true
    const mesh = new T.Mesh(g, material)
    scene.add(mesh)
    return mesh
  }
  const arc = plane(
    new T.PlaneGeometry(20, height).translate(0, height / 2, 0),
    `
      float h=p.y/crown;
      float y=p.y-crown;
      float aa=clamp(fwidth(y),.004,.09);
      vec2 q=vec2(p.x,time*3.);
      float ripple=noise(q*2.)*.65+noise(q*8.)*.35;
      float corona=exp(-abs(y)*9.)*(.6+ripple);
      float arc=1.-smoothstep(.018,.018+aa,abs(y));
      arc+=exp(-74.*abs(y+.28*ripple));

      // Forking discharges bridge the gap between the live rim and the road.
      vec2 flow=vec2(p.x*3.,h*2.-time*4.);
      float current=noise(flow)+.25*noise(flow*3.7);
      float branch=exp(-64.*abs(current-.61));
      float sparks=smoothstep(.73,.96,noise(vec2(p.x*21.,h*4.-time*15.)));
      float curtain=1.-smoothstep(.94,1.,h);
      float plasma=curtain*(.19+.44*current+.68*branch+.44*sparks);
      float foot=exp(-p.y*14.)*(.6+current);

      // Paired upward strokes repeat the boots' second jump cue.
      float x=abs(mod(p.x+1.85,3.7)-1.85);
      float chevron=abs(abs(h+.44*x-.63-.04*sin(time*9.))-.13);
      float boost=(1.-smoothstep(.026,.039+aa,chevron))*(1.-smoothstep(.4,.48,x));
      vec3 color=blue*(corona+plasma+foot+arc)+white*(1.57*arc+.31*foot+.92*boost+.36*branch*curtain);
      gl_FragColor=vec4(color,smoothstep(0.,.42,charge));
  `,
  )
  const wash = plane(
    new T.PlaneGeometry(20, 5.6).rotateX(-Math.PI / 2).translate(0, 0.035, -1.28),
    `
      float d=abs(p.z);
      float grit=noise(p.xz*vec2(11.,4.)+time*5.);
      float shock=exp(-d*3.)*1.18+exp(-abs(d-.85)*19.)*.55;
      float wake=smoothstep(0.,3.8,-p.z)*(1.-smoothstep(2.2,4.,-p.z));
      float ripple=pow(.5+.5*cos(17.*p.z+time*19.+grit),4.);
      gl_FragColor=vec4(blue*(shock+.52*ripple*wake)*(.42+grit),charge);
  `,
  )
  const rails = [-1, 1].map((s) =>
    plane(
      new T.PlaneGeometry(100, height).rotateY(Math.PI / 2).translate(s * 9.89, height / 2, 0),
      `
      float d=abs(p.z-front);
      float runup=mod(time*28.-p.z,8.);
      float stripe=exp(-abs(p.y-crown)*25.);
      float spark=exp(-abs(p.y-crown*.42)*5.)*(.46+noise(vec2(time*12.,p.z*9.)));
      float ahead=smoothstep(-.7,.3,p.z-front);
      float warning=(stripe+.29*spark)*(.42+3.75*exp(-runup*1.4))*charge*ahead;
      float impact=(spark+stripe)*exp(-d*.84);
      gl_FragColor=vec4(blue*(warning+impact*3.4)+white*impact*.6,1.);
  `,
    ),
  )
  return (m: Mission) => {
    const waveZ = m.waveZ
    arc.visible = wash.visible = waveZ !== null || m.waveCharge > 0
    for (const rail of rails) rail.visible = arc.visible
    if (!arc.visible) return
    uniforms.time.value = m.time
    uniforms.charge.value = waveZ !== null ? 1 : m.waveCharge
    uniforms.front.value = arc.position.z = wash.position.z = (waveZ ?? -49) + waveLead
  }
}

export function createAttacks(scene: T.Scene) {
  const volley = missiles(scene),
    pulse = wave(scene)
  return (m: Mission) => {
    volley(m)
    pulse(m)
  }
}
