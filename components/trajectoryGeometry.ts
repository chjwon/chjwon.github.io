export type Topology = {
  chains: string[]
  bonds: number[][]
  colors: number[]
  rings: number[][]
}

// Positions are in Å. The first atoms are the Cα traces in chain order.
// Reuse the control points, scratch vectors and GPU-ready buffers between frames.
class Vec {
  x = 0
  y = 0
  z = 0
  set(x: number, y: number, z: number) {
    this.x = x
    this.y = y
    this.z = z
    return this
  }
  read(p: Float32Array, i: number) { return this.set(p[3*i], p[3*i+1], p[3*i+2]) }
  sub(a: Vec, b: Vec) { return this.set(a.x-b.x, a.y-b.y, a.z-b.z) }
  negate() { return this.set(-this.x, -this.y, -this.z) }
  add(a: Vec, k: number) { return this.set(this.x+k*a.x, this.y+k*a.y, this.z+k*a.z) }
  dot(a: Vec) { return this.x*a.x + this.y*a.y + this.z*a.z }
  cross(a: Vec, b: Vec) {
    return this.set(a.y*b.z-a.z*b.y, a.z*b.x-a.x*b.z, a.x*b.y-a.y*b.x)
  }
  unit() {
    const n = Math.sqrt(this.dot(this))
    return n > 1e-7 ? this.set(this.x/n, this.y/n, this.z/n) : this.set(1, 0, 0)
  }
}

// Orthonormal cross section. Fall back to a transverse axis for straight traces.
function orient(tangent: Vec, side: Vec, up: Vec) {
  up.cross(tangent, side)
  if (up.dot(up) < 1e-8) {
    if (Math.abs(tangent.x) < .8) side.set(1, 0, 0)
    else side.set(0, 1, 0)
    up.cross(tangent, side)
  }
  side.cross(up.unit(), tangent)
}

const sides = 12
const circle = Array.from({ length: sides }, (_, i) => {
  const theta = i*2*Math.PI/sides
  return { x: Math.cos(theta), y: Math.sin(theta) }
})
const stride = 9

// Each tube is a strip of rings with closed ends. Bonds duplicate the middle
// ring so that the two atom colors meet without a gradient or a seam.
function surface(lengths: number[], split = false) {
  const count = lengths.reduce((sum, length) => sum + length*sides, 0)
  if (count > 65536) throw new Error('Trajectory mesh exceeds 16-bit index limit')
  const vertices = new Float32Array(count*stride)
  const faces: number[] = []
  let start = 0
  for (const length of lengths) {
    for (let i = 1; i < length; i++) {
      if (split && i === length/2) continue
      for (let k = 0; k < sides; k++) {
        const row = start + (i-1)*sides
        const a = row+k, b = row+(k+1)%sides
        faces.push(a,b,a+sides, b,b+sides,a+sides)
      }
    }
    const end = start + (length-1)*sides
    for (let k = 1; k < sides-1; k++) {
      faces.push(start,start+k+1,start+k, end,end+k,end+k+1)
    }
    start = end + sides
  }
  return { vertices, indices: new Uint16Array(faces) }
}

function paint(v: Float32Array, begin: number, end: number, color: number) {
  const r = (color >> 16 & 255)/255, g = (color >> 8 & 255)/255, b = (color & 255)/255
  for (let i = begin*sides*stride; i < end*sides*stride; i += stride) {
    v[i+6] = r
    v[i+7] = g
    v[i+8] = b
  }
}

const samples = 6
const radius = .33
function profile(chain: string) {
  const widths = new Float32Array((chain.length-1)*samples+1).fill(radius)
  // Fixed secondary structure prevents arrows from flickering between MD samples.
  for (const run of chain.matchAll(/E{2,}|H{2,}/g)) {
    const start = run.index!
    const end = start + run[0].length-1
    const strand = run[0][0] === 'E'
    const width = strand ? 1.35 : 1.15
    for (let k = Math.max(0, start*samples-4); k <= Math.min(widths.length-1, end*samples+3); k++) {
      const t = k/samples
      const remaining = end+.5-t
      const body = radius + (width-radius)*Math.min(1, (t-start)*1.5+1, remaining*1.5)
      widths[k] = strand && remaining <= 1 ? radius + (2.22-radius)*remaining : body
    }
  }
  return widths
}

