import * as T from 'three'
import type { Fit } from './bridge-warden'
import { cellX, cellY, clamp, releaseDepth, type Mission } from './mission'

// The igniter and the nose move in the launcher's local space. After
// release, the airborne missile and trail use the simulation's world arc.
export function magazine(pod: T.Group, side: number, fit: Fit) {
  const nose = new T.ConeGeometry(0.133, 0.32, 12)
  nose.rotateX(Math.PI / 2)
  const seats = new T.InstancedMesh(nose, new T.MeshPhongMaterial({ color: 0xc14419 }), 6)
  seats.name = 'Warden rounds ' + side
  seats.frustumCulled = false
  seats.instanceMatrix.setUsage(T.DynamicDrawUsage)
  pod.add(seats)
  fit('Seeker', pod, seats)

  // Encode the six pyrotechnic rings and their brief pressure cones
  // together. Geometry outside the active cup collapses in the vertex
  // stage, avoiding twelve full-size transparent surfaces at rest.
  const light = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    vertexShader: `
      varying vec2 p;
      varying vec3 heat;
      void main(){
        heat=instanceColor;
        p=position.xy;
        float halo=1.+4.2*heat.y;
        vec3 pt=vec3(p*halo,.302*heat.y);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(pt,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      varying vec3 heat;
      void main(){
        float r=length(p);
        float rho=r*(1.+4.2*heat.y);
        float edge=min(.15,max(.012,fwidth(rho)));
        float slot=atan(p.y,p.x+.0001);
        float notch=smoothstep(.1,.42,abs(cos(slot*2.)));
        float band=1.-smoothstep(.051,.064+edge,abs(rho-.637));
        float vent=exp(-abs(rho-.606)*8.);
        float fuse=pow(max(.0,1.-rho),2.);
        float plume=exp(-6.*r)*(1.-smoothstep(.65,.98,r));
        float facet=.88+.12*sin(slot*7.+r*15.+heat.z*13.);
        vec3 ember=vec3(1.,.12,.018);
        vec3 hot=mix(ember,vec3(1.9,.99,.26),heat.x);
        vec3 c=hot*(notch*band*(.09+2.*heat.x)+vent*(.64*heat.x+.25*heat.z));
        c+=vec3(1.,.26,.038)*heat.z*(1.35*fuse+vent*.22);
        c+=heat.y*(vec3(8.5,3.1,.75)*plume*facet+vec3(5.,4.,2.)*exp(-r*11.));
        gl_FragColor=vec4(c,1.);
      }`,
  })
  light.forceSinglePass = true
  const lamps = new T.InstancedMesh(new T.PlaneGeometry(0.574, 0.574), light, 6)
  lamps.frustumCulled = false
  const matrix = new T.Matrix4()
  const color = new T.Color()
  for (let i = 0; i < 6; i++) {
    lamps.setMatrixAt(i, matrix.makeTranslation(cellX(i), cellY(i), 0.855))
    lamps.setColorAt(i, color.setScalar(0))
  }
  lamps.instanceColor!.setUsage(T.DynamicDrawUsage)
  pod.add(lamps)

  return (m: Mission, reduced: boolean) => {
    const slide = T.MathUtils.smoothstep
    let kick = 0
    seats.count = 0
    for (let i = 0; i < 6; i++) {
      const when = m.ports[i + (side > 0 ? 6 : 0)]
      // The first round primes while the bank rises at 66%. Later
      // rails are fed by the actual launch schedule, including on retry.
      const opening = i === 0 && side > 0 && when === -Infinity && m.bossPhase === 1 && m.time - m.breachAt < 0.35
      const age = opening ? m.time - m.breachAt - 0.35 : m.time - when
      let prime = 0, flare = 0, spent = 0
      if (age < 0) {
        prime = slide(age, -0.27, 0)
      } else if (age < 1.68) {
        flare = 1 - slide(age, 0.014, 0.157)
        spent = (1 - slide(age, 0.1, 1.43)) * (1 - flare)
        kick = Math.max(kick, slide(age, 0, 0.041) * (1 - slide(age, 0.041, 0.25)))
      }
      if (age < 0 || age >= 1.42) {
        const travel = slide(age, 1.42, 1.69)
        const depth = age < 0 ? 0.788 + (releaseDepth - 0.788) * prime : 0.51 + 0.278 * travel
        seats.setMatrixAt(seats.count++, matrix.makeTranslation(cellX(i), cellY(i), depth))
      }
      lamps.setColorAt(i, color.setRGB(prime, reduced ? 0.16 * flare : flare, clamp(spent)))
    }
    seats.instanceMatrix.needsUpdate = lamps.instanceColor!.needsUpdate = true
    return kick * (reduced ? 0.38 : 1)
  }
}
