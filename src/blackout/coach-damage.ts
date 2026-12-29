import * as T from 'three'
import { model, stationFinish } from './asset'
import type { Mission } from './mission'

// One deterministic, mipmapped print shared by every hit. Red grades from
// bare steel to a puncture, green traces laminate fractures, blue is soot.
// Independent channels let overlapping chips and soft powder survive filtering.
function impactPrint() {
  let seed = 92517
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = 512
  const c = atlas.getContext('2d')!
  c.fillStyle = '#000'
  c.fillRect(0, 0, 512, 512)
  c.translate(256, 256)
  c.globalCompositeOperation = 'lighter'
  const dust = c.createRadialGradient(0, 0, 12, 0, 0, 177)
  dust.addColorStop(0, '#0000c4')
  dust.addColorStop(0.4, '#00005e')
  dust.addColorStop(0.75, '#000016')
  dust.addColorStop(1, '#000000')
  c.fillStyle = dust
  c.fillRect(-177, -177, 354, 354)

  // An uneven burn pulled away from the entry wound, with black residue
  // from the lacquer and small flakes blown out beyond the crater.
  for (let i = 0; i < 465; i++) {
    c.save()
    c.rotate(roll() * 6.28)
    const r = 18 + 139 * roll() ** 3
    const w = 0.58 + roll() * (3 + 7 * (1 - r / 176))
    c.fillStyle = i % 8 ? '#000014' : '#630041'
    c.fillRect(r, -w / 2, w * (0.45 + 5 * roll() ** 2), w * roll())
    c.restore()
  }
  for (let i = 0; i < 2400; i++) {
    const a = roll() * 6.28
    const d = 25 + 153 * roll() ** 2
    const w = 0.9 + 4 * roll() ** 2
    c.fillStyle = i % 9 ? '#000037' : '#540000'
    c.fillRect(d * Math.cos(a) + d * 0.19, d * 0.81 * Math.sin(a), w, w * 0.8)
  }
  // Stagger the folds of the lip and split off larger chips along one edge.
  for (const [radius, colour] of [
    [43, '#3c0000'],
    [34, '#420000'],
    [25, '#800000'],
  ] as const) {
    c.fillStyle = colour
    c.beginPath()
    for (let i = 0; i < 42; i++) {
      const a = (i * Math.PI) / 21
      const d = radius * (0.83 + 0.25 * roll() + 0.16 * Math.sin(a * 4) + 0.11 * Math.sin(a * 7))
      c.lineTo(1.2 * d * Math.cos(a), d * Math.sin(a))
    }
    c.fill()
  }
  for (let i = 0; i < 116; i++) {
    c.rotate(roll() * 6.28)
    c.fillStyle = roll() > 0.37 ? '#320000' : '#160015'
    c.fillRect(22 + 36 * roll() ** 2, 2, 3 + 13 * roll() ** 3, 1 + 5 * roll())
  }
  // Splits propagate in broken straight segments. A few branch away and
  // some join adjacent splits, leaving large transparent islands between.
  const line = (x: number, y: number, u: number, v: number, w: number) => {
    c.lineWidth = w
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(u, v)
    c.stroke()
  }
  c.strokeStyle = '#00f700'
  const previous: { x: number; y: number }[] = []
  for (let ray = 0; ray < 27; ray++) {
    const direction = ((ray + roll() * 0.73) * Math.PI * 2) / 27
    let x = 0,
      y = 0
    const length = 3 + Math.floor(roll() ** 1.3 * 11)
    for (let j = 0; j < length; j++) {
      const a = direction + 0.72 * (roll() - 0.5)
      const d = 11 + 8 * roll()
      const u = x + d * Math.cos(a),
        v = y + d * Math.sin(a)
      line(x, y, u, v, 0.6 + 1.45 * (1 - j / length) ** 2)
      const last = previous[j]
      if (last && roll() < (j < 3 ? 0.83 : 0.17)) line(u, v, last.x, last.y, 0.45 + 1.17 * roll())
      if (roll() < 0.29) {
        const b = a + (roll() < 0.5 ? -0.64 : 0.64)
        line(u, v, u + 24 * Math.cos(b), v + 24 * Math.sin(b), 0.88)
      }
      previous[j] = { x: u, y: v }
      x = u
      y = v
    }
    previous.length = length
  }
  const map = new T.CanvasTexture(atlas)
  map.anisotropy = 4
  return map
}

