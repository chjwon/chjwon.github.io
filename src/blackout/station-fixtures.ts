import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { PowerUniforms } from './station-lighting'
import { stationTubes } from './mission'

// Four lanes per six-metre bay. One vec4 per row is shared by both eyes,
// the mirror pass, the light shafts and the cheap projected reflections.
export const tubeShader = `
  uniform vec4 tubePower[14];
  uniform bool damagedTubes;
  float tubeAt(vec2 p) {
    if(!damagedTubes)return 1.;
    int row=int(clamp(floor(p.y/6.)+7.,0.,13.));
    int lane=int(step(-4.75,p.x)+step(0.,p.x)+step(4.75,p.x));
    return tubePower[row][lane];
  }
  // Feather the missing pool out to the nearest neighbouring lights.
  // Preserve spill from the outside and the emergency circuit.
  float tubePool(vec2 p) {
    if(!damagedTubes||tubeAt(p)>.5)return 1.;
    float lane=abs(p.x)>4.75?6.8:2.7;
    vec2 d=abs(vec2(abs(p.x)-lane,mod(p.y,6.)-3.));
    vec2 mask=1.-smoothstep(vec2(.18,1.25),vec2(2.05,3.),d);
    return 1.-.91*mask.x*mask.y;
  }
`

// A torn tray hanging from its good end. Batch all damaged fixtures into
// one instanced draw, absent entirely until the first light goes out.
function tornTray() {
  const parts: T.BufferGeometry[] = []
  let motion = 0
  const rubber = 0x111922,
    steel = 0x637885,
    glass = 0xa5b9b8
  function part(g: T.BufferGeometry, color: number) {
    const tint = new T.Color(color)
    const rgb = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) tint.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.setAttribute('motion', new T.BufferAttribute(new Float32Array(rgb.length / 3).fill(motion), 1))
    parts.push(g)
  }
  function bar(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, angle = 0) {
    part(new T.BoxGeometry(w, h, d).rotateX(angle).translate(x, y, z), tint)
  }
  function cord(points: number[][], radius: number, tint: number) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    part(new T.TubeGeometry(curve, 14, radius, 5), tint)
  }
  // The lamp diffusers disappear, exposing burned contacts and stems.
  bar(0, 0.012, 0, 0.324, 0.032, 4.18, 0x273342)
  for (const end of [-1, 1]) {
    bar(0, -0.017, end * 2.08, 0.36, 0.118, 0.114, steel)
    for (const side of [-1, 1]) {
      bar(0.091 * side, -0.019, end * 1.982, 0.095, 0.081, 0.115, rubber)
      bar(0.091 * side, -0.024, end * 1.889, 0.046, 0.043, 0.091, 0xb08043)
    }
  }
  motion = 1
  const tilt = -0.39
  bar(0, -0.32, 0.99, 0.316, 0.04, 1.81, steel, tilt)
  for (const side of [-1, 1]) {
    bar(0.149 * side, -0.353, 1, 0.023, 0.067, 1.82, rubber, tilt)
    bar(0.084 * side, -0.234, 1.34, 0.061, 0.061, 1.04, glass, tilt)
  }
  bar(0.086, -0.482, 0.776, 0.043, 0.08, 0.19, glass, -0.81)
  motion = 0
  for (const side of [-1, 1]) bar(0.084 * side, -0.013, -1.615, 0.064, 0.052, 0.424, glass)
  bar(-0.092, -0.065, -1.337, 0.034, 0.043, 0.213, glass, 0.41)
  motion = 2
  cord(
    [
      [-0.08, 0, -0.92],
      [-0.044, -0.39, -0.65],
      [0.12, -0.718, -0.31],
      [0.083, -0.652, 0.16],
    ],
    0.019,
    rubber,
  )
  cord(
    [
      [-0.106, 0, -0.89],
      [-0.112, -0.44, -0.66],
      [-0.184, -0.574, -0.55],
      [-0.121, -0.86, -0.4],
    ],
    0.015,
    0xa03e25,
  )
  cord(
    [
      [-0.121, -0.86, -0.4],
      [-0.114, -0.885, -0.399],
      [-0.092, -0.934, -0.384],
    ],
    0.009,
    0xcd8c47,
  )
  const geometry = mergeGeometries(parts)
  for (const g of parts) g.dispose()
  return geometry
}

export function damagedFixtures(scene: T.Scene, grid: PowerUniforms) {
  const state = grid.tubePower.value
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.31 })
  const mesh = new T.InstancedMesh(tornTray(), material, stationTubes.length)
  const droppedAt = new Float32Array(state.length)
  const start = new T.InstancedBufferAttribute(new Float32Array(state.length), 1)
  mesh.geometry.setAttribute('hitTime', start)
  // A failed retaining clip drops the tray on one pivot. Drive the short
  // damped swing from the mission clock, including mirror and scope passes.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.circuit = grid.circuit
    shader.uniforms.arcs = grid.arcs
    shader.vertexShader =
      'attribute float motion,hitTime; uniform vec4 circuit; uniform float arcs;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float t=clamp(circuit.w-hitTime,0.,2.);
        if(t<2.&&arcs>0.){
          if(motion==1.){
            float a=.39*exp(-3.1*t)*(cos(11.*t)+.28*sin(11.*t));
            vec2 pivot=vec2(.022,1.83);
            transformed.yz=pivot+mat2(cos(a),sin(a),-sin(a),cos(a))*(position.yz-pivot);
          }else if(motion==2.){
            transformed.x+=position.y*.26*sin(8.*t)*exp(-1.87*t);
            transformed.y*=.35+.65*smoothstep(0.,.21,t);
          }
        }`,
      )
  }
  mesh.name = 'Haejin / broken lights'
  mesh.visible = false
  mesh.count = 0
  scene.add(mesh)
  const matrix = new T.Matrix4()
  return {
    update(broken?: ReadonlySet<number>) {
      if (!mesh.count && !broken?.size) return
      let changed = false
      for (let index = 0; index < state.length; index++) {
        const value = broken?.has(index) ? 0 : 1
        if (value === state[index]) continue
        state[index] = value
        droppedAt[index] = grid.circuit.value.w
        changed = true
      }
      if (!changed) return
      let count = 0
      for (const [index, { x, y, z }] of stationTubes.entries()) {
        if (state[index]) continue
        matrix.makeRotationY(index % 3 ? 0 : Math.PI).setPosition(x, y, z)
        mesh.setMatrixAt(count, matrix)
        start.setX(count, droppedAt[index])
        count++
      }
      start.needsUpdate = true
      grid.damagedTubes.value = count > 0
      mesh.count = count
      mesh.visible = count > 0
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
    },
    dispose() {
      scene.remove(mesh)
      mesh.dispose()
      material.dispose()
      mesh.geometry.dispose()
    },
  }
}
