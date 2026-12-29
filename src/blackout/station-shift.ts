import * as T from 'three'
import { holdAppearance, model } from './asset'
import { radio, relays } from './mission'
import { powerShader, type PowerUniforms } from './station-lighting'

// The platform's original shift sheet stays on the column underneath the case.
// The clock, battery bank, train position and muzzle come from the platform.
export function fitNightShift(scene: T.Scene, grid: PowerUniforms, camera?: T.PerspectiveCamera) {
  const root = new T.Group()
  root.name = 'Haejin / night shift'
  scene.add(root)
  const receiver = { value: 0 }
  const ready = model(root, 'shift', (kit) => {
    const board = kit.getObjectByName('ShiftCase')
    const desk = kit.getObjectByName('NightDesk')
    const card = kit.getObjectByName('RelayCard')
    if (!board || !desk || !card) throw Error('Missing shift fittings')
    board.position.set(-4.5, 1.565, 24.437)
    desk.position.set(radio.x, 0.795, radio.z)
    card.position.set(relays[0].x + 0.62, 1.36, relays[0].z + 0.176)
    card.rotation.y = Math.PI / 2
    kit.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      part.layers.disable(7)
      const m = part.material as T.MeshStandardMaterial
      if (m.map) m.map.anisotropy = 4
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, grid, { receiver, indicator: { value: m.name === 'Indication' } })
        shader.vertexShader =
          powerShader +
          'uniform float receiver; uniform bool indicator; varying vec3 returnLight; varying vec2 bay;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec3 p=(modelMatrix*vec4(position,1.)).xyz;
            bay=powerAt(p.xz);
            returnLight=vec3(.82,.64,.36)*flare(p);
            if(indicator){
              // The left and right windows monitor the actual banks, the
              // amber window the approaching carriage, including roll-through.
              float live=powerAt(vec2(position.x<-.05 ? -6.8 : 6.5,24.)).x;
              bool arrival=position.x>.18;
              if(arrival) live=smoothstep(-115.,-105.,carriage)*(1.-smoothstep(55.,74.,carriage));
              returnLight+=mix(vec3(.065,.015,.008),arrival?vec3(3.,1.22,.22):vec3(.14,2.5,1.47),live);
            }else if(p.z>22.){
              float wash=exp(-abs(position.x)*2.-abs(.24-position.y)*3.7);
              returnLight+=vec3(1.,.79,.57)*(.19+.67*wash)*(bay.y+.53*bay.x);
              if(position.y>.25 && position.y<.263) returnLight+=vec3(1.6,1.27,.72)*(bay.x+bay.y);
            }else if(p.z>0.){
              // Once A is live the fan lifts only the loose corner of the
              // inspection slip. The clips and the backing stay fixed.
              float edge=step(.006,position.z)*step(position.x,.124)*smoothstep(-.04,.12,position.x)*smoothstep(.07,.17,-position.y);
              transformed.z+=edge*.009*arcs*bay.x*sin(circuit.w*7.+position.y*21.);
              returnLight+=vec3(.97,.65,.32)*(.26*bay.y+.14*bay.x);
            }else{
              // Low cyan bounce from the radio during Yunji's transmission.
              vec3 d=position-vec3(0.,.245,.072);
              float bounce=max(0.,1./(1.+dot(d,d)*18.)-.12)*receiver;
              returnLight+=vec3(.19,.68,.76)*bounce+vec3(.37,.29,.22)*(.71-.47*bay.x);
            }`,
          )
        shader.fragmentShader =
          'varying vec3 returnLight; varying vec2 bay;\n' +
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            totalEmissiveRadiance+=returnLight*diffuseColor.rgb;
            #ifdef USE_NORMALMAP
              // Long, soft reflections of the overhead tubes on painted metal.
              vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
              float strip=exp(-abs(ray.x-.29)*14.)*smoothstep(.31,.88,ray.y);
              float rim=exp(-abs(ray.x+.61)*12.-abs(ray.y-.4)*5.);
              totalEmissiveRadiance+=(vec3(.27,.36,.42)*strip*(.22+.78*bay.x)
                +vec3(.36,.082,.037)*rim*bay.y)*(.63+.37*diffuseColor.rgb);
            #endif`,
          )
      }
    })
    root.add(board, desk, card)
  })
  return {
    ready,
    update(transmission: number | null) {
      const t = transmission ?? -1
      const gate = T.MathUtils.smoothstep(t, 0.025, 0.073) * (1 - T.MathUtils.smoothstep(t, 0.9, 1))
      receiver.value = transmission === null ? 0 : 0.26 + 0.86 * gate
      if (!camera) return
      if (!root.children.length) {
        // On slow connections keep a clean radio close-up until the shot cuts.
        holdAppearance(root, t >= 0)
        return
      }
      // Keep a longer range while looking through a sight.
      const reach = 24 * Math.max(1, 66 / camera.fov)
      for (const part of root.children) {
        const far = reach + (part.visible ? 3 : 0)
        part.visible = part.position.distanceToSquared(camera.position) < far * far
      }
    },
  }
}
