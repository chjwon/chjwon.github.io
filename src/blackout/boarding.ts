import * as T from 'three'
import { model, stationFinish } from './asset'

// Rear doors at Exit 4. The Korean plates and grab rails remain independent
// of this kit, so they work with both the open coach and the fallback.
export function loadingBay(scene: T.Scene, probe: T.Texture | null, proxy: T.Mesh[]) {
  const fallback: T.Object3D[] = [...proxy]
  const bus = new T.Group()
  bus.name = 'Open07'
  bus.position.z = -30
  bus.visible = false
  scene.add(bus, ...fallback)
  for (const part of fallback) part.visible = false
  const clock = { value: 0 }, calm = { value: 0 }
  let detail = false, openBay = false
  const ready = model(bus, 'boarding', (asset) => {
    for (const key of ['BayDoors', 'FoldingDeck', 'CareCabin', 'Dock']) {
      if (!asset.getObjectByName(key)) throw Error('Incomplete boarding deck')
    }
    stationFinish(asset, probe)
    asset.traverse((part) => {
      if (!(part instanceof T.Mesh)) return
      // Static contact is baked in Blender. Keep the stage's moving
      // shadow map for hands, patients and equipment in the aisle.
      part.layers.disable(7)
      const mat = part.material as T.MeshStandardMaterial
      const lamp = mat.name === 'WardLamps'
      mat.envMapIntensity = mat.name === 'Alloy' ? 0.57 : 0.24
      if (mat.normalMap) mat.normalMap.anisotropy = 4
      mat.customProgramCacheKey = () => 'loading-' + (lamp ? 'lamp' : 'panel')
      mat.onBeforeCompile = (s) => {
        s.uniforms.bayTime = clock
        s.uniforms.softLight = calm
        s.vertexShader = 'varying vec3 bay;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n bay=position;')
        s.fragmentShader = 'varying vec3 bay;uniform float bayTime,softLight;\n' +
          s.fragmentShader.replace('#include <emissivemap_fragment>', `
            #include <emissivemap_fragment>
            vec3 q=abs(bay);
            float side=sign(bay.x);
            float beacon=mix(pow(max(0.,sin(8.3*bayTime*side)),4.),.21,softLight);
            vec3 emergency=side>0.?vec3(.03,.32,1.):vec3(1.,.052,.013);
            ${lamp ? `
              float brightness=bay.y>2.87 ? .34+beacon*7. : bay.y>2.39 ? 2.93 : q.x>1. ? 2.2 : 1.51;
              totalEmissiveRadiance+=brightness*diffuseColor.rgb;
            ` : `
              vec3 n=inverseTransformDirection(normal,viewMatrix);
              float top=exp(-abs(q.x-.52)*1.62);
              float aisle=(1.-smoothstep(1.04,1.24,q.x))*smoothstep(-.16,.7,-bay.z);
              float edge=exp(-abs(q.x-1.125)*5.6-abs(q.y-1.24)*1.79-q.z*3.5);
              float stripe=exp(-abs(q.x-.71)*14.-q.y*.26);
              float stepLight=stripe*smoothstep(.02,.37,bay.z)*(1.-smoothstep(.53,.71,q.y));
              vec3 local=vec3(.84,.67,.46)*(top*.49+.59*stepLight+.09)*max(0.,n.y);
              local+=vec3(1.,.69,.45)*(.45+max(0.,.94*n.y-.42*n.x*side))*aisle;
              local+=vec3(.058,.7,.73)*exp(-abs(q.y-.68)*8.)*aisle;
              local+=vec3(1.29,.04,.01)*edge+emergency*beacon*.53*exp(-q.z*.75-abs(q.y-2.94)*1.66);
              // The two rear panes reflect narrow ceiling luminaires.
              // Compare in coach-local coordinates to leave the signs clear.
              if (bay.z>.214 && bay.z<.219 && q.x>1.37 && q.x<2.15 && bay.y>1.49 && bay.y<2.45) {
                vec3 eye=inverseTransformDirection(-normalize(vViewPosition),viewMatrix);
                vec3 ray=reflect(eye,normalize(mix(vec3(0.,0.,1.),n,.26)));
                float hit=bay.x+ray.x*(3.4-bay.y)/max(.15,ray.y);
                float beam=1.-smoothstep(.04,.17,abs(abs(hit)-1.97));
                float glass=beam*smoothstep(.17,.46,ray.y);
                totalEmissiveRadiance+=vec3(.15,.19,.22)*max(ray.y,0.)+vec3(.34,.28,.19)*glass;
              }
              totalEmissiveRadiance+=local*(diffuseColor.rgb+.045);
              diffuseColor.rgb*=.67+.33*smoothstep(.45,.86,q.y);
            `}
          `)
      }
    })
    bus.add(asset)
    detail = true
    bus.visible = openBay
    for (const part of fallback) part.visible = false
  })
  return {
    bus,
    ready,
    // The shutter kit includes a second set of doors for the basic coach.
    // Register them in either load order and retain the shutter kit as owner.
    registerTrim(trim: T.Object3D) {
      trim.visible = !detail && openBay
      fallback.push(trim)
    },
    get detailed() { return detail },
    update(time: number, open: number, reduce: boolean) {
      clock.value = time
      calm.value = Number(reduce)
      openBay = open > 0
      bus.visible = detail && openBay
      for (const part of fallback) part.visible = !detail && openBay
    },
  }
}
