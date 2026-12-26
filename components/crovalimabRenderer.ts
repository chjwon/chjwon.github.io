import data from '../data/crovalimab.json'
import { createGeometry } from './trajectoryGeometry'

export type Camera = { yaw: number; pitch: number; zoom: number; focus: number }
type View = { draw: (pose: Camera, positions: Float32Array) => void; dispose: () => void }
type Mesh = ReturnType<typeof createGeometry>['ribbons']

// All chains share one camera transform. No pH-dependent display offset.
function projection({ yaw, pitch, zoom, focus }: Camera) {
  const a = Math.cos(pitch), b = Math.sin(pitch), c = Math.cos(yaw), d = Math.sin(yaw)
  const u = Math.cos(.19), v = Math.sin(.19)
  const rotation = new Float32Array([
    c*u, c*v, -d,
    b*d*u-a*v, b*d*v+a*u, b*c,
    a*d*u+b*v, a*d*v-b*u, a*c,
  ])
  const width = (1-focus)*(62 + 24*Math.abs(d)) + focus*29
  const shift = [22-25*focus, -6+3.5*focus, 0]
  return { rotation, shift, scale: zoom/width }
}

export function projectLabels(positions: Float32Array, pose: Camera) {
  const { rotation: m, scale, shift } = projection(pose)
  return data.topology.rings.map((ring,i) => {
    const label = ['His70','His72','His110'][i]
    const [x,y,z] = shift.map((offset,k) =>
      offset + ring.reduce((sum,atom) => sum + positions[3*atom+k], 0) / ring.length)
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
    vec3 local = position;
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

export function renderComplex(canvas: HTMLCanvasElement): View {
  const { ribbons, sticks: bonds } = createGeometry(data.topology)
  const meshes = [ribbons, bonds]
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
  const layers = meshes.map(mesh => {
    const vbo = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
    gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices.byteLength, gl.DYNAMIC_DRAW)
    const ebo = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW)
    return { ...mesh, vbo, ebo, frame: null as Float32Array | null }
  })
  return {
    draw(pose, positions) {
      const proj = projection(pose)
      gl.uniform1f(scale, proj.scale)
      gl.uniformMatrix3fv(rotation, false, proj.rotation)
      gl.uniform3fv(shift, proj.shift)
      gl.uniform1f(focus, pose.focus)
      gl.clear(gl.COLOR_BUFFER_BIT)
      for (const [i, mesh] of layers.entries()) {
        if (i && pose.focus < .01) continue
        // Independent depth for the interface so its sticks remain visible.
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.uniform1f(sticks, i)
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo)
        if (mesh.frame !== positions) {
          mesh.update(positions)
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.vertices)
          mesh.frame = positions
        }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ebo)
        slots.forEach((slot,j) => gl.vertexAttribPointer(slot, 3, gl.FLOAT, false, 36, 12*j))
        gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0)
      }
    },
    dispose() {
      for (const mesh of layers) {
        gl.deleteBuffer(mesh.vbo)
        gl.deleteBuffer(mesh.ebo)
      }
      gl.deleteProgram(program)
    },
  }
}

// Without WebGL, draw depth-tested ribbon samples and continuous, rounded bonds.
function softwareView(canvas: HTMLCanvasElement, meshes: Mesh[]): View {
  const w = canvas.width = 800, h = canvas.height = 500
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(w, h)
  const z = new Float32Array(w*h)
  const { bonds, colors } = data.topology
  const projected = new Float32Array(colors.length*3)
  const [ribbons] = meshes
  return {
    draw(pose, positions) {
      const { rotation: m, shift: [sx,sy,sz], scale } = projection(pose)
      const px = scale*w/2
      image.data.fill(0)
      z.fill(-Infinity)
      ribbons.update(positions)
      const { vertices } = ribbons
      for (let i = 0; i < vertices.length; i += 9) {
        const x = vertices[i] + sx, y = vertices[i+1] + sy, d = vertices[i+2] + sz
        const u = Math.round(w/2 + (x*m[0]+y*m[3]+d*m[6])*px)
        const v = Math.round(h/2 - (x*m[1]+y*m[4]+d*m[7])*px)
        if (u<2 || u>=w-2 || v<2 || v>=h-2) continue
        const depth = x*m[2]+y*m[5]+d*m[8]
        for (let j=-2; j<=2; j++) for (let k=-2; k<=2; k++) {
          if (j*j+k*k > 5) continue
          const offset = (v+j)*w + u+k
          if (z[offset] >= depth) continue
          z[offset] = depth
          const light = .82 + depth*.012 - (j+k)*.07
          for (let c=0; c<3; c++) image.data[4*offset+c] = 255*vertices[i+6+c]*light + 13
          image.data[4*offset+3] = 255*(1-.87*pose.focus)
        }
      }
      if (pose.focus >= .01) {
        z.fill(-Infinity)
        for (let i = 0; i < positions.length; i += 3) {
          const x = positions[i]+sx, y = positions[i+1]+sy, d = positions[i+2]+sz
          projected[i] = w/2 + (x*m[0]+y*m[3]+d*m[6])*px
          projected[i+1] = h/2 - (x*m[1]+y*m[4]+d*m[7])*px
          projected[i+2] = x*m[2]+y*m[5]+d*m[8]
        }
        // Distance to the projected segment gives rounded ends at any zoom.
        for (const [a,b] of bonds) {
          const x = projected[3*a], y = projected[3*a+1], d = projected[3*a+2]
          const dx = projected[3*b]-x, dy = projected[3*b+1]-y, dz = projected[3*b+2]-d
          const len2 = dx*dx+dy*dy || 1
          const radius = px*(colors[a] === 0xf4a1ff || colors[b] === 0xf4a1ff ? .235 : .16)
          const left = Math.max(0,Math.floor(x+Math.min(0,dx)-radius))
          const right = Math.min(w-1,Math.ceil(x+Math.max(0,dx)+radius))
          const top = Math.max(0,Math.floor(y+Math.min(0,dy)-radius))
          const bottom = Math.min(h-1,Math.ceil(y+Math.max(0,dy)+radius))
          for (let v = top; v <= bottom; v++) for (let u = left; u <= right; u++) {
            const t = Math.min(1,Math.max(0,((u-x)*dx+(v-y)*dy)/len2))
            const rx = u-x-t*dx, ry = v-y-t*dy, dist = Math.sqrt(rx*rx+ry*ry)
            const depth = d+t*dz, offset = v*w+u
            if (dist >= radius+.5 || z[offset] >= depth) continue
            z[offset] = depth
            const color = colors[t < .5 ? a : b]
            const light = 1.04 + depth*.012 - (.27*dist+.16*(rx+ry))/radius
            for (let c=0; c<3; c++) image.data[4*offset+c] = ((color >> (16-8*c)) & 255)*light
            image.data[4*offset+3] = 255*pose.focus*Math.min(1,radius+.5-dist)
          }
        }
      }
      ctx.putImageData(image, 0, 0)
    },
    dispose() {},
  }
}
