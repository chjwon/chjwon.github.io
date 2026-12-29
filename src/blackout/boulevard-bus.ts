import * as T from 'three'
import type { Mission } from './mission'
import { coachSignal, introSeconds, paneTouch, windowCut } from './story'
import { type StageParts, model, releaseModel, stationFinish } from './asset'
import { coachDamage, damageShader } from './coach-damage'
import { coachPassenger } from './coach-passenger'
import { sweepPhase, windscreen, wiperAngle } from './windscreen'
import { windowTouch } from './window-touch'

// One cell per patch of side glass. Vary the long drops' travel time,
// keeping the smaller beads anchored when the coach moves.
const wetWindow = `
  vec3 bead(vec2 uv,float t,float fall) {
    vec2 cell=floor(uv);
    vec3 n=fract(vec3(cell.xyx)*vec3(.1332,.1654,.1177));
    n+=dot(n,n.zxy+54.44);
    n=fract((n.xxy+n.yzz)*n.yzx);
    float age=fract(t*(.21+.41*n.y)+n.z);
    float y=mix(.2+.6*n.x,.91-.83*age*age,fall);
    vec2 p=fract(uv)-vec2(.15+.7*n.y,y);
    float r=.047+.081*n.x;
    float k=smoothstep(.1,.65,n.z)*mix(1.,smoothstep(.0,.22,age)*(1.-smoothstep(.7,1.,age)),fall);
    float trail=(1.-smoothstep(.01,.03,abs(p.x)))*smoothstep(0.,r,p.y)*(1.-smoothstep(.72,.99,fract(uv.y)));
    p/=r;
    p.y*=.83+2.65*fall;
    float contour=dot(p,p);
    float rim=1.-smoothstep(.04,.5,abs(contour-.65));
    float tip=exp(-12.*dot(p+vec2(-.28,.46),p+vec2(-.28,.46)));
    return k*vec3(1.-smoothstep(.61,1.,contour),tip+.23*rim*max(0.,p.y),fall*trail);
  }
  // The heel and knuckle guard land first. Each pad starts sweeping
  // water aside on its own contact with the outside of the window.
  float pad(vec2 p,vec2 tip,vec2 arc,float r,float offset) {
    p-=tip;
    p+=arc*clamp(-dot(p,arc)/dot(arc,arc),0.,1.);
    float elapsed=film.x-${paneTouch}-offset;
    return length(p)-r+.022*(1.-smoothstep(-.026,.038,elapsed));
  }
  float wetPrint(vec2 p,float palm,inout vec3 drop,inout float mist) {
    float mark=min(palm,pad(p,vec2(.031,.018),vec2(.07,0.),.014,.0));
    mark=min(mark,pad(p,vec2(-.055,.102),vec2(-.006,.017),.009,.12));
    mark=min(mark,pad(p,vec2(-.016,.114),vec2(-.001,.021),.01,.08));
    mark=min(mark,pad(p,vec2(.019,.104),vec2(.002,.019),.009,.17));
    mark=min(mark,pad(p,vec2(.047,.082),vec2(.003,.016),.008,.24));
    mark=min(mark,pad(p,vec2(-.085,.026),vec2(-.012,.013),.012,.27));
    // Broken deposits from the glove weave. The rim of a pressed
    // pad traps more moisture than the flattened centre.
    vec2 fibre=sin(p*vec2(303.,141.)+sin(p.yx*189.));
    float broken=clamp(.47+.28*fibre.x+.24*fibre.y+.18*sin(dot(p,vec2(69.,318.))),.0,1.);
    mark+=.006*(broken-.5);
    float damp=film.y*(1.-smoothstep(-.005,.003,mark));
    drop*=1.-.92*damp;
    mist*=1.-.8*damp;
    return damp*(.42+.72*broken)*(.34+.66*smoothstep(-.019,-.006,mark));
  }
`

