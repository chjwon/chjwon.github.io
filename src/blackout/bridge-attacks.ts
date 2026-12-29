import * as T from 'three'
import { induction } from './bridge-induction'
import { shockFront } from './bridge-shock'
import { airframes } from './salvo'
import { Batch } from './bridge-mesh'
import { missileAt, waveClearance, waveLead, type Mission } from './mission'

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
  return airframes(b.geometry(), salvoSize)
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
        float count=exp(-58.*abs(r-p))*live;
        // Four radial gates narrow toward the actual point of impact.
        float approach=abs(r-(.86-.56*p));
        float bracket=(1.-smoothstep(.025,.048+aa,approach))*smoothstep(.79,.84,cos(4.*a))*live;
        float warning=smoothstep(.62,.98,p);
        float halo=exp(-abs(r-.992)*10.)+exp(-5.*r);
        float paint=ring+(.33+.55*warning)*dashes+lock+.18*halo+bracket*.54;
        paint+=(.025+.155*warning)*(1.-smoothstep(.93,1.,r));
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
        float d=length(local)+.59*(.5-n);
        float alpha=(1.-smoothstep(.02,.98,d))*(1.-age);
        float fire=exp(-15.*age)*clamp(1.-d,0.,1.);
        float scatter=smoothstep(.08,.9,d)*(.52+.48*local.y);
        vec3 soot=mix(vec3(.049,.054,.069),vec3(.54,.533,.53),n*n);
        soot+=vec3(.76,.41,.161)*scatter;
        float jet=exp(-age*6.)*smoothstep(.16,.56,1.-d);
        vec3 heat=vec3(8.3,1.44,.065)*fire+vec3(3.,4.,2.8)*fire*fire+vec3(.94,.25,.042)*jet;
        gl_FragColor=vec4(soot+heat,alpha*(.43+.52*exp(-10.*age)));
      }`,
  })
  const cloud = new T.InstancedMesh(new T.PlaneGeometry(), shader, salvoSize * plumeLength)
  cloud.renderOrder = 2
  return cloud
}

function missiles(scene: T.Object3D) {
  const { rounds, ready } = rocket(),
    marks = targeting(),
    clouds = exhaust()
  const meshes = [rounds, marks, clouds]
  const spray = shockFront(scene, salvoSize)
  // A round is removed from the simulation on the impact tick. Keep the
  // last fraction of its trail as the deck spray rises through it.
  type Round = Mission['missiles'][number]
  const tails = new Map<Round, number>()
  let current: Mission | undefined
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
    roll = new T.Quaternion(),
    angle = new T.Quaternion(),
    scale = new T.Vector3(1, 1, 1)
  // These shader inputs must exist even before the first missile fires.
  rounds.setColorAt(0, state)
  marks.setColorAt(0, state)
  clouds.setColorAt(0, state)

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function update(m: Mission, reducedFlashes: boolean) {
    const light = reducedFlashes ? 0.38 : 1
    for (const mesh of meshes) mesh.count = 0
    spray.reset()
    if (current !== m || !m.boss || m.transforming) tails.clear()
    current = m
    for (const shot of m.missiles) if (!tails.has(shot)) tails.set(shot, -1)
    for (const [shot, release] of tails) {
      let elapsed = 0
      if (shot.progress >= 1 || shot.intercepted) {
        if (release < 0) tails.set(shot, m.time)
        else elapsed = m.time - release
        if (elapsed > 0.96) {
          tails.delete(shot)
          continue
        }
        const { x, y, z } = shot.at
        if (!shot.intercepted) spray.add(x, y, z, elapsed, 0, shot.radius)
        if (shot.intercepted && elapsed < 0.82 && !reduced.matches) {
          missileAt(shot, shot.progress, position, axis)
          // Evaluate the same tangent as the burst mixer. After rupture
          // the shell coasts under drag instead of following the guidance arc.
          axis.multiplyScalar(1 / m.flightTime).clampLength(0, 28)
          position.addScaledVector(axis, 0.47 * (1 - Math.exp(-2.25 * elapsed)) / 2.25)
          axis.normalize()
          position.y -= 6.8 * elapsed * elapsed
          angle.setFromUnitVectors(up, axis).multiply(roll.setFromAxisAngle(up, shot.progress * shot.side * 5))
          rounds.setColorAt(rounds.count, state.setRGB(elapsed, light, 0))
          rounds.setMatrixAt(rounds.count++, matrix.compose(position, angle, scale))
        }
        if (elapsed > 0.72) continue
      } else if (!m.missiles.includes(shot)) {
        tails.delete(shot)
        continue
      }
      const { from, at, radius } = shot
      const progress = Math.min(1, shot.progress) + elapsed * 0.62
      // Tracking rockets have no fixed destination until they actually fire.
      if (progress < 0 && shot.track) continue
      if (progress < 1 && !shot.intercepted) {
        const slot = marks.count++
        marks.setMatrixAt(slot, matrix.makeScale(radius, 1, radius).setPosition(at.x, at.y, at.z))
        marks.setColorAt(slot, state.setRGB(progress, 0, 0))
      }
      if (progress < 0) continue

      // Sample the same arc for hull, tangent and trail. No history buffer:
      // pausing, changing quality or retrying cannot leave smoke in space.
      for (let j = plumeLength - 1; j >= 0; j--) {
        const u = j / plumeLength,
          age = u * (0.67 + 0.33 * u),
          t = progress - age * 0.445
        if (t < 0 || t >= 1 || (shot.intercepted && t >= shot.progress)) continue
        missileAt(shot, t, position, axis)
        axis.normalize()
        if (!j) {
          angle.setFromUnitVectors(up, axis)
          if (!reduced.matches) angle.multiply(roll.setFromAxisAngle(up, t * shot.side * 5))
          rounds.setColorAt(rounds.count, state.setRGB(-1, light, 0))
          rounds.setMatrixAt(rounds.count++, matrix.compose(position, angle, scale))
        }
        position.addScaledVector(axis, -0.66)
        // Drift rolls convected smoke away from the hot core. Arc samples
        // remain continuous when the round disappears into the tarmac.
        position.x += age * (0.52 + 0.32 * Math.sin(21 * t + from.x))
        position.y += age * (0.72 + 0.33 * Math.sin(31 * t + at.z))
        // A disintegrating motor stops feeding the hot jet. Clear the
        // head of that plume from the sight before the next round arrives
        // while leaving the colder, distant smoke free to drift.
        let densityAge = age
        if (shot.intercepted) {
          const lag = (shot.progress - t) * m.flightTime
          const cleared = 1 - T.MathUtils.smoothstep(lag, 0.04, 0.32)
          densityAge += cleared * (0.22 + 0.76 * T.MathUtils.smoothstep(elapsed, 0, 0.19))
          if (densityAge >= 1) continue
        }
        const span = 0.77 + 1.84 * age
        const index = clouds.count++
        clouds.setMatrixAt(index, matrix.makeScale(span, span, span).setPosition(position))
        clouds.setColorAt(index, state.setRGB(densityAge, from.x + t * 7 + age * 0.39, at.z * 0.47 + age))
      }
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  return { ready, update }
}

// The crown, churning curtain and rail warnings all use the same height
// as the boots clearance check. Only the soft corona extends above it.
function wave(scene: T.Object3D) {
  const contacts = induction(scene)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const height = waveClearance + 0.4
  const uniforms = {
    time: { value: 0 }, charge: { value: 0 }, front: { value: -49 }, crown: { value: waveClearance },
    intensity: { value: 1 }, command: { value: 0 }, rider: { value: new T.Vector2() },
  }
  const vertexShader = `
    varying vec3 p;
    varying float depth;
    void main(){
      p=position;
      vec4 eye=modelViewMatrix*vec4(position,1.);
      depth=-eye.z;
      gl_Position=projectionMatrix*eye;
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
        uniform float time,charge,front,crown,intensity,command;
        uniform vec2 rider;
        varying vec3 p;
        varying float depth;
        const vec3 blue=vec3(.021,.29,1.);
        const vec3 cyan=vec3(.018,.72,1.);
        const vec3 ice=vec3(.85,1.,1.);

        // The active stroke switches from lower to upper with the HUD.
        // The upper stroke cannot light until the boots have left a surface.
        vec3 lift(float x,float y){
          float d=y+.54*abs(x)-.66;
          vec2 pair=abs(vec2(d+.146,d-.146));
          float w=clamp(fwidth(d),.003,.07);
          vec2 line=(1.-smoothstep(vec2(.028),vec2(.052+w),pair))*(1.-smoothstep(.4,.48,abs(x)));
          vec2 lit=mix(vec2(1.,.17),vec2(.27,1.),step(1.5,command));
          float highlight=dot(line,lit);
          vec2 halo=exp(-pair*12.)*(1.-smoothstep(.38,.66,abs(x)));
          return (ice*highlight*1.22+cyan*dot(halo,lit)*.64)*step(.5,command);
        }
        void main(){
          float alpha=smoothstep(.35,1.75,depth)*charge*intensity;
          ${body}
        }`,
    })
    material.forceSinglePass = true
    const mesh = new T.Mesh(g, material)
    scene.add(mesh)
    return mesh
  }

  // Roll the ionised veil back into the wake. Its top edge stays exactly
  // above the contact line even when seen from the side or a high step.
  const veil = new T.PlaneGeometry(20, height, 1, 35).translate(0, height / 2, 0)
  const sheet = veil.attributes.position
  for (let i = 0; i < sheet.count; i++) {
    const drop = T.MathUtils.clamp(1 - sheet.getY(i) / waveClearance, 0, 1)
    sheet.setZ(i, -drop * (1.66 - drop))
  }
  const arc = plane(
    veil,
    `
      float y=p.y-crown;
      float aa=clamp(fwidth(y),.004,.09);
      vec2 uv=vec2(p.x,time*2.9);
      float ripple=noise(uv*1.6)*.65+noise(uv*6.)*.35;
      float spine=1.-smoothstep(.013,.014+aa,abs(y));
      float glow=exp(-abs(y)*10.)*(.55+ripple);
      float vein=.58*ripple+.25*noise(uv*14.)+.17*noise(uv*34.);
      float thread=exp(-63.*abs(y+.39*abs(vein-.41)));
      float filament=exp(-46.*abs(y+.46*vein));
      float fade=1.-smoothstep(-.12,.0,y);
      vec2 flow=vec2(p.x*2.85,p.y*1.8-time*3.2);
      float density=noise(flow)+.32*noise(flow*3.25);
      float snakes=exp(-65.*abs(density-.67));
      float flare=exp(-abs(abs(p.x)-9.64)*2.)*(1.+density);
      float sheet=fade*(.051+.21*density+.19*snakes+flare);
      float base=exp(-p.y*7.)*(.49+density);
      vec3 color=blue*(.91*glow+sheet+.62*thread+.56*filament+.43*base)
        +cyan*(.28*snakes*fade+.38*thread+.32*filament+.26*glow+.3*base)
        +ice*(spine*1.31+.59*thread+.3*filament+.14*base);
      // Fixed lane centres keep the projected marks still when strafing.
      float x=mod(p.x,4.62)-2.31;
      float nearby=1.-smoothstep(2.8,6.8,abs(p.x-rider.x));
      color+=lift(x,p.y)*nearby;
      gl_FragColor=vec4(color,alpha*smoothstep(0.,.18,p.y));
    `,
  )
  const wash = plane(
    new T.PlaneGeometry(20, 8).rotateX(-Math.PI / 2).translate(0, 0.035, -2.3),
    `
      float z=p.z;
      // Fix the reflective patches to the asphalt as the front moves.
      vec2 road=vec2(p.x,z+front);
      vec2 chop=mat2(.83,-.55,.55,.83)*road;
      float grit=noise(chop*vec2(11.,16.));
      float wet=noise(chop*vec2(2.1,3.7)-.55*grit);
      float fingers=noise(road*vec2(3.7,1.2)-.89*wet);
      float warp=(wet-.5)*.34+(fingers-.5)*.27;
      float pressure=exp(-abs(z+.13*warp)*3.2)*.83+exp(-abs(z+.72+warp)*14.)*.48;
      float splash=exp(-abs(z+.73+.46*fingers+.15*grit)*9.2)*grit;
      float wake=smoothstep(.2,1.79,-z)*(1.-smoothstep(1.86,6.2,-z));
      float phase=17.*(z+warp)+time*7.+2.*wet+grit*1.46;
      float ripples=pow(.5+.5*cos(phase),4.);
      float spray=smoothstep(.41,.94,fingers)*grit*wake;
      vec3 color=blue*(.48+.62*wet)*(.86*pressure+.27*ripples*wake+.54*spray);
      color+=cyan*((.16+.47*grit)*pressure+.15*spray+.51*splash);
      color+=ice*(.62*splash+.41*exp(-abs(z+.08+warp)*25.));
      gl_FragColor=vec4(color,alpha);
    `,
  )
  // Both guard rails share one draw. Their physical 1.5 m posts pick up
  // successive charges even when a barrier hides the front itself.
  const track = new T.BufferGeometry()
  const rails: number[] = []
  for (const x of [-9.89, 9.89])
    for (const y of [0, height])
      for (const z of [-50, 50]) rails.push(x, y, z)
  track.setAttribute('position', new T.Float32BufferAttribute(rails, 3))
  track.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7])
  const rail = plane(
    track,
    `
      float dz=p.z-front;
      float ahead=smoothstep(-.68,.34,dz);
      float hit=exp(-abs(dz)*.83);
      float post=mod(p.z+.75,1.5)-.75;
      float along=exp(-abs(p.y-crown)*24.);
      float strip=exp(-abs(p.y-1.022)*18.);
      float lamp=exp(-abs(post)*8.)*exp(-abs(p.y-.77)*3.7);
      float run=exp(-1.24*abs(mod(dz+3.,6.)-3.));
      float pickup=1.-smoothstep(2.,15.,dz);
      vec3 color=blue*(.17*along+.19*strip+.21*lamp)*ahead;
      color+=cyan*(.44*along+strip+lamp*2.27)*(.89*run+pickup*.32)*ahead;
      color+=ice*(.52*along+lamp+strip)*hit+blue*(along+strip+lamp)*hit*2.37;

      float offset=mod(p.z+3.75,7.5)-3.75;
      float nearby=1.-smoothstep(14.,26.,abs(p.z-rider.y));
      color+=lift(offset*.73,p.y*.87)*nearby*ahead*1.33;
      gl_FragColor=vec4(color,alpha);
    `,
  )
  return (m: Mission, reducedFlashes: boolean) => {
    const calm = reduced.matches || reducedFlashes
    contacts(m, calm)
    const waveZ = m.waveZ
    arc.visible = wash.visible = rail.visible = waveZ !== null || m.waveCharge > 0
    if (!arc.visible) return
    uniforms.time.value = calm ? 0 : m.time
    uniforms.charge.value = waveZ !== null ? 1 : m.waveCharge
    uniforms.intensity.value = reducedFlashes ? 0.5 : 1
    uniforms.front.value = arc.position.z = wash.position.z = (waveZ ?? -49) + waveLead
    uniforms.rider.value.set(m.player.x, m.player.z)
    // surgeETA accounts for travel speed and becomes infinite after
    // contact and on the safe landings. An expended boost needs no prompt.
    uniforms.command.value = m.surgeCommand
  }
}

export function createAttacks(scene: T.Object3D) {
  const volley = missiles(scene),
    pulse = wave(scene)
  return {
    ready: volley.ready,
    update(m: Mission, reducedFlashes = false) {
      volley.update(m, reducedFlashes)
      pulse(m, reducedFlashes)
    },
  }
}
