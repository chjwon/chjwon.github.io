import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { artwork, canvas } from './bridge-mesh'

// Directional spill falls across the mezzanine and pavement. Red security
// lighting becomes the green extraction signal as the last wave clears.
const lighting = `
  uniform vec4 state; // time, flashlight, muzzle flash, exit opening
  uniform vec3 beacon;
  uniform vec3 aim;
  uniform vec3 mist;
  varying vec3 p;
  float hash(vec2 v){
    vec3 a=fract(v.xyx*.1031);
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 v){
    vec2 i=floor(v),f=fract(v);
    f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  vec3 air(vec3 c){
    vec3 ray = p-cameraPosition;
    return mix(mist,c,exp(-.00054*dot(ray,ray)));
  }
  vec3 light(vec3 n){
    vec3 ray=p-cameraPosition;
    vec3 view=normalize(ray);
    vec3 result=vec3(.082,.119,.154);
    float stripe=abs(mod(p.z+7.,14.)-7.);
    float clerestory=1.-smoothstep(5.,8.,abs(p.x));
    float wash=exp(-abs(abs(p.x)-9.15)*.8-abs(p.y-3.7)*.41);
    result+=vec3(.127,.206,.273)*clerestory*(.17+smoothstep(.1,3.,stripe));
    result+=vec3(.88,.52,.22)*wash*(.24+.76*exp(-abs(stripe-4.)*.6));
    result+=vec3(.18,.36,.5)*smoothstep(5.,10.,p.y);
    result+=vec3(.8,.46,.16)*exp(-abs(p.z+25.)*.68-abs(p.x)*.21)*(.65+state.w);
    float boarding=exp(-abs(p.z+30.)*.42-abs(p.x)*.27);
    result+=vec3(1.,.74,.49)*boarding*1.74;
    vec3 flash=mix(vec3(.09,.23,1.),vec3(1.,.065,.01),.5+.5*sin(state.x*4.8));
    result+=flash*boarding*smoothstep(1.,3.6,p.y)*1.15;
    vec3 gate=vec3(max(abs(p.x)-1.4,0.),p.y-2.7,p.z);
    result+=beacon*6./(1.+dot(gate,gate));
    result+=vec3(.82,.50,.19)*exp(-1.75*distance(p,vec3(-3.,1.47,1.8)));
    float spot=smoothstep(.935,.993,dot(view,aim));
    result+=vec3(1.,.95,.87)*state.y*spot*max(.1,-dot(n,view))*2.5/(1.+.033*dot(ray,ray));
    return result+vec3(1.,.51,.21)*state.z*6./(1.+dot(ray,ray));
  }
`

// Bake ambient occlusion and long diffuse shadows into one floor mask.
// The live floor reflection can be disabled independently on mobile.
function shade(cover: number[][]) {
  const ctx = canvas(384, 800)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 384, 800)
  ctx.translate(192, 400)
  for (const [x, z, w, h, d] of cover) {
    for (const blur of [5, 26]) {
      ctx.shadowBlur = blur
      ctx.shadowColor = 'rgba(0,0,0,.96)'
      ctx.fillStyle = '#101010'
      ctx.fillRect(16 * (x - w / 2), 16 * (z - d / 2), 16 * w, 16 * d)
    }
    ctx.shadowBlur = 12
    ctx.fillStyle = ctx.shadowColor = 'rgba(0,0,0,.27)'
    ctx.fillRect(16 * (x - w / 2), 16 * (z - d / 2), 16 * w, 16 * d + Math.min(h, 3) * 9)
  }
  const map = artwork(ctx)
  map.colorSpace = T.NoColorSpace
  map.flipY = false
  return map
}

