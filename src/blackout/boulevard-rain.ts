import * as T from 'three'

// One falling drop per half-metre square. The asphalt samples the same
// texel, so the ripple starts where and when the streak hits the road.
// Texture LOD must not change with eye distance or mirror resolution.
export const rainfall = `
  vec4 strike(vec2 cell, float t) {
    vec4 rnd = textureLod(noise,(cell+.5)/256.,0.);
    float age = fract(t*(.79+.39*rnd.a) + rnd.z);
    return vec4((cell+.16+.68*rnd.xy)*.5, age, rnd.a);
  }
`

// The coach travels toward -Z. A restore, a camera cut or a jump to
// another checkpoint must not fling water across the road.
export function wheelWake(previous: number, next: number, seconds: number, wake: number) {
  if (seconds <= 0) return previous === next ? wake : 0
  const speed = (previous - next) / seconds
  if (speed < -0.01 || speed > 8 || seconds > 0.25) return 0
  const target = T.MathUtils.smoothstep(speed, 0.13, 3.65)
  return T.MathUtils.damp(wake, target, target > wake ? 13 : 7, seconds)
}

const drops = 64 * 96
const spray = 960

export function streetRain(noise: T.Texture, flux: T.Texture, clock: T.IUniform<number>, bus: T.IUniform<number>) {
  // Rain, impact droplets and water thrown from four tyres share one
  // indexed quad. Vertex motion is analytic and needs no streamed buffers.
  const geometry = new T.InstancedBufferGeometry()
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, -1,1,0, 1,1,0], 3))
  geometry.instanceCount = drops + spray
  const wake = { value: 0 }, calm = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { noise: { value: noise }, flux: { value: flux }, clock, bus, calm, wake },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform sampler2D noise, flux;
      uniform float clock, bus, wake, calm;
      varying vec3 scatter;
      varying float mist;
      varying vec2 along;
      ${rainfall}

      // Sample the static headlight/fire field and the alternating rows
      // of lit street lamps. Bound vehicle lights in height and length.
      vec3 lighting(vec3 p) {
        vec3 spill=textureLod(flux,vec2(.5)+p.xz/vec2(32.,-128.),1.).rgb;
        vec3 color=vec3(.177,.31,.48);
        float pole=mod(p.z+10.+16.*step(p.x,0.),32.)-16.;
        float h=max(0.,7.928-p.y);
        vec2 gap=vec2(abs(p.x)-11.02+.081*h,pole);
        float lobe=exp(-dot(gap,gap)/(.69+h*h*.135));
        color+=vec3(3.1,2.58,1.92)*lobe*(1.-smoothstep(7.7,8.17,p.y))/(1.+h*.23);
        float belt=exp(-1.86*abs(p.y-.82));
        color+=vec3(1.77,.36,.063)*spill.r*exp(-abs(p.y-1.6)*.54);
        color+=belt*(vec3(.56,1.27,2.)*spill.b+vec3(1.37,.07,.03)*spill.g);
        float z=p.z-bus;
        float x=abs(p.x);
        float front=clamp(-z-3.5,0.,10.);
        float head=exp(-abs(x-.94)/(.28+.17*front)-2.2*abs(p.y-.84+front*.035));
        head*=smoothstep(-.05,.16,front)*(1.-smoothstep(.7,9.,front));
        color+=vec3(1.26,2.27,3.38)*head;
        color+=vec3(1.47,.035,.014)*exp(-abs(x-1.13)*2.3-abs(z-3.59)*.83)*belt;
        float beam=mix(pow(max(0.,sin(clock*13.*sign(p.x))),4.),.13,calm);
        float emergency=length(vec3(x-1.,p.y-2.94,abs(z)-2.68));
        vec3 tint=p.x>0.?vec3(.06,.35,2.66):vec3(2.41,.064,.021);
        return color+tint*(.13+beam)*exp(-emergency*.68);
      }

      void main(){
        int id=gl_InstanceID;
        mist=0.;
        float size, opacity, shutter;
        vec3 p, velocity;
        // Interleave spray with rain. The lower setting keeps the same
        // strikes at full speed with half the instances.
        if(id%37<5) {
          if(wake<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
          vec4 r=textureLod(noise,(vec2(id%256,id/256)+.5)/256.,0.);
          float side=id%2==0?1.:-1.;
          float axle=(id/2)%2==0?2.186:-2.195;
          float rise=(.55+r.x*1.44)*sqrt(wake);
          float age=fract(clock*(2.15+r.z)+r.y);
          float t=age*rise*.204;
          velocity=vec3(side*(.34+1.35*r.a),rise,(2.5+2.*r.z)*wake);
          p=vec3(side*(1.263+r.y*.12),.024,bus+axle+.09)+velocity*t;
          p.y-=4.905*t*t;
          velocity.y-=9.81*t;
          opacity=(1.-age*age)*wake*(.47+.35*r.a);
          size=.003+.005*r.x;
          shutter=.013;
          // Fine atomised spray lingers just above the wheel track.
          // It stays low enough to leave the brake lights unobstructed.
          if(id%37==0){
            float trail=age*age;
            mist=1.;
            size=.043+.18*age;
            p.x=side*(1.22+.35*trail+.19*r.x);
            p.y=.043+.089*age+.071*r.z;
            p.z=bus+axle+.176+2.53*trail*wake;
            opacity=.075*wake*(1.-trail)*smoothstep(0.,.27,age);
            velocity=vec3(side*.21,.1,.93);
            shutter=.18+.17*age;
          }
        }else{
          // 32 slots out of every 37 are drops. Permute the rectangular
          // lattice before truncating it on the lower quality setting.
          int k=((id-id/37*5-5)*1429)%6144;
          vec2 cell=vec2(float(k%64-32),float(k/64-48)+floor(cameraPosition.z*2.));
          vec4 hit=strike(cell,clock);
          float t=(1.-hit.z)/(.79+.39*hit.w);
          float height=t*(8.8+1.54*hit.w);
          vec2 wind=vec2(-1.37,.86)+.51*sin(.59*clock+hit.xy*.13);
          vec2 at=hit.xy-t*wind;
          p=vec3(at.x,height,at.y);
          velocity=vec3(wind.x,-8.8-1.54*hit.w,wind.y);
          size=.0026+.0031*hit.w;
          float az=abs(p.z-bus);
          float roof=step(abs(p.x),1.317)*step(az,3.49);
          opacity=(.47+.75*hit.w)*smoothstep(.087,.14,hit.z)*(1.-roof*step(p.y,3.1));
          shutter=min(.021,.82*t);
          if(hit.z<.087){
            // A small upward spray at impact, not a second falling streak.
            float u=hit.z/.087;
            float dir=hit.w*6.283;
            vec2 outward=vec2(cos(dir),sin(dir));
            p.xz=hit.xy+outward*u*.049;
            p.y=.006+.13*u*(1.-u);
            velocity=vec3(outward.x,2.-4.*u,outward.y);
            size=.008;
            opacity=.78*(1.-u)*(1.-roof);
            shutter=.012;
          }
        }
        vec3 eye=(viewMatrix*vec4(p,1.)).xyz;
        float depth=-eye.z;
        float fade=smoothstep(.75,3.34,depth)*(1.-smoothstep(12.,22.,length(eye)));
        if(fade*opacity<.003){gl_Position=vec4(2.,2.,2.,1.);return;}
        vec3 streak=mat3(viewMatrix)*velocity;
        vec2 tangent=streak.xy-streak.z*eye.xy/eye.z;
        vec2 axis=tangent/max(.01,length(tangent));
        float radius=max(size,depth*.00094);
        eye.xy+=radius*position.x*vec2(axis.y,-axis.x);
        eye.xy+=position.y*axis*(radius+.5*shutter*length(tangent));
        along=position.xy;
        float mirror=cameraPosition.y<0.?.19:1.;
        scatter=lighting(p)*(size/radius)*opacity*fade*mirror*mix(1.,.53,calm);
        gl_Position=projectionMatrix*vec4(eye,1.);
      }
    `,
    fragmentShader: `
      varying vec3 scatter;
      varying float mist;
      varying vec2 along;
      void main(){
        float a=1.-smoothstep(.02,1.,abs(along.x));
        a*=1.-smoothstep(.48,1.,abs(along.y));
        float soft=pow(max(0.,1.-dot(along,along)),2.);
        gl_FragColor=vec4(scatter,mix(a,soft,mist));
        #include <colorspace_fragment>
      }
    `,
  })
  const veil = new T.Mesh(geometry, material)
  veil.frustumCulled = false
  veil.renderOrder = 3
  veil.name = 'StreetRain'
  let previous = bus.value
  return {
    veil,
    update(dt: number, reduced: boolean) {
      wake.value = wheelWake(previous, bus.value, dt, wake.value)
      previous = bus.value
      calm.value = Number(reduced)
    },
    detail(full: boolean) {
      geometry.instanceCount = full ? drops + spray : (drops + spray) / 2
    },
  }
}
