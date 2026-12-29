import * as T from 'three'
import { Batch } from './bridge-mesh'
import type { Mission } from './mission'

// Render overlapping strikes as one hazard. Only the outside rim has
// warning stripes. The HUD chooses the escape direction using real cover.
export function createBarrage(scene: T.Object3D) {
  const radius = 3.6
  const shape = new Batch()
  shape.part(new T.PlaneGeometry(2, 2), 0xffffff, 0, 0, 0, [-Math.PI / 2, 0, 0])
  shape.part(new T.CylinderGeometry(1, 1, 1, 80, 1, true), 0xffffff, 0, 0.5, 0)
  const sites = Array.from({ length: 3 }, () => new T.Vector3())
  const charge = { value: 0 },
    axis = { value: 0 }
  const material = new T.ShaderMaterial({
    uniforms: { charge, axis, sites: { value: sites }, radius: { value: radius } },
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 p;
      varying vec3 center;
      varying float slot;
      void main(){
        p=position;
        slot=instanceColor.x;
        center=instanceMatrix[3].xyz;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 p;
      varying vec3 center;
      varying float slot;
      uniform float charge,radius,axis;
      uniform vec3 sites[3];
      void main(){
        float r=length(p.xz);
        float fade=clamp(fwidth(r),.004,.049);
        if(r>1.001)discard;
        vec2 xz=p.xz*radius+center.xz;
        float overlap=8.;
        for(int i=0;i<3;i++){
          if(abs(float(i)-slot)<.5 || (center.y>1.&&abs(sites[i].y-center.y)>.1)) continue;
          float d=length((xz-sites[i].xz)/radius);
          overlap=min(overlap,d);
          // Prefer the closest centre, using slot to break seams.
          if(d<r || (d==r && float(i)<slot))discard;
        }
        float openEdge=smoothstep(.98,1.04,overlap);
        float heat=smoothstep(.51,.99,charge);
        vec3 red=vec3(1.,.059,.009);
        vec3 amber=vec3(1.9,.54,.072);
        float exposure=1.+.94*heat;
        if(p.y>.0001){
          float run=(axis<0.?p.z:p.x)*31.41;
          float ribs=pow(.5+.5*cos(run),16.);
          float curtain=(.36+.63*ribs)*exp(-4.37*p.y);
          gl_FragColor=vec4(mix(red,amber,ribs*.57)*exposure,curtain*openEdge);
          return;
        }
        vec2 v=abs(p.xz);
        float ticks=(1.-smoothstep(.025,.031+fade,min(v.x,v.y)))*smoothstep(.78,.84,r);
        float edge=(1.-smoothstep(.022,.034+fade,1.-r))*openEdge;
        float hash=smoothstep(.0,.25,cos(36.*atan(p.z,p.x+.0001)-22.*r));
        float hatch=hash*smoothstep(.87,.91,r)*openEdge;
        float countdown=exp(-abs(r-charge)*45.);
        float reticle=1.-smoothstep(.01,.02+fade,min(abs(r-.099),min(v.x,v.y)+smoothstep(.16,.19,r)));
        float alert=max(edge,hatch*.48);
        float pop=max(reticle,ticks*openEdge);
        float bed=.09+.09*heat+.10*(1.-smoothstep(charge,charge+.06,r));
        vec3 tint=red*(.42+alert*.72)+amber*countdown*.86;
        tint=mix(tint,amber+vec3(.49,.45,.34),pop);
        gl_FragColor=vec4(tint*exposure,min(.98,bed+alert+countdown*.49+pop));
      }`,
  })
  material.forceSinglePass = true
  const field = new T.InstancedMesh(shape.geometry(), material, 6)
  field.frustumCulled = false
  field.renderOrder = 1
  const matrix = new T.Matrix4()
  const slot = new T.Color()
  field.setColorAt(0, slot)
  scene.add(field)
  return (m: Mission) => {
    const target = m.boss?.target
    field.visible = !!target
    if (!target) return
    charge.value = m.boss!.charge
    axis.value = m.barrage === 'line' ? -1 : m.barrage === 'cross' ? 1 : 0
    field.count = 0
    for (let i = 0; i < sites.length; i++) {
      const at = i ? m.flankingBlasts[i - 1] : target
      if (!at) {
        sites[i].set(100, 0, 100)
        continue
      }
      sites[i].copy(at)
      matrix.makeScale(radius, 0.44 + 0.7 * charge.value, radius)
      field.setMatrixAt(field.count, matrix.setPosition(at.x, at.y, at.z))
      field.setColorAt(field.count++, slot.setRGB(i, 0, 0))
      // Impact on a raised deck still causes damage in the lane below.
      if (at.y > 1) {
        field.setMatrixAt(field.count, matrix.setPosition(at.x, 0.06, at.z))
        field.setColorAt(field.count++, slot)
      }
    }
    field.instanceColor!.needsUpdate = field.instanceMatrix.needsUpdate = true
  }
}
