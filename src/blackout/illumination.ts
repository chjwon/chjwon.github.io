import { districtAir } from './district-air'
import { bearing, type Chapter } from './mission'
import { actorShadows, movingShadows } from './cast-shadows'
import * as T from 'three'
import { powerShader, type PowerUniforms } from './station-lighting'

// Integrate light scattered in the wet air only up to the first solid
// surface. This runs at half resolution, sharing the occlusion depth pass.
const search = `
  uniform mat4 cameraWorld;
  uniform vec4 scanOrigin[2],scanAxis[2];
  uniform vec3 scanTone[2];

  // Estimate the path through each search cone at the closest point on
  // the eye ray. Stop at the sampled surface, even on grilles and cover.
  vec3 searchlights(vec3 p,vec3 normal,out float shade){
    vec3 pos=(cameraWorld*vec4(p,1.)).xyz;
    vec3 ray=normalize(pos-cameraWorld[3].xyz);
    vec3 n=mat3(cameraWorld)*normal;
    vec3 light=vec3(0.);
    shade=1.;
    for(int i=0;i<2;i++){
      vec4 source=scanOrigin[i], axis=scanAxis[i];
      if(source.w<=.0)continue;
      vec3 l=pos-source.xyz;
      vec3 cam=cameraWorld[3].xyz-source.xyz;
      float f=dot(ray,axis.xyz);
      float align=max(.035,1.-f*f);
      float d=clamp((dot(cam,axis.xyz)*f-dot(cam,ray))/align,0.,length(p));
      vec3 nearPoint=cam+d*ray;
      float u=dot(nearPoint,axis.xyz);
      vec3 radial=nearPoint-u*axis.xyz;
      float penumbra=.058+.21*u;
      float spread=dot(radial,radial)/max(.003,penumbra*penumbra);
      vec3 color=mix(scanTone[i],vec3(1.,.126,.04),axis.w);
      float cone=smoothstep(.0,.36,u)*(1.-smoothstep(2.,4.5,u));
      light+=source.w*color*.19*cone*exp(-2.25*spread)*smoothstep(.0,.58,d);
      float travel=dot(l,axis.xyz);
      float radius=.06+.21*travel;
      vec3 delta=l-travel*axis.xyz;
      float spot=length(delta)/max(.01,radius);
      float beam=smoothstep(.1,.4,travel)*(1.-smoothstep(3.6,5.,travel));
      float focus=1.-smoothstep(.43,1.15,spot);
      float ndotl=clamp(dot(n,-axis.xyz),0.,1.);
      light+=color*source.w*beam*(.08+.92*ndotl)*focus*(2.24+exp(-spot*spot*6.));
      // The housing casts a broad ambient footprint below the rotors.
      float blur=.14+.29*max(.0,-l.y);
      shade*=1.-.56*smoothstep(.02,.55,-l.y)*exp(-dot(l.xz,l.xz)/(blur*blur));
    }
    return light;
  }
  `
const mist =
  powerShader +
  `
  vec3 atmosphere(vec3 endPoint){
    float span=min(length(endPoint),26.);
    vec3 origin=cameraWorld[3].xyz;
    vec3 stepRay=mat3(cameraWorld)*normalize(endPoint)*(span/12.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    vec3 samplePos=origin+stepRay*jitter;
    vec3 total=vec3(0.);
    for(int i=0;i<12;i++){
      vec3 r=samplePos;
      samplePos+=stepRay;
      if(r.y>4.6 || r.y<0. || abs(r.x)>9.3)continue;
      vec2 state=powerAt(r.xz);
      float shaft=sideLight(r);
      float band=mod(r.z+6.,12.)-6.;
      vec3 d=vec3(abs(r.x)-3.64,r.y-3.62,band);
      float scatter=1./(1.+dot(d,d)*1.6);
      float vapor=.75+.25*sin(dot(r,vec3(.92,.74,1.27))-.57*circuit.w);
      vec3 light=vec3(.015,.094,.16)*shaft*(.19+state.y+state.x*.65);
      light+=vec3(.41,.067,.016)*scatter*state.y;
      light+=vec3(.026,.034,.043)*state.x*smoothstep(1.7,4.4,r.y);
      total+=light*vapor;
    }
    return total*(span/12.);
  }`

import type { Mission, Point } from './mission'

