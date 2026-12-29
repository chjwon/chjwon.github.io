import * as T from 'three'
import { model, type StageParts } from './asset'
import { sunDirection } from './bridge-sun'

const west = 978
const north = 1031
export const bridgeTowerU = 0.5 - Math.atan2(west, north) / (2 * Math.PI)

// One continuous northern skyline. The approach follows the tower head-on,
// then the road turns east onto the span and the hill moves to the west.
// Keep real metre-scale parallax. Project only the horizon's depth into the
// last part of the 200 m frustum to preserve precision on nearby hardware.
export function namsan(scene: T.Scene, sunrise: boolean, fitted: () => void, stage?: StageParts) {
  const clock = { value: 0 }
  const ready = model(scene, 'namsan', (asset) => {
    const hill = asset.getObjectByName('Namsan_Horizon')
    if (!(hill instanceof T.Mesh) || !hill.geometry.hasAttribute('color') || !hill.geometry.hasAttribute('uv'))
      throw Error('Missing Namsan horizon')

    hill.material.dispose()
    hill.material = new T.ShaderMaterial({
      vertexColors: true,
      uniforms: { clock, sun: { value: sunDirection }, dawn: { value: sunrise ? 1 : 0 } },
      vertexShader: `
        varying vec3 site, paint, wall, world;
        varying vec2 circuit;
        void main(){
          paint=color.rgb;
          world=(modelMatrix*vec4(position,1.)).xyz;
          wall=normalize(mat3(modelMatrix)*normal);
          site=position;
          circuit=uv;
          vec4 view=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*view;
          gl_Position.z=gl_Position.w*(.999987-.088/max(260.,length(view.xyz)));
        }`,
      fragmentShader: `
        varying vec3 site, paint, wall, world;
        varying vec2 circuit;
        uniform vec3 sun;
        uniform float clock, dawn;
        float hash(vec2 p){
          vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        void main(){
          vec3 ray=normalize(world-cameraPosition);
          if(ray.y<.001)discard;
          float tag=floor(circuit.x+.5);
          vec3 n=normalize(wall);
          float east=max(0.,dot(n,sun));
          float rim=pow(1.-clamp(dot(-ray,n),0.,1.),2.);
          float solar=exp(-4.6*distance(ray,sun))*dawn;
          float seed=circuit.y;
          vec3 spill=vec3(0.);
          vec3 tint=paint*(vec3(.065,.112,.17)+vec3(.042,.038,.065)*dawn);
          tint+=paint*(.09+east*1.46)*dawn*vec3(.94,.43,.16);
          if(tag==1.||tag==2.){
            // Floor plates have a shared outage pattern. Individual rooms
            // vary inside a live floor. Filter down the distant last row.
            vec2 address=vec2(dot(world.xz,vec2(n.z,-n.x)),site.y);
            bool office=tag==2.;
            vec2 uv=address/(office?vec2(3.9,4.7):vec2(5.4,4.4));
            vec2 cell=floor(uv);
            vec2 blur=clamp(fwidth(uv),.025,1.);
            vec2 a=abs(fract(uv)-.5);
            vec2 w=1.-smoothstep(vec2(.27,.26)-.35*blur,vec2(.34,.3)+.36*blur,a);
            float glass=w.x*w.y;
            float zone=hash(vec2(floor(cell.y*.5),floor(seed*81.)));
            float chance=hash(cell+121.*seed);
            float live=step(.52,zone)*step(.71,chance);
            vec3 bulb=mix(vec3(.41,.62,.71),vec3(1.,.58,.21),step(.39,hash(vec2(cell.x,seed))));
            spill+=bulb*glass*live*(.118+.26*zone)*(1.-.54*dawn);
            // The shadow of neighbouring blocks falls across the lower
            // storeys. Reflected sky remains strongest on the upper ones.
            tint*=mix(.42,1.,smoothstep(15.,155.,site.y))*(1.-.46*glass);
            tint+=dawn*vec3(.027,.012,.007)*smoothstep(.12,.23,ray.y)*glass;
            if(office){
              vec3 reflected=reflect(ray,n);
              tint+=vec3(.045,.073,.095)*dawn*rim;
              tint+=vec3(.72,.29,.08)*dawn*exp(-length(reflected-sun)*5.7);
            }
          }else if(tag==3.||tag==7.){
            float glass=tag==3.?1.:.75+.25*sin(atan(site.x,site.z)*18.);
            spill+=paint*glass*(tag==3. ? .72-.38*dawn : 2.1-.78*dawn);
          }else if(tag==4.){
            float pulse=pow(.5+.5*cos(3.47*clock),9.);
            spill+=paint*(.63+2.26*pulse);
          }else if(tag==5.){
            tint+=paint*vec3(.165,.29,.452)*(1.-dawn)*(.6+.4*n.z);
            tint+=paint*vec3(.42,.24,.12)*dawn;
          }else if(tag==6.){
            vec2 slope=site.xy+site.z*vec2(.43,-.77);
            float foliage=.56*hash(floor(slope*.13))+.44*hash(floor(slope*.29));
            tint+=vec3(.017,.022,.024)*smoothstep(80.,240.,site.y);
            tint*=.75+.25*n.y+foliage*.73;
            tint+=dawn*vec3(.024,.009,.006)*east;
          }
          float lower=1.-smoothstep(.0,.16,ray.y);
          float distanceFog=smoothstep(0.,900.,-site.z+435.);
          float mist=(.013+.055*distanceFog+.034*lower);
          vec3 air=mix(vec3(.34,.58,.96),vec3(1.,.68,.78),dawn);
          vec3 result=tint+spill+mist*air;
          // Thin river fog gathers low against the crown and separates
          // the apartments in front from the darker wooded slopes.
          float fog=exp(-.0004*pow(abs(site.y-75.-14.*sin(site.x*.009)),2.));
          result+=mix(vec3(.009,.013,.019),vec3(.024,.019,.018),dawn)*fog;
          float valley=exp(-.00021*(site.y-61.)*(site.y-61.));
          result+=mix(vec3(.019,.024,.037),vec3(.053,.023,.018),dawn)*valley*smoothstep(30.,354.,-site.z+389.);
          result+=solar*vec3(.58,.21,.06)*(1.+lower*.42);
          gl_FragColor=vec4(result,1.);
          #include <colorspace_fragment>
        }`,
    })
    const x = sunrise ? -west : -171
    const z = sunrise ? -north : -1480
    hill.position.set(x, 0, z)
    hill.rotation.y = Math.atan2(-x, -z)
    hill.frustumCulled = false
    hill.layers.set(0)
    hill.renderOrder = -90
    scene.add(hill)
    if (stage) stage([hill], fitted)
    else fitted()
  })
  return {
    ready,
    update(time: number) {
      clock.value = time
    },
  }
}
