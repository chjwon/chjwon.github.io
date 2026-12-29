import * as T from 'three'
import { Tile } from './mall-art'
import { Surfaces, type mallMaterials } from './mall-scene'

const steel = 0x61737d,
  iron = 0x18232d,
  trim = 0xadaca4,
  copper = 0x985131
const linen = 0xbfd2c8,
  brass = 0xd1a663,
  ice = 0xbbf5ec

function ward(b: Surfaces) {
  b.box(-11.6, -0.05, -20, 5.3, 0.1, 5.24, 0x586263)
  b.box(-11.72, 3.08, -20, 5.54, 0.14, 5.36, steel)
  b.box(-14.26, 1.5, -20, 0.25, 3.1, 5.4, iron)
  b.face('x', -14.12, 1.53, -20, 5.36, 3, Tile.Marble, 0x6b817b)
  b.box(-14.066, 1.426, -20, 0.15, 0.25, 5.29, 0x2d685e)
  for (const s of [-1, 1]) {
    b.box(-11.7, 1.52, -20 + s * 2.55, 5.36, 3, 0.16, 0x537973)
    b.face(s < 0 ? 'z' : '-z', -11.6, 1.53, -20 + s * 2.46, 5.14, 2.93, Tile.Marble, 0x93a69b)
    b.box(-11.4, 2.97, -20 + s * 1.06, 3.6, 0.08, 0.33, iron)
    b.box(-11.4, 2.913, -20 + s * 1.06, 3.47, 0.044, 0.241, ice, 1.7)
    b.box(-9.08, 1.25, -20 + s * 1.217, 0.46, 2.5, 0.05, 0x22373e)
    b.box(-8.85, 1.22, -20 + s * 1.176, 0.086, 2.42, 0.026, ice, -1.23)
    // Service lines sit behind the open leaves. Keep even the clamp
    // faces recessed past their innermost backplate at X -8.95.
    for (let i = 0; i < 4; i++) {
      const z = -20 + s * (1.95 + i * 0.078)
      b.pipe([-9.057, 0.19, z], [-9.057, 3.56, z], 0.027, i === 1 ? copper : steel)
    }
    for (const y of [0.43, 1.35, 2.27, 3.24]) b.box(-9.091, y, -20 + s * 2.05, 0.227, 0.104, 0.43, iron)
  }
  b.box(-8.735, 3.12, -20, 0.124, 0.046, 2.32, ice, -1.3)
}

export function wardBackup(b: Surfaces) {
  // Accordion privacy curtains. The unevenly bunched cloth silhouettes
  // the bed without blocking sight of the rescuers crossing the threshold.
  for (let i = 0; i < 36; i++) {
    const dx = i * 0.057,
      z = -19.09 + 0.06 * Math.sin(i * 1.2)
    b.box(-12.89 + dx, 1.48, z, 0.079, 2.29 + 0.035 * Math.sin(i * 3), 0.072, i % 5 < 3 ? 0x91c6b6 : 0x638979, 0.083)
    if (i % 3 === 1) b.pipe([-12.89 + dx, 2.59, z], [-12.89 + dx, 2.784, -19.09], 0.009, trim)
  }
  b.pipe([-12.96, 2.786, -19.09], [-10.7, 2.786, -19.09], 0.038, steel)
  for (let i = 0; i < 4; i++) {
    b.box(-13.72, 0.41 + i * 0.47, -20.78, 0.69, 0.414, 1.68, linen, 0.12)
    b.box(-13.34, 0.44 + i * 0.47, -20.78, 0.07, 0.046, 0.36, steel)
  }
  b.box(-13.861, 2.24, -20.74, 0.21, 0.391, 0.139, ice, 0.43)
  b.box(-13.858, 2.24, -20.74, 0.21, 0.139, 0.391, ice, 0.43)
}