// Keep the moisture attached to the coach through suspension travel and
// camera motion. Only this single bay needs close-range detail.
const sideWindow = `
  float pane=step(1.30,coach.x)*step(abs(coach.z-1.245),.605);
  if(pane>.5 && vViewPosition.z<4.) {
    vec2 uv=coach.zy-vec2(1.245,1.94);
    float mist=smoothstep(.27,.54,length(uv*vec2(.9,1.3)));
    vec2 run=uv+.0021*sin(uv.yx*61.+uv.xy*27.);
    vec3 drop=bead(run*vec2(25.,3.8),beat,1.)+.69*bead(run*65.,beat,0.);
    drop*=1.-smoothstep(1.3,3.95,vViewPosition.z);
    float breath=0.,seam=0.;
    if(film.x>=0.){
      // A little haze on the inside, low enough to see his
      // eyes. Break up the edges with the glass's baked grain.
      float grain=clamp(diffuseColor.r*4.2,.55,1.3);
      vec2 puff=(run-vec2(.014,-.119+.023*film.z))*vec2(1.,1.74);
      breath=film.z*grain*(1.-smoothstep(.028,.136,length(puff)+.013*grain));
      float clear=smoothstep(.074,.181,length(uv-vec2(.033,-.025)));
      drop*=.31+.69*clear;
      vec2 p=coach.zy-vec2(1.517,1.904);
      if(abs(p.x)<.136&&abs(p.y)<.155&&film.w>0.){
        float palm=length((p+vec2(.0,.006))*vec2(1.16,.84))-.046;
        float heel=length((p-vec2(.003,-.032))*vec2(1.05,1.21))-.032;
        float base=min(heel,palm);
        mist+=film.w*.47*(1.-smoothstep(.001,.049,base));
        if(film.y>0.)seam=grain*wetPrint(p,base,drop,mist);
      }
    }
    diffuseColor.a=min(.95,.115+.2*mist+.51*drop.x+.19*drop.z+.22*breath+.185*seam);
    vec3 glint=vec3(.58,.78,1.)+beacon*vec3(.19,.5,1.);
    totalEmissiveRadiance+=glint*(.026+.17*mist+1.36*drop.y+.25*drop.z+.51*exp(-abs(uv.x-.38)*39.));
    totalEmissiveRadiance+=vec3(.38,.52,.69)*(.46*breath+.60*seam);
  }
`

// The warm plume reaches the window just after each phrase. Sampling
// absolute time keeps its shape unchanged after pause or graphics recovery.
function exhale(t: number) {
  const ease = T.MathUtils.smoothstep
  return (
    0.52 * (ease(t, 0.34, 0.93) - ease(t, 1, 2.13)) +
    0.72 * (ease(t, 1.11, 2.02) - ease(t, 2.05, 3.25)) +
    (ease(t, 2.34, 3.74) - ease(t, 3.82, 5.59))
  )
}

