import * as T from 'three'
import { waveClearance, waveSpeed } from './mission'

// Draw the free streamers and the spray they rip out of the road in one
// pass. Their roots and the surface of the field share the damage plane.
// The displaced tails only ever trail it. In particular, a player looking
// down during a boost should see the thickness of the passing front.
export function streamers(scene: T.Object3D) {
  const positions: number[] = [], indices: number[] = []
  const add = (id: number, segments: number) => {
    for (let i = 0; i <= segments; i++) {
      const a = positions.length / 3
      for (const side of [-1, 1]) positions.push(i / segments, side, id)
      if (i < segments) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  for (let i = 0; i < 24; i++) {
    add(i, 24)
    add(i + 24, 14)
  }
  for (let i = 0; i < 360; i++) add(i + 48, 1)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  // Position encodes ribbon coordinates, not positions in the frustum.
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0, 0.7, -3.5), 12)
  const uniforms = { time: { value: 0 }, crown: { value: waveClearance }, speed: { value: waveSpeed } }
  const material = new T.ShaderMaterial({
    transparent: true,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      uniform float time,crown,speed;
      varying vec2 along;
      varying float light,spray;
      float hash(float a){
        float x=fract(a*.1031);
        x*=x+33.33;
        return fract(x*(x+x));
      }
      float bend(float seed,float phase){
        float t=floor(phase);
        return mix(hash(seed+t),hash(seed+1.+t),smoothstep(0.,1.,fract(phase)))-.5;
      }
      void main(){
        float u=position.x,side=position.y,id=position.z;
        along=position.xy;
        spray=step(47.5,id);
        float i=mod(id,24.);
        float anchor=(i+.5)*.817-9.804+.27*(hash(i*7.2)-.5);
        float seed=i*7.71+16.;
        float phase=time*9.+seed;
        vec3 p,axis;
        float width;
        if(spray<.5){
          // Fork exactly at a parent vertex. Both legs share the slower
          // sway at their root. The tips twist independently in depth.
          float fork=step(23.5,id);
          float h=mix(u,mix(10./24.,1.,u),fork);
          float t=seed+h*17.;
          float reach=.48+.7*hash(seed);
          float split=u*fork;
          float sway=.59*bend(seed*3.,phase*.55);
          float k=4.*h*(1.-h);
          float j=.16*bend(t,phase)+.103*bend(t*3.,phase*1.53);
          float x=anchor+sway+h*(.62*bend(seed,phase*.47)) + k*j;
          p.x=x+split*(.68*sign(hash(i+2.)-.5)+.21*bend(t+54.,phase));
          p.y=crown*(1.-h)+k*.093*bend(t+3.,phase);
          p.z=-h*reach-.47*k-k*.32*bend(t+12.,phase)-.47*split;
          axis=vec3(0.,-crown,-reach);
          width=(.066+.034*k)*(1.-.36*fork);
          light=(.055+smoothstep(.35,.97,bend(seed+59.,phase*.61)+.5))*(1.-.38*fork);
        }else{
          // Time since this drop was ejected. Move the origin back to
          // the point where it was hit before integrating its trajectory.
          float cycle=fract(time*2.23+hash(id*2.7));
          float elapsed=cycle/2.23;
          float launch=1.96+3.48*hash(id+31.);
          axis=vec3(3.8*(hash(id+15.)-.5),launch,2.6+6.1*hash(id+77.));
          p=vec3(anchor+.68*(hash(id)-.5),.03,-.56-.76*hash(seed)-speed*elapsed)+axis*elapsed;
          p.y-=9.2*elapsed*elapsed;
          axis.y-=18.4*elapsed;
          p+=(u-.5)*axis*.023;
          width=.009+.016*hash(id*7.);
          light=smoothstep(0.,.08,cycle)*(1.-smoothstep(.37,1.,cycle));
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        vec2 d=(mat3(modelViewMatrix)*axis).xy;
        vec2 normal=vec2(-d.y,d.x)/max(.001,length(d));
        float adjusted=max(width,-eye.z*.0024);
        eye.xy+=normal*adjusted*side;
        light*=smoothstep(.6,2.2,-eye.z)*smoothstep(0.,.13,p.y)*width/adjusted;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      varying vec2 along;
      varying float light,spray;
      void main(){
        float d=abs(along.y);
        float core=1.-smoothstep(.034,.13+min(.5,fwidth(along.y)*.45),d);
        vec3 ice=vec3(.78,.99,1.);
        vec3 spark=vec3(.42,.87,1.)*2.73*(1.-d)*(1.-abs(along.x*2.-1.));
        vec3 bolt=vec3(.014,.31,1.12)*exp(-3.8*d)+ice*core*1.87;
        gl_FragColor=vec4(mix(bolt,spark,spray),light);
      }`,
  })
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.renderOrder = 4
  scene.add(mesh)
  return (active: boolean, front: number, time: number) => {
    mesh.visible = active
    mesh.position.z = front
    uniforms.time.value = time
  }
}
