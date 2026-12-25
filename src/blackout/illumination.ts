import * as T from 'three'
import type { Mission, Point } from './mission'

// Positions are in view space, so a single depth read locates the receiver for
// every light, including on the custom surfaces that bypass Three's light list.
export function incidentLight(depth: T.DepthTexture) {
  const lamps = Array.from({ length: 4 }, () => new T.Vector4())
  const rgb = lamps.map(() => new T.Color())
  const view = new T.Vector3()
  const u = {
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
    varying vec2 uv0;
    uniform sampler2D zBuffer;
    uniform vec2 ray,pixel,planes;
    uniform vec4 lamps[4];
    uniform vec3 radiance[4];
    vec3 receiver(vec2 uv){
      float d=texture2D(zBuffer,uv).r;
      float z=planes.x/(1.-d*planes.y);
      return vec3((2.*uv-1.)*ray,-1.)*z;
    }
    vec3 shorter(vec3 a,vec3 b){return dot(a,a)<dot(b,b)?a:b;}
    void main(){
      vec3 p=receiver(uv0);
      if(p.z < -62.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
      vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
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
      vec3 light=vec3(0.);
      for(int i=0;i<4;i++){
        vec3 l=lamps[i].xyz-p;
        float sq=dot(l,l)+.05;
        float attenuation=max(0.,1.-sq*lamps[i].w);
        float incident=max(0.,dot(n,l)*inversesqrt(sq));
        light+=radiance[i]*(.12+.88*incident)*attenuation*attenuation/(1.+sq);
      }
      gl_FragColor=vec4(light,1.-min(.54,ao*.20)*(1.-smoothstep(28.,60.,-p.z)));
    }`,
  })
  function prepare(camera: T.PerspectiveCamera, w: number, h: number, m?: Mission, blast?: T.PointLight) {
    u.ray.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5])
    u.pixel.value.set(1 / w, 1 / h)
    u.planes.value.set(camera.near, 1 - camera.near / camera.far)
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
        if (e.charge || e.flash || e.damage) add(e, 4.4, 0xff3910, 0.4 + 4 * e.charge + 8 * e.flash + 2 * e.damage)
      }
    }
    for (; used < lamps.length; used++) rgb[used].setScalar(0)
  }
  return { prepare, material }
}