export function bookshop(b: Surfaces) {
  const covers = [0xa29469, 0x738383, 0x4d465c, 0x3f696e, 0x9b5640, 0xc9bc8c, 0x3b3842]
  // Split the recessed display into physical rows, preserving the full
  // collision width. Only a few books lean or lie flat on each row.
  b.box(-2.5, 1.44, 23.407, 3.748, 2.015, 0.065, 0x312721)
  for (let r = 0; r < 4; r++) {
    const y = 0.523 + r * 0.464
    b.box(-2.5, y, 23.442, 3.697, 0.052, 0.175, 0x72523b)
    b.box(-2.5, y, 23.532, 3.649, 0.016, 0.018, brass)
    for (let i = 0; i < 41; i++) {
      if ((i + 8 * r) % 17 === 0) continue
      const h = 0.197 + 0.185 * (0.5 + 0.5 * Math.sin(i * 8.282 + r * 3.01))
      const z = 23.466 + 0.019 * Math.sin(i * 51 + r)
      const x = -2.5 + (i - 20) * 0.087
      b.box(x, y + 0.027 + h * 0.5, z, 0.078, h, 0.086, covers[(i * 23 + r * 11) % covers.length])
      if (i % 3) b.box(x, y + h - 0.021, z + 0.044, 0.064, 0.019, 0.003, linen)
    }
  }
  for (let i = -2; i <= 2; i++) b.box(-2.5 + i * 0.918, 1.452, 23.534, 0.054, 1.998, 0.068, 0x523c31)
  b.box(-2.5, 1.44, 23.59, 0.047, 1.92, 0.062, brass)
  for (const x of [-4.31, -0.69]) {
    b.box(x, 2.861, 23.625, 0.057, 0.773, 0.129, brass)
    b.box(x, 2.066, 23.723, 0.23, 0.388, 0.184, iron)
    b.box(x, 2.065, 23.833, 0.184, 0.291, 0.058, 0xffcc82, 0.84)
    for (const y of [1.976, 2.143]) b.box(x, y, 23.882, 0.209, 0.027, 0.04, iron)
  }
  b.box(-2.5, 2.47, 23.65, 3.95, 0.091, 0.417, 0x412d20)
  b.box(-2.5, 2.41, 23.814, 3.59, 0.064, 0.038, 0xffd391, 0.72)
  b.box(-2.5, 0.394, 23.663, 3.692, 0.18, 0.21, 0x492e28)
}

// Everything here is flush with an existing obstacle, overhead, or
// behind the room boundary. All additions share the architecture draw.
export function dressing(b: Surfaces, cover: number[][]) {
  ward(b)
  for (const side of [-1, 1]) {
    for (const k of [-1, 1])
      b.pipe([side * 2.01 + k * 0.07, 3.489, -42], [side * 2.01 + k * 0.07, 3.489, 42], 0.04, k < 0 ? copper : steel)
    for (let z = -39; z <= 39; z += 6) {
      b.box(side * 2.46, 3.31, z, 0.361, 0.037, 0.071, trim)
      for (const s of [-1, 1]) {
        b.box(side * 2.46, 3.34, z + s * 2.49, 0.382, 0.104, 0.121, steel)
        b.box(side * 2.46 + s * 0.115, 3.33, z, 0.033, 0.041, 4.93, trim)
      }
      b.box(side * 1.963, 3.416, z, 0.44, 0.056, 0.127, iron)
      b.box(side * 1.963, 3.605, z, 0.081, 0.38, 0.087, steel)
      if (z % 9 === 0 && z !== 27) {
        b.box(side * 8.21, 2.832, z, 0.838, 0.78, 0.128, iron)
        b.box(side * 8.21, 2.45, z, 0.811, 0.034, 0.149, trim)
        for (const s of [-1, 1]) {
          b.face(s > 0 ? 'z' : '-z', side * 8.21, 2.848, z + s * 0.07, 0.69, 0.524, Tile.Level, linen, 0.23)
          b.box(side * 8.42, 2.36, z + s * 0.022, 0.176, 0.091, 0.187, 0xff9761, 0.91)
        }
      }
    }
  }
  for (const [x, z, w, h, d] of cover) {
    if (h < 3) continue
    for (const side of [-1, 1]) {
      const u = x + side * (w / 2 - 0.04)
      b.box(u, 3.264, z, 0.13, 0.065, d + 0.014, trim)
      for (const s of [-1, 1]) {
        const v = z + s * (d / 2 - 0.04)
        b.box(u, 0.95, v, 0.166, 1.77, 0.164, steel)
        for (const y of [0.16, 0.58, 1.58, 3.033]) b.box(u, y, v, 0.191, 0.082, 0.194, y === 0.58 ? brass : iron)
        b.box(u, 2.469, v, 0.22, 0.116, 0.226, iron)
        b.box(u, 2.401, v, 0.13, 0.038, 0.148, 0xffbc76, 0.58)
      }
    }
  }
  // Sockets, rubber couplings and two runs of insulated cable feed the
  // hanging wayfinding boards. Keep the lowest point above the signs.
  for (const [x, z] of [
    [1.21, 24],
    [5.76, 0],
  ]) {
    b.box(x, 3.458, z, 3.43, 0.079, 0.299, steel)
    b.box(x + 0.95, 3.475, z, 0.313, 0.173, 0.411, iron)
    for (const side of [-1, 1]) {
      b.box(x + side * 1.589, 3.041, z, 0.065, 0.693, 0.292, steel)
      b.box(x + side * 1.592, 2.756, z, 0.076, 0.083, 0.322, trim)
      for (let i = 0; i < 11; i++) {
        const path = (j: number): [number, number, number] => [
          x - 1.19 + j * 0.19,
          3.68 - 0.216 * Math.sin((j * Math.PI) / 11),
          z + side * 0.08,
        ]
        b.pipe(path(i), path(i + 1), 0.021, side === 1 ? iron : copper)
      }
    }
  }
  // Brass information frame and recessed warm pin spots over the bus notice.
  for (const s of [-1, 1]) {
    b.box(4.2 + s * 1.061, 1.605, 29.531, 0.058, 1.359, 0.061, brass)
    b.box(4.2, 1.605 + s * 0.671, 29.531, 2.168, 0.046, 0.061, brass)
    b.box(4.2 + s * 0.824, 2.29, 29.559, 0.357, 0.121, 0.123, iron)
    b.box(4.2 + s * 0.824, 2.219, 29.559, 0.288, 0.033, 0.118, 0xffcd82, 0.66)
    b.box(4.2 + s * 1.173, 2.898, 29.574, 0.048, 0.612, 0.035, 0xffdd97, 0.27)
  }
  for (const [x, z] of [
    [-6.8, 15],
    [6.6, -14],
  ]) {
    for (const side of [-1, 1]) {
      b.box(x, 1.742, z + 0.421 * side, 1.06, 0.073, 0.08, steel)
      for (const s of [-1, 1]) {
        b.box(x + s * 0.491, 0.978, z + 0.408 * side, 0.047, 1.473, 0.077, iron)
        for (const y of [0.33, 0.7, 1.294, 1.692]) b.box(x + s * 0.491, y, z + 0.444 * side, 0.047, 0.049, 0.024, trim)
        const edge = x + s * 0.568
        b.pipe([edge, 0.489, z + side * 0.31], [edge + s * 0.091, 0.593, z + side * 0.31], 0.028, steel)
        b.pipe(
          [edge + s * 0.091, 0.593, z + side * 0.31],
          [edge + s * 0.091, 1.109, z + side * 0.31],
          0.029,
          side < 0 ? iron : copper,
        )
        b.pipe([edge + s * 0.091, 1.109, z + side * 0.31], [edge, 1.211, z + side * 0.31], 0.028, steel)
      }
    }
  }
}