const count = 8
// A signed radius encodes both which side was hit and the blast size.
// Project onto the actual glass, enamel and livery surfaces in coach space.
// Depth testing, the wet-glass pass and the player's moving light still apply.
export const damageShader = `
  uniform vec4 strikes[${count}];
  uniform int strikeCount;
  uniform vec2 sealing;
  uniform sampler2D spall;
  uniform vec4 clampPose;
  uniform float heatLevel;
  void strikeSurface(vec3 p, float now, bool pane, inout vec4 albedo, inout vec3 glow, inout vec3 n) {
    if(abs(p.x)<1.22||abs(p.x)>1.36||abs(p.z)>3.15||p.y<.63||p.y>2.46)return;
    if(!pane && clampPose.z>=0. && clampPose.x*p.x>0. && p.y<1.56) {
      // The seal presses against the steel sill before two welds run down
      // the jaws. The bright pool and the sparks travel with the chassis.
      float t=clampPose.z;
      vec2 offset=vec2(abs(p.z-clampPose.y),p.y-1.453);
      float contact=length(max(abs(vec2(offset.x-.142,offset.y)) - vec2(.08,.085),0.));
      float shade=1.-.74*clampPose.w*smoothstep(.07,.15,t)*(1.-smoothstep(0.,.04,contact));
      albedo.rgb*=shade;
      glow*=shade;
      if(t<.74) {
        offset.x-=.224;
        float pool=length(offset+vec2(0.,.19*clamp((t-.15)/.31,0.,1.)-.095));
        float arc=smoothstep(.11,.15,t)*(1.-smoothstep(.46,.71,t))*(1.-smoothstep(1.45,1.555,p.y));
        float width=.056+max(0.,-offset.y)*.41;
        float stream=7.*offset.x/width;
        float strip=fract(floor(stream)*.618+sign(p.z-clampPose.y)*.37);
        vec2 ember=vec2(fract(stream)-.17-.6*strip,offset.y+.08+(t-.16)*(.35+strip*1.6));
        float spray=1.-smoothstep(.016,.062,length(ember*vec2(.44,1.)));
        float heat=2.95*exp(-pool*16.)+spray*max(0.,1.-abs(offset.x)/width);
        glow+=heatLevel*arc*(heat*vec3(1.,.32,.035)+vec3(2.6,3.6,4.)*exp(-pool*62.));
      }
    }
    if(strikeCount==0 && sealing.x==0.)return;
    float best=1.;
    float opacity=1.;
    vec2 uv=vec2(0.);
    vec4 mark=vec4(0.);
    for(int i=0;i<${count};i++) {
      if(i>=strikeCount+int(sealing.x))break;
      vec4 h=strikes[i];
      if(h.x*p.x<=0.)continue;
      vec2 local=(p.zy-h.zy)/abs(h.x);
      float d=dot(local,local);
      if(d<best) {
        best=d; uv=local; mark=h;
        opacity=i<strikeCount?1.:sealing.y;
      }
    }
    if(best>=1.)return;
    float r=sqrt(best);
    float age=max(0.,now-mark.w);
    float throb=heatLevel*exp(-age*7.)*(1.-smoothstep(.44,.97,r));
    vec2 axis=normalize(vec2(.3,fract(mark.y*31.+mark.z*3.7)-.5));
    vec2 st=mat2(axis.x,-axis.y,axis.y,axis.x)*uv;
    vec3 mask=texture2D(spall,.5+.5*st).rgb;
    vec4 base=albedo;
    vec3 lit=glow, plane=n;
    glow+=vec3(3.2,.63,.085)*throb*exp(-r*4.);
    if(pane) {
      if(mark.y<1.53)return;
      // Break up the transmitted light along one side of each crack.
      // A second, offset edge puts a dark bevel against the bright glint.
      float shadow=texture2D(spall,.5+.5*st+vec2(.002,.003)).g;
      float fracture=min(1.,mask.g*1.56);
      float frost=clamp(fracture+.39*smoothstep(.13,.52,mask.r),0.,1.);
      float hole=smoothstep(.29,.76,mask.r);
      albedo.a=mix(albedo.a,.97,min(1.,frost+shadow+hole));
      albedo.rgb=mix(albedo.rgb,vec3(.44,.62,.72),frost);
      glow+=vec3(.21,.36,.46)*frost*(1.-.91*hole);
      albedo.rgb*=1.-.9*max(hole,shadow*.95);
    } else {
      float exposed=smoothstep(.13,.31,mask.r);
      float crater=smoothstep(.38,.62,mask.r);
      float chip=exposed*(1.-crater);
      float edge=.49+.48*dot(uv,vec2(.65,.76))/max(.01,r);
      albedo.rgb*=1.-.91*mask.b;
      albedo.rgb=mix(albedo.rgb,vec3(.49,.47,.41)*edge,chip);
      albedo.rgb=mix(albedo.rgb,vec3(.004,.003,.002),crater);
      glow*=1.-.88*max(mask.b,exposed);
      glow+=chip*(vec3(.09,.11,.12)*edge+vec3(1.9,.24,.017)*heatLevel*exp(-age*2.5));
      n=normalize(n+mat3(viewMatrix)*vec3(0.,uv.y,uv.x)*(3.3*chip-3.1*mask.b));
    }
    if(opacity<1.) {
      albedo=mix(base,albedo,opacity);
      glow=mix(lit,glow,opacity);
      n=normalize(mix(plane,n,opacity));
    }
  }
`

