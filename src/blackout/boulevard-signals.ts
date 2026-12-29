import * as T from 'three'
import { model, releaseModel } from './asset'

const parts = ['LaneSignal', 'RoadLamp', 'RouteGantry'] as const
export type SignalSite = [part: (typeof parts)[number], x: number, y: number, z: number, live: boolean, yaw?: number]

// Each head and its opposite share one casting. The local UV islands pick
// out the polished reflectors, arrow, red hood lining and three lamp trays.
// Integrate the LED pattern to a constant beyond its sampling distance.
function enamel(noise: T.Texture) {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: { noise: { value: noise } },
    vertexShader: `
      varying vec3 world, tint, normalW;
      varying vec2 optic;
      varying float power;
      void main(){
        mat4 placement = modelMatrix * instanceMatrix;
        world = (placement * vec4(position,1.)).xyz;
        normalW = mat3(placement)*normal;
        tint = color.rgb;
        optic = vec2(uv.x, 1.-uv.y);
        power = instanceColor.r;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D noise;
      varying vec3 world, tint, normalW;
      varying vec2 optic;
      varying float power;
      float diode(vec2 q){
        vec2 cell=fract(q)-.5;
        float px=max(fwidth(q.x),fwidth(q.y));
        float unit=1.-smoothstep(.18,.46,length(cell));
        return mix(unit,.35,smoothstep(.08,.8,px));
      }
      void main(){
        vec3 n=normalize(normalW), eye=cameraPosition-world;
        float d=length(eye);
        vec3 v=eye/d;
        float rim=1.-max(dot(v,n),0.);
        vec3 r=reflect(-v,n);
        float streetZ=mod(world.z+10.+16.*step(world.x,0.),32.)-16.;
        vec3 l=vec3(11.02*sign(world.x)-world.x,7.928-world.y,-streetZ);
        float lamp=1./(1.+dot(l,l)*.021);
        vec3 lit=vec3(.11,.155,.21)+vec3(.21,.31,.4)*max(0.,n.y);
        lit+=vec3(.94,.79,.6)*lamp*max(0.,dot(n,normalize(l)));
        vec2 paint=(world.xz+vec2(world.y*.42,world.y))*.083;
        vec3 wet=texture2D(noise,paint).rgb;
        vec3 c=tint*lit*(.81+.32*wet.g);
        float shine=pow(max(dot(normalize(l),r),0.),16.);
        c+=vec3(.98,.82,.61)*shine*.21*lamp;
        c+=vec3(.078,.15,.21)*smoothstep(.35,1.,r.y)*(.27+rim*rim)*(.55+.45*wet.r);
        float kind=floor(.5+optic.x*.25);
        vec2 p=optic-vec2(4.*kind,0.);
        if(kind>.5 && kind<5.5){
          float radius=length(p);
          float led=diode(p*6.);
          float glass=1.-smoothstep(.76,1.04,radius);
          c=tint*(.052+.21*led+.04*glass);
          c+=vec3(.04,.09,.14)*pow(1.-min(1.,abs(p.y-.38+p.x*.29)),7.)*(.17+rim);
          if(kind<1.5) c=mix(c*vec3(.32,.8,.87),vec3(1.,.027,.005)*(.5+glass*.37+led*2.1),power);
          else if(kind>4.5) c+=vec3(.006,.017,.009)*(.5+led);
        }else if(kind==6.){
          float strip=diode(p*vec2(12.,5.));
          c=mix(c*.32,vec3(1.,.846,.657)*(.82+1.17*strip),power);
        }else if(kind==7.){
          c+=vec3(.206,.012,.003)*power;
        }
        float fog=1.-exp(-d*d*.000096);
        gl_FragColor=vec4(mix(c,vec3(.017,.033,.046),fog),1.);
        #include <colorspace_fragment>
      }`,
  })
}

export function installSignals(street: T.Group, proxy: T.Mesh, sites: SignalSite[], noise: T.Texture) {
  const fixtures = new T.Group()
  const projection = new T.Matrix4()
  const view = new T.Frustum()
  const cull: (() => void)[] = []
  street.add(proxy, fixtures)
  const ready = model(fixtures, 'signals', (kit) => {
    const sources = parts.map((name) => {
      const mesh = kit.getObjectByName(name)
      if (!(mesh instanceof T.Mesh) || Array.isArray(mesh.material)) throw Error('Missing fixture ' + name)
      return mesh
    })
    const material = enamel(noise)
    for (const source of sources) {
      const group = sites.filter(([part]) => part === source.name)
      const batch = new T.InstancedMesh(source.geometry, material, group.length)
      batch.name = source.name
      // A fixture outside the view may still be visible on the wet road.
      // Mirror each static bound across Y=0 once, keeping either projection.
      source.geometry.computeBoundingBox()
      const records = group.map(([, x, y, z, live, yaw = 0], i) => {
        const matrix = new T.Matrix4().makeRotationY(yaw).setPosition(x, y, z)
        const tint = new T.Color().setScalar(live ? 1 : 0)
        batch.setMatrixAt(i, matrix)
        batch.setColorAt(i, tint)
        const bounds = source.geometry.boundingBox!.clone().applyMatrix4(matrix)
        const mirror = bounds.clone()
        mirror.min.y = -bounds.max.y
        mirror.max.y = -bounds.min.y
        return { matrix, tint, bounds, mirror }
      })
      batch.frustumCulled = false
      const slots = records.slice()
      cull.push(() => {
        let count = 0
        let changed = false
        for (const site of records) {
          if (!view.intersectsBox(site.bounds) && !view.intersectsBox(site.mirror)) continue
          if (slots[count] !== site) {
            batch.setMatrixAt(count, site.matrix)
            batch.setColorAt(count, site.tint)
            slots[count] = site
            changed = true
          }
          count++
        }
        if (changed) {
          batch.instanceMatrix.needsUpdate = true
          batch.instanceColor!.needsUpdate = true
        }
        batch.count = count
        batch.visible = count > 0
      })
      fixtures.add(batch)
    }
    new Set(sources.map((s) => s.material)).forEach((m) => m.dispose())
    proxy.removeFromParent()
    proxy.geometry.dispose()
  })
  return {
    ready,
    update(camera: T.PerspectiveCamera) {
      view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      for (const run of cull) run()
    },
    dispose() {
      fixtures.removeFromParent()
      releaseModel(fixtures)
    },
  }
}