export function mallBeams(uniforms: ReturnType<typeof mallMaterials>['uniforms']) {
  const positions: number[] = [],
    uv: number[] = [],
    faces: number[] = []
  function shaft(x: number, y: number, z: number) {
    const n = positions.length / 3
    for (let j = 0; j < 4; j++) positions.push(x, y, z)
    uv.push(-1, 0, 1, 0, 1, 1, -1, 1)
    faces.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  for (let z = -39; z <= 39; z += 6) for (const s of [-1, 1]) shaft(s * 2.46, 3.32, z)
  shaft(-8.55, 3.08, -20)
  shaft(4.2, 2.24, 29.62)
  const g = new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const m = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec2 bank; uniform vec4 state;
      varying vec2 coord; varying vec3 glow,pos;
      void main(){
        coord=uv;
        float f=1.-uv.y;
        bool backup=abs(mod(position.z,18.)-9.)<.4;
        float power=position.z<0.?bank.y:bank.x;
        glow=backup?vec3(.94,.52,.19):vec3(.37,.72,.98)*power;
        if(position.x< -7.)glow=vec3(.21,.95,.79)*(.46+.54*power);
        if(position.x>4.)glow=vec3(.86,.38,.09);
        vec2 side=normalize(vec2(viewMatrix[0][0],viewMatrix[2][0])+vec2(.00001));
        pos=position; pos.xz+=side*uv.x*(.55+1.47*f);pos.y*=uv.y;
        if(position.x< -7.)pos.x+=f*2.31;
        glow*=exp(-.002*dot(cameraPosition-position,cameraPosition-position));
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      uniform vec4 state;
      varying vec2 coord; varying vec3 glow,pos;
      void main(){
        float column=1.-coord.x*coord.x;
        float fade=smoothstep(0.,.26,coord.y)*(1.-smoothstep(.964,1.,coord.y));
        float dust=.91+.09*sin(dot(pos,vec3(2.,.8,1.))-.56*state.z);
        gl_FragColor=vec4(glow,column*column*fade*(.024+coord.y*.084)*dust);
        #include <colorspace_fragment>
      }`,
  })
  return new T.Mesh(g, m)
}
