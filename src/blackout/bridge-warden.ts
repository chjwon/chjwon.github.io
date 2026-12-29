import * as T from 'three'
import { model } from './asset'

// The exported assemblies have their origins on the existing joints. Keep
// the ballistic / collapse timelines independent of which model is drawn.
export type Fit = (part: string, pivot: T.Group, ...proxy: T.Object3D[]) => void

export function warden(scene: T.Scene, probe: T.Texture | null, lamps: T.MeshBasicMaterial) {
  const joints: { name: string; pivot: T.Group; proxy: T.Object3D[] }[] = []
  const fit: Fit = (part, pivot, ...proxy) => joints.push({ name: 'Warden_' + part, pivot, proxy })
  const damage = { value: 0 }
  const temperature = { value: 0 }
  const hit = { value: 0 }
  const ready = model(scene, 'warden', (asset) => {
    // Validate the entire rig before changing a single visible mesh.
    const hardware = joints.map(({ name }) => {
      const node = asset.getObjectByName(name)
      if (!node) throw Error('Missing joint ' + name)
      return node
    })
    const surfaces = new Set<T.MeshStandardMaterial>()
    asset.traverse((o) => {
      if (!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial)) return
      if (o.material.name === 'Warden_Emitter') {
        o.material.dispose()
        o.material = lamps
      } else surfaces.add(o.material)
    })
    for (const m of surfaces) {
      m.envMap = probe
      m.envMapIntensity = 0.89
      if (m.map) m.map.anisotropy = 4
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { damage, temperature, hit })
        s.vertexShader =
          'varying vec3 panel;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panel=position;')
        s.fragmentShader =
          'varying vec3 panel;uniform float damage,temperature,hit;\n' +
          s.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `
          #include <emissivemap_fragment>
          // Heat travels out from the vents. Scorch marks and hairline
          // fractures stay attached to each plate as the pod rotates.
          float grit=texture2D(map,panel.xy*.48+panel.z*.32).r;
          vec3 p=panel+vec3(.24*panel.y,.39*panel.x,0.);
          float vein=abs(sin(p.y*8.+sin(p.x*27.)*.23+sin(p.x*9.)*.42+.77*grit));
          float ash=(1.-smoothstep(.0,.83,vein+.62*grit))*damage;
          diffuseColor.rgb*=1.-.91*ash;
          float split=1.-smoothstep(.01,.079,vein);
          float ember=split*damage*damage*(1.-smoothstep(.34,.76,grit));
          totalEmissiveRadiance+=vec3(.96,.079,.005)*ember*(1.12+temperature);
          totalEmissiveRadiance+=vec3(.75,.17,.043)*hit;
          `,
          )
      }
    }
    joints.forEach(({ pivot, proxy }, i) => {
      const seats = proxy[0]
      const nose = hardware[i]
      if (seats instanceof T.InstancedMesh && nose instanceof T.Mesh) {
        // A pair of six-place magazines shares the single Blender nose.
        // Keep the current transforms when a decoded model replaces a proxy.
        seats.geometry.dispose()
        seats.material.dispose()
        seats.geometry = nose.geometry
        seats.material = nose.material
        return
      }
      for (const element of proxy) element.visible = false
      // Clones share both the decoded geometry and the two PBR surfaces.
      pivot.add(hardware[i].clone())
    })
  })
  return {
    fit,
    ready,
    update(stress: number, heat: number, flash: number) {
      damage.value = stress
      temperature.value = heat
      hit.value = flash
    },
  }
}
