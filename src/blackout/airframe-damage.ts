import * as T from 'three'
import type { Enemy } from './mission'

// Project yaw-local hit directions into the assembled drone once, before the
// gimbal and arms move. The strike then follows its own panel while banking,
// folding or passing between detailed and substitute geometry. The coordinates
// are shared by all copies of a part, including the mirrored specialist pylons.
export function fitArmor(frame: T.Group) {
  const sites = Array.from({ length: 3 }, () => new T.Vector4(0, 0, 0, -1))
  const depth = new T.Vector3()
  const attached = new Set<T.Material>()
  const p = new T.Vector3()
  frame.updateMatrixWorld(true)
  frame.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    const g = o.geometry as T.BufferGeometry
    const m = o.material
    if (!(m instanceof T.MeshStandardMaterial || m instanceof T.MeshPhongMaterial)) return
    if (!g.hasAttribute('assembly')) {
      const vertex = g.getAttribute('position')
      const bind = new T.Int16BufferAttribute(new Int16Array(vertex.count * 3), 3, true)
      const mirror = o.matrixWorld.determinant() < 0 ? -1 : 1
      for (let i = 0; i < vertex.count; i++) {
        p.fromBufferAttribute(vertex, i).applyMatrix4(o.matrixWorld)
        bind.setXYZ(i, p.x * mirror, p.y, p.z)
      }
      g.setAttribute('assembly', bind)
    }
    if (attached.has(m)) return
    attached.add(m)
    // Preserve the specialist's emissive range ticks and shader cache key.
    const previous = m.onBeforeCompile
    const key = m.customProgramCacheKey() + '/armor'
    m.customProgramCacheKey = () => key
    m.onBeforeCompile = (s, renderer) => {
      previous.call(m, s, renderer)
      s.uniforms.scars = { value: sites }
      s.uniforms.motorDepth = { value: depth }
      s.vertexShader =
        'attribute vec3 assembly; varying vec3 panel;\n' +
        s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        panel=assembly;
        panel.x*=sign(determinant(mat3(modelMatrix)));`,
        )
      s.fragmentShader =
        'uniform vec4 scars[3]; uniform vec3 motorDepth; varying vec3 panel;\n' +
        s.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
        if(scars[0].w>=0.){
          vec3 dir=panel*inversesqrt(max(dot(panel,panel),.0001));
          float nearest=1.,impact=0.,rotor=0.;
          vec3 contact=vec3(0.);
          for(int i=0;i<3;i++){
            vec3 d=dir-scars[i].xyz;
            if(motorDepth[i]>0.) d=(panel-scars[i].xyz*motorDepth[i])*1.74;
            float r=dot(d,d);
            if(scars[i].w>=0. && r<nearest){
              nearest=r;
              impact=scars[i].w;
              rotor=motorDepth[i];
              contact=d;
            }
          }
          // Exposed metal lip, torn enamel and baked soot. Only the
          // most recent strike is hot. Older pits remain dark.
          if(nearest<.32){
            vec3 grain=rotor>0.?panel:dir;
            float pitch=dot(grain,vec3(123.,144.,87.));
            float grit=sin(pitch)*sin(dot(grain,vec3(75.,-156.,-271.)));
            float d=sqrt(nearest)+.024*grit+.011*sin(pitch*4.);
            if(rotor>0.){
              // A crushed bracket leaves a narrow radial tear, even when
              // the round travelled nearly parallel to the outer wall.
              float lip=sin(dot(contact,vec3(43.,116.,81.)))*sin(dot(contact,vec3(76.,32.,-110.)));
              d=sqrt(nearest)+.008*lip+.005*grit;
            }
            float pit=1.-smoothstep(.057,.089,d);
            float edge=1.-smoothstep(.006,.029,abs(d-.087+.01*grit));
            float soot=1.-smoothstep(.13,.48,d);
            float bare=1.-smoothstep(.12,.213+.037*grit,d);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.009,.007,.008),.87*soot);
            diffuseColor.rgb+=vec3(.24,.27,.3)*(bare+.94*edge)*(.76+.25*grit)*(1.-pit);
            diffuseColor.rgb*=1.-.92*pit;
            #ifdef STANDARD
              roughnessFactor=mix(roughnessFactor,.91-.61*edge,soot);
              metalnessFactor=mix(metalnessFactor,edge,soot);
            #endif
            totalEmissiveRadiance*=1.-.88*soot;
            if(rotor>0.){
              vec2 q=contact.xy+contact.z*vec2(.65,-.74);
              float a=atan(q.y,q.x);
              float split=abs(sin(a*3.+.7*sin(a*5.)+.18*sin(47.*d)));
              float tear=1.-smoothstep(.015,.035,split*d);
              float rim=1.-smoothstep(.001,.013,abs(d-.078-.013*sin(7.*a)));
              float cavity=1.-smoothstep(.054,.08,d+.012*sin(7.*a));
              float cut=tear*(1.-smoothstep(.068,.175,d));
              diffuseColor.rgb*=1.-.92*max(cavity,cut);
              diffuseColor.rgb+=vec3(.65,.68,.71)*rim*(.51+.49*cos(a-1.5));
              totalEmissiveRadiance*=1.-.94*cavity;
              totalEmissiveRadiance+=vec3(1.,.082,.006)*(
                .087*cavity+.49*cut*cut+1.35*rim*max(0.,sin(5.*a+d*28.+.25*grit)));
            }
            totalEmissiveRadiance+=vec3(.097,.109,.123)*edge
              +vec3(1.,.139,.011)*impact*(.69*soot+1.16*bare+2.72*edge);
          }
        }`,
        )
    }
  })
  return (e: Enemy, reducedFlashes: boolean) => {
    const hits = e.shellHits
    const hot = reducedFlashes ? undefined : hits?.at(-1)
    for (let i = 0; i < sites.length; i++) {
      const mark = hits?.[i]
      depth.setComponent(i, mark?.motorDepth ?? 0)
      if (!mark) sites[i].w = -1
      else sites[i].set(mark.x, mark.y, mark.z, mark === hot && mark.x === e.impactSide ? e.damage : 0)
    }
  }
}

