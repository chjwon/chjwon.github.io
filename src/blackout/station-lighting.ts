import * as THREE from 'three'

// One clock for the fixtures, their haze, reflected light and the floor.
// X = intro progress, Y/Z = elapsed recovery time per relay, W = game time.
export function powerUniforms(fog: THREE.Color) {
  return {
    circuit: { value: new THREE.Vector4(1, -1, -1, 0) },
    muzzleLight: { value: new THREE.Vector4(0, 0, 0, 0) },
    hazeColor: { value: fog },
  }
}
export type PowerUniforms = ReturnType<typeof powerUniforms>

export const powerShader = `
  uniform vec4 circuit;
  uniform vec4 muzzleLight;
  uniform vec3 hazeColor;
  // Independent six-metre bays trip in sequence as the fault reaches the
  // player. Each relay then feeds a separate bank from its own position.
  vec2 powerAt(vec2 xz){
    float bay=floor(xz.y/6.)*6.+3.;
    float trip=.20+clamp((bay+39.)/78.,0.,1.)*.13;
    float initial=1.-smoothstep(trip,trip+.027,circuit.x);
    float wake=.52+.12*clamp((33.-bay)/72.,0.,1.);
    float emergency=smoothstep(wake,wake+.10,circuit.x);
    float a=abs(bay-13.)*.014;
    float b=abs(bay+16.)*.014;
    float left=smoothstep(a,a+.23,circuit.y);
    float right=smoothstep(b,b+.23,circuit.z);
    float mains=max(initial,mix(left,right,smoothstep(-1.,1.,xz.x)));
    return vec2(mains,emergency*(1.-mains));
  }
  float flare(vec3 p){
    vec3 d=p-muzzleLight.xyz;
    return muzzleLight.w*max(0.,3.6/(1.+dot(d,d))-.065);
  }
`

// Camera-facing shafts with a world-space vertical axis. A single indexed
// draw covers all lamps, including the additive halos and anamorphic streaks.
export function emergencyLamps(uniforms: PowerUniforms) {
  const position: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    mode: number[] = []
  function quad(x: number, y: number, z: number, kind: number) {
    const i = position.length / 3
    index.push(i, i + 1, i + 2, i, i + 2, i + 3)
    for (let j = 0; j < 4; j++) {
      position.push(x, y, z)
      uv.push(j === 0 || j === 3 ? -1 : 1, j < 2 ? 0 : 1)
      mode.push(kind)
    }
  }
  for (let z = -36; z <= 36; z += 12) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) quad(3.64 * side, 3.61, z, k)
      quad(side * 2.7, 4.35, z + 3, 3)
      quad(side * 6.8, 4.35, z - 3, 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(index)
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('kind', new THREE.Float32BufferAttribute(mode, 1))
  const m = new THREE.ShaderMaterial({
    uniforms,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      ${powerShader}
      attribute float kind;
      varying vec2 xy;
      varying vec3 tint;
      varying float beam;
      void main(){
        vec2 grid=powerAt(position.xz);
        vec3 p=position;
        xy=uv;
        float f=1.-uv.y;
        float d=length(cameraPosition-p);
        float visibility=smoothstep(1.,3.1,d)*exp(-d*d*.0008);
        bool strip=kind>2.5;
        beam=kind==0.||strip?1.:0.;
        float gain=strip?grid.x*.078:grid.y*(.88+.12*sin(circuit.w*1.43+p.z));
        tint=(strip?vec3(.42,.85,.94):vec3(1.,.065,.024))*gain*visibility;
        if (beam>.5){
          vec2 side=normalize(vec2(viewMatrix[0][0],viewMatrix[2][0])+vec2(.00001));
          p.xz+=side*uv.x*((strip?.66:.22)+f*1.93);
          if (!strip) p.x-=sign(position.x)*f*.89;
          p.y-=f*position.y;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        } else {
          xy.y=uv.y*2.-1.;
          vec4 pos=viewMatrix*vec4(p,1.);
          pos.xyz*=1.-clamp(.44/max(.01,-pos.z),0.,.18);
          pos.xy+=xy*(kind<1.5?vec2(2.38):vec2(2.68,.087));
          gl_Position=projectionMatrix*pos;
        }
      }`,
    fragmentShader: `
      varying vec2 xy;
      varying vec3 tint;
      varying float beam;
      void main(){
        float density=pow(max(0.,1.-length(xy)),3.);
        if(beam>.5){
          float lateral=1.-xy.x*xy.x;
          density=lateral*lateral*xy.y*.29*smoothstep(0.,.095,1.-xy.y);
        }
        gl_FragColor=vec4(tint,density);
        #include <colorspace_fragment>
      }`,
  })
  return new THREE.Mesh(g, m)
}
