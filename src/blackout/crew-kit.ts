import * as T from 'three'
import { model, stationFinish } from './asset'
import { artwork, Batch, canvas, finish } from './bridge-mesh'
import type { walker } from './evacuees'

const { smoothstep: ease } = T.MathUtils

// Sweep a narrow stripe across the actual deformed surface. A beam aimed
// through a bent elbow would miss the sleeve if evaluated in bind space.
function scanSurface(material: T.Material, line: T.Vector2, locks: T.Vector4[]) {
  const previous = material.onBeforeCompile
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    shader.vertexShader =
      'varying vec3 vest;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n vest=(modelMatrix*vec4(transformed,1.)).xyz;',
      )
    shader.uniforms.line = { value: line }
    shader.uniforms.locks = { value: locks }
    shader.fragmentShader =
      'varying vec3 vest; uniform vec2 line; uniform vec4 locks[3];\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float d=abs(vest.y-line.x);
        float pulse=(1.-smoothstep(.004,.009+fwidth(vest.y),d))+.25*exp(-d*21.);
        outgoingLight += line.y * pulse * vec3(1.13,.044,.014);
        // Tint the folded fabric near the actual laser endpoint. Charge
        // narrows the beam, so a shielding glove intercepts the reflection.
        for (int i=0; i<3; i++){
          vec4 spot=locks[i];
          if(spot.w<=0.)continue;
          vec3 delta=vest-spot.xyz;
          float falloff=dot(delta,delta);
          float hot=exp(-falloff*(13.+19.*spot.w));
          float edge=max(0., 1.-5.6*falloff);
          outgoingLight += (.16+.84*spot.w) * vec3(.72,.049,.012) * (hot+.17*edge);
        }
        #include <opaque_fragment>`,
      )
  }
}

type Person = ReturnType<typeof walker>
export function crewKit(
  scene: T.Scene,
  probe: T.Texture | null,
  cast: Person[],
  key: T.Group,
  lock: T.Group,
  suits: Promise<unknown>,
) {
  const led = new T.MeshBasicMaterial()
  const locks = cast.map(() => new T.Vector4(0, 0, 0, 0))
  const line = new T.Vector2()
  // The medics share their material after loading. Wrap its existing visor
  // shader once. The proxy has a separate material for each uniform.
  const dressed = new Set<T.Material>()
  function illuminate() {
    for (const actor of cast) {
      const mat = actor.mesh.material
      if (dressed.has(mat)) continue
      dressed.add(mat)
      scanSurface(mat, line, locks)
      mat.needsUpdate = true
    }
  }
  illuminate()
  void suits.then(illuminate)
  const halo = canvas(64, 64)
  const bloom = halo.createRadialGradient(32, 32, 0, 32, 32, 32)
  bloom.addColorStop(0, '#fff')
  bloom.addColorStop(0.24, '#ffffffaa')
  bloom.addColorStop(0.52, '#ffffff3a')
  bloom.addColorStop(1, '#fff0')
  halo.fillStyle = bloom
  halo.fillRect(0, 0, 64, 64)
  const indicator = new T.SpriteMaterial({ map: artwork(halo), blending: T.AdditiveBlending, depthWrite: false })
  const emitter = new T.CylinderGeometry(0.014, 0.033, 1, 10, 1, true)
  const link = new T.ShaderMaterial({
    uniforms: { phase: { value: 0 }, power: { value: 1 } },
    blending: T.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    vertexShader: `varying float t;
      void main(){t=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying float t;
      uniform float phase,power;
      void main(){
        float readout=abs(fract(t*.85-phase)-.5);
        float alpha=.093+.31*exp(-readout*43.)+.52*exp(-t*17.)+.2*pow(t,9.);
        gl_FragColor=vec4(1.,.12,.027,alpha*power);
        #include <colorspace_fragment>
      }`,
  })
  const simple = new T.CylinderGeometry(0.073, 0.073, 0.055, 14)
  const receivers = cast.map(({ mesh }, index) => {
    const sleeve = mesh.skeleton.bones[index === 0 ? 7 : 12]
    const mount = new T.Group()
    mount.name = 'ResponderBand' + index
    mount.position.y = -0.205
    const proxy = new T.Mesh(simple, led)
    const glow = new T.Sprite(indicator)
    glow.scale.setScalar(0.31)
    mount.add(proxy, glow)
    sleeve.add(mount)
    const beam = new T.Mesh(emitter, link)
    const target = new T.Vector3()
    const origin = new T.Vector3([-1.44, 0.288, 1.44][index], 2.51, 0)
    scene.add(beam)
    return { proxy, beam, target, origin, mount }
  })
  // Retain both grip surfaces while the detailed ramp is streaming.
  const rail = new Batch()
  for (const x of [-0.817, 0.817]) {
    rail.beam([x, 0.48, -29.656], [x, 1.285, -29.595], 0.041, 0.041, 0xdc9225)
    rail.beam([x, 1.285, -29.595], [x, 0.976, -28.758], 0.046, 0.046, 0x302c28)
    rail.beam([x, 0.976, -28.758], [x, 0.12, -28.705], 0.041, 0.041, 0xdc9225)
  }
  const grab = rail.mesh(finish())
  scene.add(grab)
  const ready = model(scene, 'crew-kit', (kit) => {
    stationFinish(kit, probe)
    const route = kit.getObjectByName('Key04')
    const socket = kit.getObjectByName('RouteSwitch')
    const rails = kit.getObjectByName('RampRails')
    const band = kit.getObjectByName('ScanBand')
    if (!route || !socket || !rails || !band) throw Error('Missing rescue equipment')
    band.traverse((o) => {
      if (o instanceof T.Mesh && o.material.name === 'Receiver') o.material = led
    })
    grab.visible = key.children[0].visible = lock.children[0].visible = false
    key.add(route)
    lock.add(socket)
    rails.position.z = -30
    scene.add(rails)
    for (const [i, { proxy, mount }] of receivers.entries()) {
      proxy.visible = false
      mount.add(i === 0 ? band : band.clone())
    }
  })
  const up = new T.Vector3(0, 1, 0)
  function update(time: number, stage: number, defending: number, confirmed: boolean) {
    const active = stage === 0 ? 1 : stage === 1 ? 1 - ease(defending, 0, 0.87) : 0
    const pulse = 0.91 + 0.09 * Math.sin(6 * time)
    line.set(2.56 * (0.52 + 0.44 * Math.sin(time * 2.68)), active)
    link.uniforms.phase.value = -time * 0.91
    link.uniforms.power.value = active
    if (confirmed) led.color.setRGB(0.06, 2.73, 1.02)
    else led.color.setRGB(3.37 * pulse, stage === 1 ? 0.62 : 0.045, 0.015)
    indicator.color.copy(led.color).multiplyScalar(0.28)
    for (const { target, origin, mount, beam } of receivers) {
      beam.visible = active > 0
      if (!beam.visible) continue
      mount.getWorldPosition(target)
      beam.position.lerpVectors(target, origin, 0.5)
      beam.scale.y = target.subVectors(origin, target).length()
      beam.quaternion.setFromUnitVectors(up, target.normalize())
    }
  }
  return { ready, update, locks }
}