// Dents flex the suspension. Direct hits on a rotor also reduce
// flight authority and leave that mount bent after old scars roll off.
export function ductDamage(e: Enemy, side: number, reduced: boolean) {
  const impaired = (e.motorDamage ?? 0) & (side < 0 ? 1 : 2)
  const damage = impaired ? 0.68 : 0
  if (!e.shellHits) return damage
  let bends = 0
  for (const hit of e.shellHits) {
    if (side * hit.x <= 0.39) continue
    // The hinge buckles over two frames at 60 Hz. Leave older bends
    // undisturbed if a second pellet strikes the same side.
    const active = !reduced && hit === e.shellHits.at(-1) && e.impactSide === hit.x
    const bend = active ? T.MathUtils.smoothstep(1 - e.damage, 0, 0.28) : 1
    bends += (0.47 + 0.35 * Math.abs(hit.x)) * bend
  }
  return Math.min(1, Math.max(damage, bends))
}

// Use the same 1/7 s impulse clock as the simulation. A glancing shot
// drives only the struck side aft, then the suspension rebounds. Do not
// replay a previous dent when the next round hits the glass.
export function mountKick(e: Enemy, side: number) {
  const hit = e.shellHits?.at(-1)
  if (!e.damage || !hit || hit.x !== e.impactSide || hit.x * side <= 0.39) return 0
  return Math.abs(hit.x) * Math.sin((1 - e.damage) * 10) * e.damage * e.damage
}

// Keep an old chip on the sensor when the next shot hits the hull. The
// extra component is a temporary iris response, never stored in the pool.
export function glassDamage(e: Enemy, fracture: T.Vector3, reduced: boolean) {
  const hit = e.lensHit
  if (!hit) return fracture.set(0, 0, 0)
  const shell = e.shellHits?.at(-1)
  const pulse = reduced || (shell && shell.x === e.impactSide) ? 0 : e.damage
  return fracture.set(hit.x, hit.y, 1 + pulse)
}

// Break the cover glass without obscuring the optical charging gauge.
export const fractureGlass = `
  vec3 fractureGlass(vec3 color,vec2 q,vec3 fracture,float glint){
    if(fracture.z>.5){
      vec2 delta=q-fracture.xy;
      float f=length(delta);
      float angle=atan(delta.y,delta.x);
      float grain=sin(angle*7.+1.8)*.93+sin(angle*3.)*.57;
      float crack=angle*6.+grain+sin(f*14.+grain*13.)*.18+sin(f*40.+angle)*.062;
      float edge=abs(sin(crack));
      float seam=(1.-smoothstep(.008,.036+fwidth(f),edge*f))*(1.-smoothstep(.25,1.54,f));
      float star=1.-smoothstep(.035,.176,f+.019*grain);
      // Split a few of the long cracks at the edge of the impact cone.
      // Thin lines soften with distance rather than strobing inside the optic.
      float fork=abs(sin(crack+max(0.,f-.19)*(1.67+grain)));
      float split=(1.-smoothstep(.001,.013+fwidth(f),fork*f))*smoothstep(.2,.32,f)*(1.-smoothstep(.42,.98,f));
      float rim=1.-smoothstep(.008,.032+fwidth(f),abs(f-.126+.021*grain));
      float breakage=max(seam,.68*split);
      float pulse=fracture.z-1.;
      float cone=1.-smoothstep(.27,.81,length(q));
      color*=1.-.93*star;
      color*=1.-.43*breakage;
      color*=1.-cone*(.37+.49*pulse);
      color+=vec3(.47,.73,.88)*(.89*breakage+.11*star+.38*rim)*(.81+.45*glint+1.4*pulse);
    }
    return color;
  }`
