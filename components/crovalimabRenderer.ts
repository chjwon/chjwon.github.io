// Fixed geometry for 5B71 biological assembly 1. See scripts/prepare-5b71.mjs.
type Mesh = { vertices: Uint8Array; indices: Uint16Array; target: boolean; sticks: boolean }
export type Camera = { yaw: number; pitch: number; zoom: number; focus: number; release: number }
type View = { draw: (pose: Camera) => void; dispose: () => void }

export async function loadComplex(signal: AbortSignal) {
  const response = await fetch('/samples/5b71.bin', { signal })
  if (!response.ok || !response.body) throw new Error('5B71 unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const buffer = await new Response(stream).arrayBuffer()
  const header = new DataView(buffer)
  const count = header.getUint32(4, true)
  if (header.getUint32(0) !== 0x35423731 || count < 6 || count > 32) throw new Error('Invalid 5B71 header')
  const parts: Mesh[] = []
  const centers = new Float32Array(buffer, 8, 9)
  let offset = 8 + centers.byteLength
  for (let i = 0; i < count; ++i) {
    const layer = header.getUint32(offset, true)
    const n = header.getUint32(offset + 4, true)
    const m = header.getUint32(offset + 8, true)
    if (layer > 5 || n > 65536 || m % 3) throw new Error('Invalid 5B71 layer')
    offset += 12
    parts.push({
      target: layer % 3 === 2, sticks: layer >= 3,
      vertices: new Uint8Array(buffer, offset, n * 12),
      indices: new Uint16Array(buffer, offset + n * 12, m),
    })
    offset += n * 12 + m * 2
  }
  if (offset !== buffer.byteLength) throw new Error('Invalid 5B71 data')
  return { parts, centers }
}

// Both fragments remain rigid. The opening is a display offset, not a measured distance.
// At release = 0 the original crystal pose is preserved in both views.
function projection({ yaw, pitch, zoom, focus, release }: Camera) {
  const a = Math.cos(pitch), b = Math.sin(pitch), c = Math.cos(yaw), d = Math.sin(yaw)
  const u = Math.cos(.19), v = Math.sin(.19)
  const rotation = new Float32Array([
    c*u, c*v, -d,
    b*d*u-a*v, b*d*v+a*u, b*c,
    a*d*u+b*v, a*d*v-b*u, a*c,
  ])
  const halfGap = 15 * release
  const width = (1-focus)*(60 + 24*Math.abs(d)) + focus*24 + halfGap
  const shift = (target: boolean) => [(1-focus)*20 + (target ? halfGap : -halfGap), -2*(1-focus), 0]
  return { rotation, shift, scale: zoom/width }
}

export function projectLabels(centers: Float32Array, pose: Camera) {
  const { rotation: m, scale, shift } = projection(pose)
  const [sx, sy] = shift(true)
  return ['His70','His72','His110'].map((label,i) => {
    const x = centers[3*i]+sx, y = centers[3*i+1]+sy, z = centers[3*i+2]
    return {
      label,
      x: 320 + 320*scale*(x*m[0]+y*m[3]+z*m[6]),
      y: 200 - 320*scale*(x*m[1]+y*m[4]+z*m[7]),
    }
  }).filter(p => p.x > 8 && p.x < 632 && p.y > 8 && p.y < 392).sort((a,b) => a.y-b.y)
}

const vertex = `
  attribute vec3 position, normal, color;
  uniform mat3 rotation;
  uniform vec3 shift;
  uniform float scale;
  varying vec3 n, base;
  varying float depth, radius;
  void main() {
    vec3 local = position / 256.;
    vec3 p = rotation * (local + shift);
    n = rotation * normal;
    depth = p.z;
    radius = length(local);
    base = color;
    gl_Position = vec4(p.x*scale, p.y*scale*1.6, -p.z/120., 1.);
  }
`
const fragment = `
  precision mediump float;
  varying vec3 n, base;
  varying float depth, radius;
  uniform float focus, sticks;
  void main() {
    vec3 N = normalize(n);
    if (N.z < 0.) N = -N;
    vec3 key = normalize(vec3(-.45, .65, .8));
    float diffuse = .41 + .63 * max(0., dot(N, key));
    float gloss = pow(max(0., dot(N, normalize(key + vec3(0., 0., 1.)))), 26.);
    vec3 rgb = (base * diffuse + gloss * .39) * clamp(.89 + depth * .015, .52, 1.16);
    float opacity = mix(1., .1 + .24*(1.-smoothstep(5.,20.,radius)), focus);
    gl_FragColor = vec4(rgb, mix(opacity, focus, sticks));
  }
`

export function renderComplex(canvas: HTMLCanvasElement, meshes: Mesh[]): View {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false, antialias: true, powerPreference: 'low-power' })
  if (!gl) return softwareView(canvas, meshes)
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    throw new Error('Could not initialize structure view')
  }
  gl.useProgram(program)
  gl.enable(gl.DEPTH_TEST)
  const uniforms = ['scale','rotation','shift','focus','sticks'].map(name => gl.getUniformLocation(program, name))
  const [scale, rotation, shift, focus, sticks] = uniforms
  const slots = ['position','normal','color'].map(name => gl.getAttribLocation(program, name))
  for (const slot of slots) gl.enableVertexAttribArray(slot)
  // Draw the sticks last with an independent depth buffer so the ribbons never hide them.
  const layers = [false,true].map(detail => meshes.filter(m => m.sticks === detail).map(mesh => {
    const vbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW)
    const ebo = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
    return { ...mesh, vbo, ebo }
  }))
  return {
    draw(pose) {
      const proj = projection(pose)
      gl.uniform1f(scale, proj.scale)
      gl.uniformMatrix3fv(rotation, false, proj.rotation)
      gl.uniform1f(focus, pose.focus)
      gl.clear(gl.COLOR_BUFFER_BIT)
      for (const [i, layer] of layers.entries()) {
        if (i && pose.focus < .01) continue
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.uniform1f(sticks, i)
        for (const mesh of layer) {
          gl.uniform3fv(shift, proj.shift(mesh.target))
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo)
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ebo)
          gl.vertexAttribPointer(slots[0], 3, gl.SHORT, false, 12, 0)
          gl.vertexAttribPointer(slots[1], 3, gl.BYTE, true, 12, 6)
          gl.vertexAttribPointer(slots[2], 3, gl.UNSIGNED_BYTE, true, 12, 9)
          gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0)
        }
      }
    },
    dispose() {
      for (const mesh of layers.flat()) {
        gl.deleteBuffer(mesh.vbo)
        gl.deleteBuffer(mesh.ebo)
      }
      gl.deleteProgram(program)
    },
  }
}