// Positions are in view space, so a single depth read locates the receiver for
// every light, including on the custom surfaces that bypass Three's light list.
export function incidentLight(depth: T.DepthTexture, grid?: PowerUniforms, chapter: Chapter = 1) {
  const shadows = movingShadows()
  const lamps = Array.from({ length: 4 }, () => new T.Vector4())
  const rgb = lamps.map(() => new T.Color())
  const view = new T.Vector3()
  const origins = [new T.Vector4(), new T.Vector4()]
  const axes = origins.map(() => new T.Vector4())
  const tones = origins.map(() => new T.Color())
  const u = {
    signalState: { value: new T.Vector4() },
    eyePoint: { value: new T.Vector4() },
    eyeDir: { value: new T.Vector3() },
    ...shadows.uniforms,
    scanTone: { value: tones },
    ...grid,
    scanOrigin: { value: origins },
    scanAxis: { value: axes },
    cameraWorld: { value: new T.Matrix4() },
    zBuffer: { value: depth },
    ray: { value: new T.Vector2() },
    pixel: { value: new T.Vector2() },
    planes: { value: new T.Vector2() },
    lamps: { value: lamps },
    radiance: { value: rgb },
  }
  const material = new T.ShaderMaterial({
    uniforms: u,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
    ${actorShadows}
    ${search}
    ${grid ? mist : districtAir(chapter)}
    varying vec2 uv0;
    uniform sampler2D zBuffer;
    uniform vec2 ray,pixel,planes;
    uniform vec4 lamps[4];
    uniform vec3 radiance[4];
    vec3 receiver(vec2 uv){
      // The half-resolution pass lands between depth samples. Reconstruct
      // both XY and depth at the same full-resolution texel centre. Using
      // interpolated UVs with nearest Z produces bands on grazing surfaces.
      ivec2 dims=textureSize(zBuffer,0);
      ivec2 ij=clamp(ivec2(floor(uv*vec2(dims)+.001)),ivec2(0),dims-1);
      float d=texelFetch(zBuffer,ij,0).r;
      float z=planes.x/(1.-d*planes.y);
      vec2 center=(vec2(ij)+.5)*pixel;
      return vec3((2.*center-1.)*ray,-1.)*z;
    }
    vec3 shorter(vec3 a,vec3 b){return dot(a,a)<dot(b,b)?a:b;}
    void main(){
      vec3 p=receiver(uv0);
      vec3 air=${grid || chapter !== 1 ? 'atmosphere(p)' : 'vec3(0.)'};
      if(p.z < -62.){gl_FragColor=vec4(air,1.);return;}
      vec2 dx=vec2(pixel.x*2.,0.),dy=vec2(0.,pixel.y*2.);
      vec3 x=shorter(receiver(uv0+dx)-p,p-receiver(uv0-dx));
      vec3 y=shorter(receiver(uv0+dy)-p,p-receiver(uv0-dy));
      vec3 n=normalize(cross(x,y)+vec3(0.,0.,.0000001));
      // A short spiral over a roughly metre-wide hemisphere. The bias rejects
      // nearly coplanar samples, and a range check avoids silhouettes in the sky.
      float ao=0.;
      float radius=clamp(.46-p.z*.024,.48,1.35);
      vec2 span=min(vec2(.068,.12),radius/(-2.*p.z*ray));
      vec2 dir=vec2(.809,.588);
      for(int i=0;i<10;i++){
        float d=(float(i)+.75)*.101;
        vec3 delta=receiver(uv0+dir*span*d)-p;
        float sq=dot(delta,delta);
        ao+=max(0.,dot(n,delta)*inversesqrt(.0005+sq)-.082)*max(0.,1.-sq/(radius*radius));
        dir=mat2(-.7374,.6755,-.6755,-.7374)*dir;
      }
      float shade=1.;
      vec3 light=air;
      light+=searchlights(p,n,shade);
      shade*=actorShade((cameraWorld*vec4(p,1.)).xyz,mat3(cameraWorld)*n);
      for(int i=0;i<4;i++){
        vec3 l=lamps[i].xyz-p;
        float sq=dot(l,l)+.05;
        float attenuation=max(0.,1.-sq*lamps[i].w);
        float incident=max(0.,dot(n,l)*inversesqrt(sq));
        light+=radiance[i]*(.12+.88*incident)*attenuation*attenuation/(1.+sq);
      }
      gl_FragColor=vec4(light,shade*(1.-min(.54,ao*.20)*(1.-smoothstep(28.,60.,-p.z))));
    }`,
  })
  function prepare(camera: T.PerspectiveCamera, w: number, h: number, time: number, m?: Mission, blast?: T.PointLight, reducedFlashes = false) {
    if (m) {
      u.signalState.value.set(time, chapter === 4 ? m.busZ : m.power, chapter === 3 ? m.freedom : Number(m.rescued), 0)
      if (chapter === 2) {
        const { x, y, z } = m.player
        u.eyePoint.value.set(x, y, z, m.flashlight && camera.position.distanceToSquared(m.player) < 0.02 ? 1 : 0)
        u.eyeDir.value.copy(bearing(m.yaw, m.pitch))
      }
    }
    u.ray.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    u.cameraWorld.value.copy(camera.matrixWorld)
    u.pixel.value.set(1 / w, 1 / h)
    u.planes.value.set(camera.near, 1 - camera.near / camera.far)
    {
      // Keep the two nearest airborne pools. The shader cost does not
      // grow with the number of enemies or their distance from the player.
      const stage = grid?.circuit.value.x ?? 1
      const clock = grid?.circuit.value.w ?? m?.time ?? 0
      origins[0].w = origins[1].w = 0
      let near = 600,
        far = 600
      for (const e of m?.enemies ?? []) {
        if (e.track || e.stun > 0 || stage < 0.52 || (e.id > 1 && stage < 0.73)) continue
        view.copy(e).applyMatrix4(camera.matrixWorldInverse)
        const d = view.lengthSq()
        if (view.z > 1 || d >= far) continue
        const slot = d < near ? 0 : 1
        if (!slot) {
          origins[1].copy(origins[0])
          axes[1].copy(axes[0])
          tones[1].copy(tones[0])
          far = near
          near = d
        } else far = d
        if (e.role === 'interceptor') tones[slot].setRGB(1, 0.39, 0.072)
        else if (e.role === 'sniper') tones[slot].setRGB(0.15, 0.46, 1)
        else tones[slot].setRGB(0.35, 0.69, 0.91)
        const yaw = e.yaw + 0.58 * Math.sin(clock * 1.43 + 3.71 * e.id) * (1 - e.charge)
        const launch = T.MathUtils.smoothstep(stage, 0.52, 0.71)
        const h = 0.56 + 0.23 * e.charge
        const gain = (grid ? 1 : 0.85) * launch * (1 - T.MathUtils.smoothstep(d, 230, 600))
        origins[slot].set(e.x, e.y - (e.kind === 'heavy' ? 0.43 : 0.31), e.z, gain)
        axes[slot].set(
          Math.sin(yaw) * h,
          -Math.sqrt(1 - h * h),
          Math.cos(yaw) * h,
          T.MathUtils.smoothstep(e.charge, 0.02, 0.45),
        )
      }
    }
    let used = 0
    function add(p: Point, range: number, color: number, energy: number) {
      view.copy(p).applyMatrix4(camera.matrixWorldInverse)
      if (view.z > range || used === lamps.length) return
      lamps[used].set(view.x, view.y, view.z, 1 / (range * range))
      rgb[used++].setHex(color).multiplyScalar(energy)
    }
    if (blast && blast.intensity > 0.15) add(blast.position, 7, 0xff8a36, blast.intensity * 0.32)
    if (m) {
      if (m.chapter >= 3 && m.flash > 0.01) add(m.player, 4.5, 0xffbe74, 6 * m.flash)
      if (m.boss) {
        add(m.boss, 10, 0xff430e, 8 + 22 * m.boss.charge)
        if (m.boss.target) add(m.boss.target, 4, 0xff380d, 0.8 + m.boss.charge * 3)
      }
      for (const e of m.enemies) {
        const pulse = reducedFlashes ? 0 : 8 * e.flash + 2 * e.damage
        if (e.charge || pulse) add(e, 4.4, 0xff3910, 0.4 + 4 * e.charge + pulse)
      }
    }
    for (; used < lamps.length; used++) rgb[used].setScalar(0)
  }
  return { prepare, material, shadows }
}
