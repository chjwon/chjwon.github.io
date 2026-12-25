type Vec = [number, number, number]

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (v: Vec, k: number): Vec => [v[0] * k, v[1] * k, v[2] * k]
const sub = (a: Vec, b: Vec) => add(a, scale(b, -1))
const unit = (v: Vec) => scale(v, 1 / Math.hypot(...v))
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const mix = (a: Vec, b: Vec, t: number) => add(scale(a, 1 - t), scale(b, t))
const tau = Math.PI * 2

type Point = { center: Vec; side: Vec; color: Vec; width: number }

// Art-directed coils, joined by short curved filaments. Coordinates describe
// an abstract sculpture and aren't derived from a molecular structure.
function ribbonPath() {
  const path: Point[] = []
  function coil(a: Vec, b: Vec, turns: number, phase: number, color: Vec, guide?: Vec) {
    const axis = unit(sub(b, a))
    const u = unit(cross(axis, [0, 0, 1]))
    const v = cross(axis, u)
    const count = Math.round(turns * 72)
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const angle = (turns * t + phase) * tau
      const radial = add(scale(u, Math.cos(angle)), scale(v, Math.sin(angle)))
      const bend = Math.sin(Math.PI * t)
      const center = add(add(mix(a, b, t), scale(u, 0.07 * bend)), scale(radial, 0.105 + 0.013 * bend))
      const taper = Math.min(1, Math.min(t, 1 - t) * turns * 2.5)
      const width = 0.011 + 0.054 * taper * taper * (3 - 2 * taper)
      if (i === 0 && guide) {
        const end = path[path.length - 1]
        const p = add(end.center, scale(unit(sub(end.center, path[path.length - 2].center)), 0.2))
        const q = sub(center, scale(unit(add(scale(v, Math.cos(angle)), scale(u, -Math.sin(angle)))), 0.2))
        const tangent = scale(unit(sub(center, end.center)), 0.14)
        const handles = [end.center, p, sub(guide, tangent), guide, add(guide, tangent), q, center]
        for (let j = 1; j < 72; j++) {
          const f = (j % 36) / 36
          const [a, b, c, d] = handles.slice(j < 36 ? 0 : 3)
          const l = mix(mix(a, b, f), mix(b, c, f), f)
          const r = mix(mix(b, c, f), mix(c, d, f), f)
          path.push({
            center: mix(l, r, f),
            side: mix(end.side, axis, j / 72),
            color: mix(end.color, color, j / 72),
            width: 0.011,
          })
        }
      }
      path.push({ center, side: axis, width, color })
    }
  }

  coil([0.12, 0.05, -0.42], [-0.39, 0.73, -0.08], 3.4, 0.26, [0.28, 0.54, 0.85])
  coil([-0.68, 0.26, -0.04], [0.38, 0.56, -0.22], 4.6, 0.65, [0.18, 0.63, 0.85], [-0.69, 0.49, 0.06])
  coil([0.62, 0.44, -0.1], [0.27, -0.57, 0.04], 4.8, 0.8, [0.16, 0.8, 0.88], [0.6, 0.72, -0.12])
  coil([0.06, -0.65, -0.08], [-0.62, -0.2, -0.15], 3.7, 0.38, [0.27, 0.55, 0.92], [0.1, -0.75, 0.05])
  coil([-0.59, 0.33, 0.28], [-0.32, -0.43, 0.26], 3.3, 0.8, [0.15, 0.68, 0.75], [-0.8, 0.11, 0.12])
  coil([-0.38, -0.29, 0.44], [0.25, 0.49, 0.29], 4.3, 0.7, [0.48, 0.89, 0.99], [-0.54, -0.51, 0.46])
  coil([0.56, 0.22, 0.48], [0.01, -0.26, 0.54], 3, 0.02, [0.97, 0.63, 0.41], [0.58, 0.46, 0.41])
  coil([0.12, -0.46, 0.19], [0.18, 0.23, -0.08], 3.1, 0.2, [0.23, 0.66, 0.86], [-0.09, -0.51, 0.39])
  return path
}