// Both missions use the same 07. The existing billboard flares and light
// pools line up with the new lenses and remain visible in fallback mode.
export function rescueBus(
  bus: T.Group,
  probe: T.Texture | null,
  paint?: T.ShaderMaterial,
  stage?: StageParts,
) {
  const departure = !!paint
  const proxy = bus.children.filter(
    (o) => o instanceof T.Mesh && (!(o.material instanceof T.ShaderMaterial) || o.material.uniforms.busPos),
  )
  const detail = new T.Group()
  bus.add(detail)
  const damage = paint && coachDamage(detail, probe, paint)
  const patient = coachPassenger(detail, probe, stage)
  const hand = departure ? windowTouch(detail, probe) : undefined
  // The close-up's clock, outside print, breath and inside palm haze.
  const film = { value: new T.Vector4(-1, 0, 0, 0) }
  const clock = { value: 0 }
  const wear = { value: 0 }
  const braking = { value: 0 }
  const calm = { value: 0 }
  const axles: T.Object3D[] = []
  const wipers: T.Object3D[] = []
  const wipe = { value: -1 }
  let helmet: T.Object3D | undefined
  const ready = model(detail, 'rescue07', (asset) => {
    const axle = asset.getObjectByName('RescueAxle')
    if (!axle) throw Error('Missing 07 axle')
    stationFinish(asset, probe)
    asset.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const m = o.material as T.MeshStandardMaterial
      const glass = m.name === 'Cabin'
      const led = m.name === 'Signal'
      const sign = m.name === 'Livery'
      m.envMapIntensity = glass ? 0.62 : 0.27
      if (glass) {
        m.transparent = true
        m.opacity = 0.33
        m.depthWrite = false
      }
      if (led || sign) {
        m.emissive.setScalar(1)
        m.emissiveMap = m.map
      }
      // Local-space scuffing follows the shell over both road surfaces.
      // The two banks of light modules share one material and one draw.
      const surface = damage && (glass || sign || m.name === 'Lacquer')
      m.customProgramCacheKey = () => 'convoy07-' + m.name + (surface ? '-impact' : '')
      m.onBeforeCompile = (s) => {
        s.uniforms.beat = clock
        s.uniforms.wipe = wipe
        s.uniforms.stress = wear
        s.uniforms.braking = braking
        if (surface) Object.assign(s.uniforms, damage.uniforms)
        s.uniforms.calm = calm
        s.uniforms.film = film
        s.vertexShader =
          'varying vec3 coach;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n coach=position;')
        s.fragmentShader =
          'varying vec3 coach;uniform float beat,stress,braking,calm,wipe;uniform vec4 film;\n' +
          (glass ? wetWindow : '') +
          (surface ? damageShader : '') +
          s.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `
          #include <emissivemap_fragment>
          vec3 q=abs(coach);
          float beacon=mix(pow(max(0.,sin(beat*13.*sign(coach.x))),4.),.13,calm);
          float strobes=exp(-3.2*abs(q.z-2.68)-2.*abs(q.y-2.92));
          vec3 tint=coach.x>0.?vec3(.015,.14,1.):vec3(1.,.023,.01);
          ${
            led
              ? `
            float lit=q.y>2.76 ? .58+beacon*6.6 : q.y>1.48 && q.x>1.24 ? .64 : 2.05;
            if(coach.z>3.39 && (q.y<1.37 || q.y>2.5)) lit*=mix(.38,2.87,braking);
            totalEmissiveRadiance=diffuseColor.rgb*lit;
            if(stress>.5&&coach.x>0.&&q.y>2.76&&calm<.5)totalEmissiveRadiance*=step(-.12,sin(beat*32.));
          `
              : glass
                ? `
            ${windscreen}
            ${sideWindow}
            totalEmissiveRadiance+=.42*strobes*beacon*tint;
          `
                : sign
                  ? `
            totalEmissiveRadiance*=coach.y>2.1?1.48:.17;
          `
                  : `
            float muck=(1.-smoothstep(.1,.62,q.y));
            float burn=stress*(1.-smoothstep(.0,2.15,length(vec3(coach.x+.8,coach.y-.8,coach.z+3.3))));
            diffuseColor.rgb*=1.-.77*burn-.27*muck;
            totalEmissiveRadiance+=.58*tint*strobes*beacon;
          `
          }
          ${
            surface
              ? `
            // Protect the story close-up on the fourth bay.
            if(film.x<0.||coach.x<0.||abs(coach.z-1.245)>.61)
              strikeSurface(coach,beat,${glass ? 'true' : 'false'},diffuseColor,totalEmissiveRadiance,normal);
          `
              : ''
          }
        `,
          )
      }
    })
    helmet = asset.getObjectByName('DriverHead')
    const driver = asset.getObjectByName('RescueWiper')
    if (driver) {
      const mate = driver.clone()
      mate.position.x += 1.04
      mate.name = 'PassengerWiper'
      asset.add(mate)
      wipers.push(driver, mate)
    }
    const rear = axle.clone()
    axle.position.set(0, 0.452, -2.195)
    rear.position.set(0, 0.452, 2.186)
    axles.push(axle, rear)
    detail.add(asset, rear)
    const reveal = () => {
      detail.visible = true
      for (const part of proxy) part.visible = false
    }
    if (stage) {
      // An arriving passenger retires his temporary skin immediately.
      // Never submit that short-lived material for asynchronous linking.
      detail.visible = false
      stage(patient.detailed ? [detail] : [asset, rear], reveal)
    } else reveal()
  })
  return {
    ready: Promise.all([ready, patient.ready, hand?.ready, damage?.ready]),
    get wiping() {
      return detail.visible && wipers.length > 0 && departure
    },
    get detailed() {
      return detail.visible && axles.length > 0
    },
    get touchingGlass() {
      return !!hand?.active
    },
    get occupied() {
      return detail.visible && axles.length > 0 && patient.detailed
    },
    update(
      camera: T.PerspectiveCamera,
      time: number,
      z: number,
      health: number,
      brakes = 0,
      farewell = -1,
      reduce = false,
      m?: Mission,
    ) {
      wipe.value = departure && wipers.length ? sweepPhase(time) : -1
      for (const arm of wipers) arm.rotation.z = wiperAngle(Math.max(0, wipe.value))
      braking.value = brakes
      calm.value = Number(reduce)
      const hit = farewell < 0 ? (m?.lastCoachHit?.at ?? -1) : -1
      damage?.update(m, time, axles.length > 0, reduce, farewell >= 0)
      clock.value = time
      wear.value = 1 - health * 0.01
      const impact = hit >= 0 && time >= hit ? Math.max(0, 1 - 8 * (time - hit)) : 0
      if (helmet) {
        // In Minjae's radio shot he checks the set on his right, then
        // searches above the road for the drones. A seek lands in pose.
        const shot = departure && time < 0 ? time + introSeconds(4) - 4.4 : -1
        const ease = T.MathUtils.smoothstep
        const radio = ease(shot, 0.1, 0.58) - ease(shot, 1.15, 1.63)
        const scan = ease(shot, 2.04, 2.55) - ease(shot, 3.52, 4.1)
        const elapsed = time - hit
        const duck = hit >= 0 ? ease(elapsed, 0.04, 0.16) - ease(elapsed, 0.21, 0.61) : 0
        const breath = Math.sin(2.36 * time)
        helmet.rotation.set(
          -0.028 + 0.017 * breath - 0.19 * radio + 0.16 * scan - 0.105 * duck,
          -0.53 * radio + 0.36 * scan + 0.046 * Math.sin(1.47 * time),
          -0.04 * radio + 0.067 * scan + 0.04 * duck,
          'YXZ',
        )
        helmet.position.y = 1.859 + 0.003 * breath - 0.012 * duck
      }
      patient.update(camera, time, farewell, impact, axles.length > 0, m?.recentCoachHits, m?.repairAt)
      const occupied = axles.length > 0 && patient.detailed
      const imprint = hand?.update(farewell, occupied) ?? 0
      if (occupied && farewell >= 0 && farewell < windowCut) {
        const ease = T.MathUtils.smoothstep
        film.value.set(
          farewell,
          imprint,
          exhale(farewell),
          ease(farewell, 2.39, 2.82) - ease(farewell, 5.29, windowCut),
        )
      } else film.value.set(-1, 0, 0, 0)
      for (const axle of axles) axle.rotation.x = (z - 36) / 0.452
    },
    dispose() {
      damage?.dispose()
      detail.removeFromParent()
      detail.traverse((o) => {
        if (o instanceof T.Mesh) o.material.envMap = null
      })
      releaseModel(detail)
    },
  }
}

