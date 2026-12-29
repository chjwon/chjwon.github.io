import * as T from 'three'
import { sequence } from './bridge-mesh'

// A pressure front on wet asphalt kicks water and chips of aggregate out
// radially. Sparks cool first, heavy fragments complete a second small hop.
// One indexed draw per effect family, with no particle history to rewind.
export function shockFront(scene: T.Object3D, count: number, steel = false) {
  const rand = sequence(steel ? 31241 : 8322)
  const seeds: number[] = [],
    uv: number[] = [],
    ids: number[] = []
  for (let j = -1; j < (steel ? 242 : 109); j++) {
    const i = seeds.length / 3
    const a = rand() * Math.PI * 2
    const energy = j < 0 ? -1 : rand()
    const spread = rand()
    for (let k = 0; k < 4; k++) {
      seeds.push(a, energy, spread)
      uv.push(k === 0 || k === 3 ? -1 : 1, k < 2 ? -1 : 1)
    }
    ids.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ids)
  const shader = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    defines: steel ? { STEEL: 1 } : {},
    vertexShader: `
      varying vec2 q;
      varying float kind,t,fade,seed;
      void main(){
        q=uv;
        vec3 p=instanceMatrix[3].xyz;
        float age=instanceColor.x, w=instanceColor.y;
        float a=position.x;
        kind=position.y;
        seed=position.z;
        t=age;
        vec4 eye;
        #ifdef STEEL
        float force=1.25;
        #else
        float force=.82;
        #endif
        if(kind<0.){
          #ifdef STEEL
          p.xz+=q*vec2(w+6.,6.);
          #else
          p.xz+=q*instanceColor.z;
          #endif
          eye=modelViewMatrix*vec4(p,1.);
          q.x*=(w+6.)/6.;
          fade=w/6.;
        }else{
          float lag=.127*fract(seed*13.82);
          t=age-lag;
          if(t<0.){
            gl_Position=vec4(2.,2.,2.,1.);
            return;
          }
          float spark=step(.64,kind);
          float spray=1.-step(.34,kind);
          float speed=(3.2+7.1*seed)*force;
          float lift=(1.46+7.7*fract(a*27.89))*mix(1.,.34,spray);
          float drop=lift/7.2;
          float t2=max(0.,t-drop);
          float altitude=t*(lift-7.2*t);
          if(t2>0.) altitude=t2*(lift*.37-7.2*t2);
          float dist=speed*(1.-exp(-t*2.7))*.49;
          vec2 path=vec2(cos(a),sin(a));
          p.x+=w*(2.*fract(a*7.47)-1.);
          p.xz+=path*dist;
          p.y+=.09+altitude;
          eye=modelViewMatrix*vec4(p,1.);
          vec2 v=(mat3(modelViewMatrix)*vec3(path.x*speed,lift-14.4*t,path.y*speed)).xy;
          vec2 axis=v/max(.001,length(v));
          float angle=13.*t+a*3.;
          axis=mix(vec2(sin(angle),cos(angle)),axis,max(spray,spark));
          vec2 lateral=vec2(axis.y,-axis.x);
          float radius=mix(.018+.081*seed,.009+.012*seed,spark);
          radius=mix(radius,.009+.027*seed,spray);
          float len=mix(1.+.57*seed,7.+seed*9.,spark);
          eye.xy+=(axis*uv.x*len+lateral*uv.y)*radius;
          fade=smoothstep(.4,2.3,-eye.z)*(1.-smoothstep(.31,.95,t))*smoothstep(-.08,.02,altitude);
        }
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 q;
      varying float kind,t,fade,seed;
      void main(){
        if(kind<0.){
          vec2 p=vec2(max(0.,abs(q.x)-fade),q.y);
          float angle=atan(p.x+.0001,p.y);
          float r=length(p);
          float radius=.093+.888*(1.-exp(-5.17*t));
          float ripple=.016*sin(angle*29.+r*24.)+.011*sin(angle*53.-r*14.)+.017*cos(q.x*42.+t*8.);
          float edge=abs(r-radius+ripple);
          float water=(exp(-edge*73.)*.54+exp(-edge*13.)*.29)*(.84+.16*cos(angle*31.+q.x*72.));
          float light=exp(-5.5*r-12.*t);
          vec3 tint=mix(vec3(.51,.52,.58),vec3(2.1,.63,.109),exp(-t*6.));
          float mask=1.-smoothstep(.08,.58,t);
          gl_FragColor=vec4(tint+vec3(3.,.81,.18)*light,mask*(water+.72*light));
        }else{
          float e=dot(q,q);
          float spark=step(.64,kind);
          float spray=1.-step(.34,kind);
          float shape=1.-smoothstep(.51,1.,e);
          float hot=exp(-t*4.);
          vec3 color=mix(vec3(.033,.028,.024),vec3(.25,.19,.117),seed)+vec3(.82,.3,.043)*hot;
          color=mix(color,vec3(4.,.69,.032)+vec3(1.3,1.,.26)*hot,spark);
          color=mix(color,vec3(1.,.84,.62),spray);
          gl_FragColor=vec4(color,fade*shape*(1.-.47*spray));
        }
        #include <colorspace_fragment>
      }`,
  })
  shader.forceSinglePass = true
  const batch = new T.InstancedMesh(g, shader, count)
  batch.frustumCulled = false
  batch.renderOrder = 5
  batch.count = 0
  batch.visible = false
  const state = new T.Color(),
    m = new T.Matrix4()
  batch.setColorAt(0, state)
  scene.add(batch)
  return {
    reset() {
      batch.count = 0
      batch.visible = false
    },
    add(x: number, y: number, z: number, age: number, width = 0, radius = 0) {
      if (age < 0 || age > 0.96 || batch.count >= count) return
      const i = batch.count++
      batch.visible = true
      batch.setColorAt(i, state.setRGB(age, width, radius))
      batch.setMatrixAt(i, m.setPosition(x, y, z))
      batch.instanceMatrix.needsUpdate = batch.instanceColor!.needsUpdate = true
    },
  }
}