// Sweep a rounded ribbon around the path. Bake a soft proximity shadow into
// the mesh once, so that only the view and lighting change during motion.
function geometry(path: Point[]) {
  const sides = 16
  const vertices = new Float32Array(path.length * sides * 11)
  const indices = new Uint16Array((path.length - 1) * sides * 6)
  path.forEach(({ center, side, color, width }, i) => {
    const tangent = unit(sub(path[Math.min(i + 1, path.length - 1)].center, path[Math.max(i - 1, 0)].center))
    const normal = unit(cross(tangent, side))
    const across = cross(normal, tangent)
    let shadow = 0
    for (let j = 0; j < path.length; j += 8) {
      if (Math.abs(i - j) < 24) continue
      const other = path[j].center
      const x = center[0] - other[0]
      const y = center[1] - other[1]
      const z = center[2] - other[2]
      shadow += Math.max(0, 0.12 - x * x - y * y - z * z)
    }
    const shade = Math.exp(-shadow * 0.27)
    for (let j = 0; j < sides; j++) {
      const x = Math.cos(j * tau / sides)
      const y = Math.sin(j * tau / sides)
      const p = add(center, add(scale(across, x * width), scale(normal, y * 0.011)))
      const n = unit(add(scale(across, x * 0.011), scale(normal, y * width)))
      const a = i * sides + j
      vertices.set([...p, ...n, ...color, shade, x], a * 11)
      if (i === 0) continue
      const b = i * sides + (j + 1) % sides
      indices.set([a, a - sides, b, b, a - sides, b - sides], (a - sides) * 6)
    }
  })
  return { vertices, indices }
}

const vertexShader = `
  attribute vec3 position, normal, color;
  attribute float shade, band;
  uniform vec2 angle;
  varying vec3 n, base;
  varying float depth, stripe;
  vec3 rotate(vec3 p) {
    vec2 s = sin(angle), c = cos(angle);
    p.xz = mat2(c.x, -s.x, s.x, c.x) * p.xz;
    p.yz = mat2(c.y, -s.y, s.y, c.y) * p.yz;
    return p;
  }
  void main() {
    vec3 p = rotate(position);
    n = rotate(normal);
    depth = p.z;
    stripe = band;
    base = color * shade;
    gl_Position = vec4(p.xy, -p.z, 1.0 - p.z * .12);
  }
`

const fragmentShader = `
  precision mediump float;
  varying vec3 n, base;
  varying float depth, stripe;
  void main() {
    vec3 N = normalize(n);
    vec3 key = normalize(vec3(-.45, .8, .6));
    vec3 eye = vec3(0., 0., 1.);
    float gloss = pow(max(dot(N, normalize(key + eye)), 0.), 38.);
    float rim = pow(1. - abs(N.z), 3.);
    float diffuse = .42 + .62 * max(dot(N, key), 0.) + depth * .19;
    vec3 color = base * diffuse + vec3(.67, .9, .98) * (.47 * gloss + .34 * rim);
    color += vec3(.04, .09, .19) * max(dot(N, -key), 0.);
    color += vec3(.61, .88, .97) * .17 * smoothstep(.85,.96, abs(stripe));
    color *= .98 + .02 * sin(stripe * 43.);
    gl_FragColor = vec4(color, 1.);
  }
`

export function createRibbonRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' })
  if (!gl) return lineDrawing(canvas)
  const program = gl.createProgram()
  if (!program) return
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexShader], [gl.FRAGMENT_SHADER, fragmentShader]] as const) {
    const shader = gl.createShader(type)
    if (!shader) return
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  const { vertices, indices } = geometry(ribbonPath())
  const mesh = gl.createBuffer()
  const index = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh)
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW)
  for (const [i, field] of ['position', 'normal', 'color', 'shade', 'band'].entries()) {
    const location = gl.getAttribLocation(program, field)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, i >= 3 ? 1 : 3, gl.FLOAT, false, 44, Math.min(i * 12, 40))
  }
  const angle = gl.getUniformLocation(program, 'angle')
  return {
    draw(yaw: number, pitch: number) {
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform2f(angle, yaw, pitch)
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)
    },
    dispose() {
      gl.deleteBuffer(mesh)
      gl.deleteBuffer(index)
      gl.deleteProgram(program)
    },
  }
}

// Keep the illustration interactive even in browsers with WebGL disabled.
function lineDrawing(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const path = ribbonPath().filter((_, i) => i % 3 === 0)
  return {
    draw(yaw: number, pitch: number) {
      const size = canvas.width / 2
      const segments = path.map(({ center: [x, y, z], color, width }) => {
        const d = z * Math.cos(yaw) - x * Math.sin(yaw)
        return {
          x: x * Math.cos(yaw) + z * Math.sin(yaw),
          y: y * Math.cos(pitch) + d * Math.sin(pitch),
          z: d * Math.cos(pitch) - y * Math.sin(pitch),
          color, width,
        }
      })
      ctx.setTransform(size, 0, 0, -size, size, size)
      ctx.clearRect(-1, -1, 2, 2)
      ctx.lineCap = 'round'
      const strokes = segments.slice(1).map((end, i) => ({ start: segments[i], end }))
      for (const { start, end } of strokes.sort((a, b) => a.start.z - b.start.z)) {
        ctx.strokeStyle = `rgb(${end.color.map((c) => Math.round(c * (180 + end.z * 100))).join(',')})`
        ctx.lineWidth = end.width
        ctx.beginPath()
        ctx.moveTo(start.x, start.y)
        ctx.lineTo(end.x, end.y)
        ctx.stroke()
      }
    },
    dispose() {},
  }
}