// The destination plates in the Blender coach sit at ±3.469 m.
// Both LED faces share one canvas, redrawn only when the message changes.
export function routeDisplay(bus: T.Group) {
  const a = document.createElement('canvas')
  a.width = 640
  a.height = 124
  const c = a.getContext('2d')!
  const map = new T.CanvasTexture(a)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map, color: new T.Color(2.78, 2.65, 2.44) })
  const geometry = new T.PlaneGeometry(1.644, 0.319)
  const plates = [-1, 1].map((side) => {
    const face = new T.Mesh(geometry, material)
    face.position.set(0, 2.425, 3.476 * side)
    if (side < 0) face.rotation.y = Math.PI
    bus.add(face)
    return face
  })
  let last = ''
  function display(m?: Mission, detailed = false) {
    const state = m && coachSignal(m)
    const armed = state === 'attack'
    const repair = m && m.busHP < 65 && m.repairs > 0
    const alarm = armed && m?.enemies.some((e) => e.attacksBus && e.target)
    const message =
      state === 'lane'
        ? '차로 확보'
        : state === 'finish'
          ? '도착'
          : alarm
            ? '피격 경보'
            : armed
              ? '교전 중'
              : repair
                ? '긴급 정비'
                : state === 'regroup'
                  ? '복귀 대기'
                  : state === 'gate'
                    ? '차단기'
                    : ''
    if (!message) {
      for (const p of plates) p.visible = false
      return
    }
    // The fallback uses a lower, narrower strip on the rear doors.
    plates.forEach((p, i) => {
      p.visible = true
      const rearProxy = i === 1 && !detailed
      p.position.y = rearProxy ? 2.204 : 2.425
      p.position.z = rearProxy ? 3.506 : i === 1 ? 3.476 : -3.476
      p.scale.set(rearProxy ? 0.85 : 1, rearProxy ? 0.91 : 1, 1)
    })
    if (last === message) return
    last = message
    const color = armed || state === 'lane' ? '#ff734c' : state === 'finish' ? '#77ffce' : '#ffcd58'
    c.fillStyle = '#0a1015'
    c.fillRect(0, 0, a.width, a.height)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '900 89px Arial, sans-serif'
    c.fillStyle = '#ffd66d'
    c.fillText('07', 76, 68)
    c.fillStyle = '#9e7a41'
    c.fillRect(149, 17, 3, 90)
    c.fillStyle = color
    c.shadowBlur = 11
    c.shadowColor = color
    c.font = '900 87px Arial, sans-serif'
    c.fillText(message, 393, 69, 425)
    c.shadowBlur = 0
    c.fillStyle = '#090e16a2'
    for (let x = 0; x < a.width; x += 5) c.fillRect(x, 0, 1, a.height)
    for (let y = 0; y < a.height; y += 5) c.fillRect(0, y, a.width, 1)
    map.needsUpdate = true
  }
  display()
  return {
    display,
    dispose() {
      bus.remove(...plates)
      geometry.dispose()
      material.dispose()
      map.dispose()
    },
  }
}