// Without WebGL, render the same coordinates as depth-tested points.
function softwareView(canvas: HTMLCanvasElement, meshes: Mesh[]): View {
  const w = canvas.width = 800, h = canvas.height = 500
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  const z = new Float32Array(w*h)
  const layers = meshes.map(mesh => ({
    ...mesh, points: new Uint16Array(new Set(mesh.indices)),
    coords: new Int16Array(mesh.vertices.buffer, mesh.vertices.byteOffset, mesh.vertices.length/2),
  }))
  return {
    draw(pose) {
      const { rotation: m, shift, scale } = projection(pose)
      image.data.fill(0)
      z.fill(-Infinity)
      for (const { vertices, target, sticks, coords, points } of layers) {
        if (sticks && pose.focus < .01) continue
        const alpha = sticks ? pose.focus : 1 - .87*pose.focus
        const [sx,sy] = shift(target)
        for (const index of points) {
          const x = coords[6*index]/256 + sx, y = coords[6*index+1]/256 + sy, d = coords[6*index+2]/256
          const u = Math.round(w/2 + (x*m[0]+y*m[3]+d*m[6])*scale*w/2)
          const v = Math.round(h/2 - (x*m[1]+y*m[4]+d*m[7])*scale*w/2)
          if (u<2 || u>=w-2 || v<2 || v>=h-2) continue
          const depth = x*m[2]+y*m[5]+d*m[8]
          const layerDepth = depth + (sticks ? 200 : 0)
          for (let j=-2; j<=2; j++) for (let k=-2; k<=2; k++) {
            if (j*j+k*k > (sticks ? 2 : 5)) continue
            const offset = (v+j)*w + u+k
            if (z[offset] >= layerDepth) continue
            z[offset] = layerDepth
            const light = .82 + depth*.012 - (j+k)*.07
            for (let c=0; c<3; c++) image.data[4*offset+c] = vertices[index*12+9+c]*light + 13
            image.data[4*offset+3] = 255*alpha
          }
        }
      }
      ctx.putImageData(image, 0, 0)
    },
    dispose() {},
  }
}