function ribbons({ chains, colors }: Topology) {
  const widths = chains.map(profile)
  const mesh = surface(widths.map(w => w.length))
  const v = mesh.vertices
  const points = () => Array.from({ length: Math.max(...chains.map(s => s.length)) }, () => new Vec())
  const ca = points(), controls = points(), guides = points(), axes = points()
  const center = new Vec(), tangent = new Vec(), side = new Vec(), up = new Vec(), bend = new Vec()
  let offset = 0, atom = 0
  for (let c = 0; c < chains.length; c++) {
    const end = offset + widths[c].length
    paint(v, offset, end, colors[atom])
    offset = end
    atom += chains[c].length
  }
  function update(positions: Float32Array) {
    let base = 0, out = 0
    for (let c = 0; c < chains.length; c++) {
      const seq = chains[c], last = seq.length-1
      for (let i = 0; i <= last; i++) ca[i].read(positions, base+i)
      base += seq.length
      for (let i = 0; i <= last; i++) {
        const a = ca[Math.max(0,i-1)], b = ca[i], d = ca[Math.min(last,i+1)]
        tangent.sub(d,a)
        bend.sub(a,b).add(d,1).add(b,-1)
        controls[i].set(b.x,b.y,b.z).add(bend, seq[i] === 'E' ? .2 : 0)
        // The pleat alternates sign along a strand. Its binormal tracks the
        // sheet's width direction. A helical ribbon follows the local helix axis.
        if (seq[i] === 'E') {
          guides[i].cross(tangent,bend)
          if (i%2) guides[i].negate()
        } else if (seq[i] === 'H') {
          guides[i].sub(ca[Math.min(last,i+2)], ca[Math.max(0,i-2)])
        } else guides[i].set(0,0,0)
      }
      for (let i = 0; i <= last; i++) {
        tangent.sub(controls[Math.min(last,i+1)], controls[Math.max(0,i-1)]).unit()
        const axis = axes[i].set(0,0,0)
        if (seq[i] === 'C') {
          if (i) axis.add(axes[i-1],1)
        } else {
          for (let j = Math.max(0,i-2); j <= Math.min(last,i+2); j++) {
            if (seq[j] === seq[i]) axis.add(guides[j], 3-Math.abs(i-j))
          }
        }
        orient(tangent,axis,up)
        if (i && axis.dot(axes[i-1]) < 0) axis.negate()
      }
      // Uniform cubic B-spline and its derivative give a smooth centerline
      // and tangent, without connecting the end of one chain to the next.
      for (let k = 0; k < widths[c].length; k++) {
        const i = Math.min(last-1,Math.floor(k/samples))
        const t = k/samples-i, s = 1-t
        const a = controls[Math.max(0,i-1)], b = controls[i], d = controls[i+1], e = controls[Math.min(last,i+2)]
        center.set(0,0,0).add(a,s*s*s/6).add(b,(4-6*t*t+3*t*t*t)/6)
          .add(d,(4-6*s*s+3*s*s*s)/6).add(e,t*t*t/6)
        tangent.set(0,0,0).add(a,-s*s).add(b,3*t*t-4*t).add(d,4*s-3*s*s).add(e,t*t).unit()
        side.set(0,0,0).add(axes[i],s).add(axes[i+1],t)
        orient(tangent,side,up)
        const width = widths[c][k]
        for (const { x,y } of circle) {
          const u = x*width, w = y*radius
          v[out] = center.x + u*side.x + w*up.x
          v[out+1] = center.y + u*side.y + w*up.y
          v[out+2] = center.z + u*side.z + w*up.z
          const nx = x/width, ny = y/radius, scale = 1/Math.sqrt(nx*nx+ny*ny)
          v[out+3] = (nx*side.x + ny*up.x)*scale
          v[out+4] = (nx*side.y + ny*up.y)*scale
          v[out+5] = (nx*side.z + ny*up.z)*scale
          out += stride
        }
      }
    }
  }
  return { ...mesh, update }
}

function sticks({ bonds, colors }: Topology) {
  // Hemispheres at both atom centers and straight half-bonds to their midpoint.
  const rings = [-75,-45,0,0,0,0,45,75].map(degrees => ({
    axial: Math.sin(degrees*Math.PI/180), radial: Math.cos(degrees*Math.PI/180),
  }))
  const mesh = surface(bonds.map(() => rings.length), true)
  const v = mesh.vertices
  bonds.forEach(([a,b],i) => {
    const start = i*rings.length, mid = start + rings.length/2
    paint(v,start,mid,colors[a])
    paint(v,mid,start+rings.length,colors[b])
  })
  const a = new Vec(), b = new Vec(), mid = new Vec()
  const tangent = new Vec(), side = new Vec(), up = new Vec()
  function update(positions: Float32Array) {
    let out = 0
    for (const [i,j] of bonds) {
      a.read(positions,i)
      b.read(positions,j)
      mid.set(0,0,0).add(a,.5).add(b,.5)
      tangent.sub(b,a).unit()
      orient(tangent,side.set(0,1,0),up)
      const r = colors[i] === 0xf4a1ff || colors[j] === 0xf4a1ff ? .235 : .16
      for (let k = 0; k < rings.length; k++) {
        const origin = k < 3 ? a : k > 4 ? b : mid
        const { axial, radial } = rings[k]
        for (const { x,y } of circle) {
          const nx = axial*tangent.x + radial*(x*side.x+y*up.x)
          const ny = axial*tangent.y + radial*(x*side.y+y*up.y)
          const nz = axial*tangent.z + radial*(x*side.z+y*up.z)
          v[out] = origin.x+r*nx
          v[out+1] = origin.y+r*ny
          v[out+2] = origin.z+r*nz
          v[out+3] = nx
          v[out+4] = ny
          v[out+5] = nz
          out += stride
        }
      }
    }
  }
  return { ...mesh, update }
}

export function createGeometry(topology: Topology) {
  return { ribbons: ribbons(topology), sticks: sticks(topology) }
}