export function hallLighting(cover: number[][]) {
  const uniforms = {
    state: { value: new T.Vector4() },
    aim: { value: new T.Vector3() },
    mist: { value: new T.Color(0x142433) },
    beacon: { value: new T.Color(0xf5220a) },
  }
  const surface = new T.ShaderMaterial({
    uniforms,
    vertexColors: true,
    vertexShader: `
      varying vec3 tint,p,n;
      void main(){
        tint=color;
        p=(modelMatrix*vec4(position,1.)).xyz;
        n=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader: `
      ${lighting}
      varying vec3 tint,n;
      void main(){
        vec3 dir=normalize(p-cameraPosition),norm=normalize(n);
        float hemi=.48+.32*norm.y+.15*norm.x-.05*norm.z;
        float occlusion=.44+.56*smoothstep(.0,.69,p.y);
        vec3 incident=light(norm);
        // Worn paint and darker runoff at panel joints. Blend away the
        // high frequencies at distance to keep steel trim from sparkling.
        vec2 uv=vec2(p.x+p.z,p.y+(p.x-p.z)*abs(norm.y));
        float wear=noise(uv*vec2(34.,2.));
        float grain=mix(noise(uv*113.),.5,smoothstep(2.,6.,distance(p,cameraPosition)));
        float paint=(.85+.19*wear+.13*grain)*(.82+.18*smoothstep(.12,1.22,p.y));
        vec3 color=tint*incident*hemi*occlusion*paint;
        float fresnel=pow(clamp(1.+dot(dir,norm),0.,1.),3.);
        vec3 spec=reflect(dir,norm);
        color+=incident*occlusion*(.008+fresnel*.072)*smoothstep(-.51,.6,spec.y);
        float glint=pow(max(dot(spec,normalize(vec3(1.,.52,-.3))),0.),12.);
        color+=vec3(.10,.15,.18)*glint*occlusion;
        gl_FragColor=vec4(air(color),1.);
        #include <colorspace_fragment>
      }
    `,
  })
  const mask = shade([...cover, [-3, 1.5, 0.75, 1.5, 0.48]])
  const floor = new Reflector(new T.PlaneGeometry(25, 52), {
    textureWidth: 640,
    textureHeight: 360,
    multisample: 0,
    clipBias: 0.002,
    shader: {
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: new T.Matrix4() },
        live: { value: true },
      },
      vertexShader: `
        uniform mat4 textureMatrix;
        varying vec4 mirror;
        varying vec3 p;
        void main(){
          mirror=textureMatrix*vec4(position,1.);
          p=(modelMatrix*vec4(position,1.)).xyz;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }
      `,
      fragmentShader: `
        ${lighting}
        uniform sampler2D mask,tDiffuse;
        varying vec4 mirror;
        uniform bool live;
        void main(){
          vec2 q=p.xz;
          float ao=texture2D(mask,q/vec2(24.,50.)+.5).r;
          vec2 tile=q/.82;
          vec2 grout=smoothstep(vec2(.488)-fwidth(tile)*.45,vec2(.5),abs(fract(tile)-.5));
          float gap=max(grout.x,grout.y);
          float grit=noise(q*82.);
          float stains=.64*noise(q*1.25)+.25*noise(q*3.21)+.11*grit;
          float wet=smoothstep(.47,.63,stains);
          float variance=hash(floor(tile));
          vec3 diffuse=vec3(.147,.161,.17)*(.59+grit*.32+variance*.27);
          float strip=abs(abs(p.x)-2.7);
          if(strip<.15){
            float ridges=smoothstep(.17,.28,abs(fract(strip*14.)-.5));
            diffuse=vec3(.66,.37,.045)*(.74+.26*ridges);
          }
          if(abs(strip-.27)<.04) diffuse*=.3;
          vec3 incident=light(vec3(0,1,0));
          float grazing=1.-normalize(cameraPosition-p).y;
          vec2 wobble=(vec2(grit,stains)-.5)*(.023-wet*.018)+gap*.012;
          vec3 reflection;
          if(live){
            vec2 uv=mirror.xy/mirror.w+wobble;
            vec2 blur=vec2(.003,.018)*(1.-.79*wet);
            reflection=texture2D(tDiffuse,uv).rgb*.36;
            reflection+=(texture2D(tDiffuse,uv+blur).rgb+texture2D(tDiffuse,uv-blur).rgb)*.19;
            reflection+=(texture2D(tDiffuse,uv+blur.yx).rgb+texture2D(tDiffuse,uv-blur.yx).rgb)*.13;
          }else{
            vec2 hit=q+(q-cameraPosition.xz)*3.5/cameraPosition.y+wobble*12.;
            reflection=vec3(.18,.26,.34)*exp(-abs(hit.x)*.25);
            reflection+=beacon*exp(-abs(hit.y)*.72-abs(hit.x)*.36);
            reflection+=vec3(1.,.75,.46)*exp(-abs(abs(hit.x)-9.12)*.84);
          }
          vec3 c=diffuse*incident*(.81-.42*wet)*ao;
          c+=reflection*(.052+.22*wet)*(.31+grazing*grazing)*mix(.19,1.,ao);
          gl_FragColor=vec4(air(c*(1.-gap*.67)),1.);
          #include <colorspace_fragment>
        }
      `,
    },
  })
  floor.rotation.x = -Math.PI / 2
  floor.getRenderTarget().texture.type = T.UnsignedByteType
  const material = floor.material as T.ShaderMaterial
  Object.assign(material.uniforms, uniforms, { mask: { value: mask } })
  const draw = floor.onBeforeRender
  return {
    floor,
    surface,
    uniforms,
    setReflections(enabled: boolean) {
      material.uniforms.live.value = enabled
      floor.onBeforeRender = enabled ? draw : () => {}
    },
    dispose() {
      mask.dispose()
      floor.dispose()
    },
  }
}