export function coachDamage(owner: T.Group, probe: T.Texture | null, fallback: T.ShaderMaterial) {
  const uniforms = {
    strikes: { value: Array.from({ length: count }, () => new T.Vector4()) },
    strikeCount: { value: 0 },
    sealing: { value: new T.Vector2() },
    spall: { value: impactPrint() },
    clampPose: { value: new T.Vector4(0, 0, -1, 0) },
    heatLevel: { value: 1 },
  }
  // The procedural proxy shares a paint material with the parked cars.
  // Keep the fallback in that same pass, bounded to the coach's two sides.
  Object.assign(fallback.uniforms, uniforms, { proxyCoach: { value: true } })
  fallback.fragmentShader =
    damageShader +
    'uniform bool proxyCoach;\n' +
    fallback.fragmentShader.replace(
      'gl_FragColor=',
      `if(proxyCoach) {
       vec4 paint=vec4(color,1.);
       vec3 glow=vec3(0.),nrm=vec3(1.,0.,0.);
       strikeSurface(world-vec3(0.,0.,busPos),clock,world.y>1.47,paint,glow,nrm);
       color=paint.rgb+glow;
     }
     gl_FragColor=`,
    )
  let cam: T.Object3D | undefined
  let clampMaterial: T.MeshStandardMaterial | undefined
  const saddle = new T.Group()
  saddle.visible = false
  owner.add(saddle)
  const ready = model(owner, 'coach-damage', (asset) => {
    cam = asset.getObjectByName('CamLock')
    stationFinish(asset, probe)
    const plate = asset.getObjectByName('Saddle')
    if (plate instanceof T.Mesh) clampMaterial = plate.material
    saddle.add(asset)
  })
  return {
    ready,
    uniforms,
    update(m: Mission | undefined, time: number, detailed: boolean, reduced: boolean, ending: boolean) {
      fallback.uniforms.proxyCoach.value = !detailed
      uniforms.heatLevel.value = ending ? 0 : reduced ? 0.09 : 1
      const hits = m?.coachImpacts
      uniforms.strikeCount.value = hits?.length ?? 0
      const elapsed = m && m.repairAt >= 0 ? time - m.repairAt : -1
      let slot = 0
      function write(hit: Mission['coachImpacts'][number]) {
        const size = hit.heavy ? 0.55 : hit.y > 1.53 ? 0.394 : 0.311
        const radius = size * (0.92 + 0.15 * (Math.abs(hit.z * 7) % 1))
        uniforms.strikes.value[slot++].set(Math.sign(hit.x) * radius, hit.y, hit.z, hit.at)
      }
      if (hits) for (const hit of hits) write(hit)
      // Health is restored at input time. Fade only the marks this patch
      // sealed, from first contact to cam closure. Prioritise new damage.
      if (m && elapsed >= 0 && elapsed < 0.56) {
        for (const hit of m.recentCoachHits) {
          if (slot === count) break
          if (hit.sealedAt === m.repairAt) write(hit)
        }
      }
      uniforms.sealing.value.set(slot - uniforms.strikeCount.value, 1 - T.MathUtils.smoothstep(elapsed, 0.14, 0.56))
      saddle.visible = elapsed >= 0
      uniforms.clampPose.value.set(m?.repairSide ?? 1, m?.repairZ ?? 0, ending ? -1 : elapsed, cam ? 1 : 0)
      if (!m || !saddle.visible) return
      const ease = T.MathUtils.smoothstep
      const drop = 1 - ease(elapsed, 0, 0.14)
      const bounce = ease(elapsed, 0.14, 0.16) - ease(elapsed, 0.16, 0.2)
      saddle.position.set(m.repairSide * (1.309 + 0.103 * drop + 0.01 * bounce), 1.453 - 0.175 * drop, m.repairZ)
      saddle.rotation.set(-0.21 * drop, (m.repairSide * Math.PI) / 2, 0.14 * drop, 'YXZ')
      if (clampMaterial) {
        const amber = 0.083 * uniforms.heatLevel.value * (ease(elapsed, 0.11, 0.15) - ease(elapsed, 0.46, 0.71))
        clampMaterial.emissive.setRGB(amber, 0.38 * amber, 0.068 * amber)
      }
      if (cam) {
        const lock = ease(elapsed, 0.195, 0.46)
        cam.rotation.z = 1.31 * (1 - lock)
        cam.position.z = 0.009 * (1 - lock)
      }
    },
    dispose() {
      uniforms.spall.value.dispose()
    },
  }
}
