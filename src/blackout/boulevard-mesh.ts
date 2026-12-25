import * as T from 'three'
import { Tile } from './boulevard-art'
type P = [number, number, number]
type Axis = 'x' | 'y' | 'z' | '-x' | '-z' | '-y'

// Bake each group (city, traffic and moving bus) down to one indexed mesh.
export class Geometry {
  private p: number[] = []
  private uv: number[] = []
  private rgb: number[] = []
  private ids: number[] = []
  private color = new T.Color()
  get vertexCount() {
    return this.p.length / 3
  }
  // Turn a parked vehicle around its own centre without another draw call.
  turnAround(first: number, x: number, z: number) {
    for (let i = 3 * first; i < this.p.length; i += 3) {
      this.p[i] = 2 * x - this.p[i]
      this.p[i + 2] = 2 * z - this.p[i + 2]
    }
  }
  quad(a: P, b: P, c: P, d: P, tint: number, tile = Tile.Metal, shade = 1) {
    const k = this.p.length / 3
    this.p.push(...a, ...b, ...c, ...d)
    this.ids.push(k, k + 1, k + 2, k, k + 2, k + 3)
    const x = tile % 8,
      y = 3 - Math.floor(tile / 8)
    const left = (x + 0.009) / 8,
      right = (x + 0.991) / 8,
      bottom = (y + 0.009) / 4,
      top = (y + 0.991) / 4
    this.uv.push(left, bottom, right, bottom, right, top, left, top)
    const { r, g, b: blue } = this.color.setHex(tint).multiplyScalar(shade)
    const low = tile === Tile.Metal && c[1] !== a[1] ? 0.68 : 1
    this.rgb.push(r * low, g * low, blue * low, r * low, g * low, blue * low, r, g, blue, r, g, blue)
  }
  panel(axis: Axis, x: number, y: number, z: number, w: number, h: number, tile: Tile, tint = 0xffffff, shade = 1) {
    const a = w / 2,
      b = h / 2,
      flip = axis[0] === '-' ? -1 : 1,
      u = a * flip,
      v = b * flip
    if (axis === 'x' || axis === '-x')
      this.quad([x, y - b, z + u], [x, y - b, z - u], [x, y + b, z - u], [x, y + b, z + u], tint, tile, shade)
    else if (axis === 'z' || axis === '-z')
      this.quad([x - u, y - b, z], [x + u, y - b, z], [x + u, y + b, z], [x - u, y + b, z], tint, tile, shade)
    else this.quad([x - a, y, z + v], [x + a, y, z + v], [x + a, y, z - v], [x - a, y, z - v], tint, tile, shade)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, lit = false) {
    this.panel('x', x + w * 0.5, y, z, d, h, Tile.Metal, tint, lit ? 1 : 0.76)
    this.panel('-x', x - w * 0.5, y, z, d, h, Tile.Metal, tint, lit ? 1 : 0.62)
    this.panel('z', x, y, z + d * 0.5, w, h, Tile.Metal, tint)
    this.panel('-z', x, y, z - d * 0.5, w, h, Tile.Metal, tint, lit ? 1 : 0.86)
    this.panel('y', x, y + h * 0.5, z, w, d, Tile.Metal, tint, lit ? 1 : 1.35)
    this.panel('-y', x, y - h * 0.5, z, w, d, Tile.Metal, tint, lit ? 1 : 0.34)
  }
  // Continuous strips between horizontal rings, useful for flared fenders,
  // sloping windscreens, and reinforced traffic barriers.
  taper(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    topW: number,
    topD: number,
    tint: number,
    dz = 0,
    glass = false,
  ) {
    const a = w * 0.5,
      b = d * 0.5,
      c = topW * 0.5,
      e = topD * 0.5,
      t = y + h,
      k = z + dz
    for (const s of [-1, 1]) {
      this.quad(
        [x + s * a, y, z + s * b],
        [x + s * a, y, z - s * b],
        [x + s * c, t, k - s * e],
        [x + s * c, t, k + s * e],
        tint,
        Tile.Metal,
        s === 1 ? 0.86 : 0.65,
      )
      this.quad(
        [x - s * a, y, z + s * b],
        [x + s * a, y, z + s * b],
        [x + s * c, t, k + s * e],
        [x - s * c, t, k + s * e],
        tint,
        glass ? Tile.Cabin : Tile.Metal,
        s === 1 ? 1 : 0.9,
      )
    }
    this.panel('y', x, t, k, topW, topD, Tile.Metal, tint, 1.1)
  }
  wheel(x: number, r: number, z: number, sign: number) {
    const ring = (x1: number, r1: number, x2: number, r2: number, tint: number) => {
      const at = (depth: number, radius: number, a: number): P => [
        x + sign * depth,
        r + Math.cos(a) * radius,
        z + Math.sin(a) * radius,
      ]
      for (let i = 0; i < 20; i++) {
        const a = i * Math.PI * 0.1,
          b = a + Math.PI * 0.1
        this.quad(
          at(x1, r1, a),
          at(x1, r1, b),
          at(x2, r2, b),
          at(x2, r2, a),
          tint,
          Tile.Metal,
          0.87 + 0.13 * Math.cos(a),
        )
      }
    }
    ring(-0.22, r, 0.012, r, 0x0a0e15)
    ring(0.012, r, 0.044, r * 0.92, 0x252c34)
    ring(0.044, r * 0.92, 0.045, r * 0.62, 0x11141b)
    ring(0.045, r * 0.62, 0.059, r * 0.55, 0xb2c0c3)
    ring(0.059, r * 0.55, 0.044, 0, 0x273846)
    ring(0.066, r * 0.25, 0.067, 0, 0x728997)
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i * 0.25
      this.box(
        x + sign * 0.062,
        r + r * 0.37 * Math.cos(a),
        z + r * 0.37 * Math.sin(a),
        0.014,
        r * 0.16,
        r * 0.16,
        0x8a949a,
      )
    }
  }
  mesh(material: T.Material) {
    const g = new T.BufferGeometry()
    g.setIndex(this.ids)
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    return new T.Mesh(g, material)
  }
}

export class Lights {
  private positions: number[] = []
  private offsets: number[] = []
  private colors: number[] = []
  private indices: number[] = []
  add(x: number, y: number, z: number, w: number, color: number, strength = 0.5, h = w, pulse = 0) {
    const start = this.positions.length / 3
    const tint = new T.Color(color).multiplyScalar(strength)
    for (let i = 0; i < 4; i++) {
      this.positions.push(x, y, z)
      this.offsets.push(i === 0 || i === 3 ? -w : w, i < 2 ? -h : h, pulse)
      this.colors.push(tint.r, tint.g, tint.b)
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  mesh(clock: T.IUniform<number>) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('offset', new T.Float32BufferAttribute(this.offsets, 3))
    g.setAttribute('tint', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.indices)
    return new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: { clock },
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        vertexShader: `
        uniform float clock;
        attribute vec3 tint,offset;
        varying vec3 glow;
        varying vec2 coord;
        void main(){
          vec4 view=modelViewMatrix*vec4(position,1.);
          float dim=abs(offset.z)>.1?.12+.88*pow(max(0.,sin(clock*13.*offset.z)),4.):1.;
          glow=tint*dim*exp(-view.z*view.z*.00013);
          view.xyz*=1.-min(.3,abs(offset.y)*.18/max(.1,-view.z));
          view.xy+=offset.xy;
          coord=sign(offset.xy);
          gl_Position=projectionMatrix*view;
        }`,
        fragmentShader: `
        varying vec3 glow;
        varying vec2 coord;
        void main(){
          float r=max(0.,1.-length(coord));
          gl_FragColor=vec4(glow,r*r*r);
          #include <colorspace_fragment>
        }`,
      }),
    )
  }
}

export function fire(points: P[], clock: T.IUniform<number>, noise: T.Texture) {
  const coords: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  for (const [x, y, z] of points) {
    const n = coords.length / 3
    for (let i = 0; i < 4; i++) {
      coords.push(x, y, z)
      uv.push(i === 0 || i === 3 ? -1 : 1, i < 2 ? 0 : 1)
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const g = new T.BufferGeometry()
  g.setIndex(idx)
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      uniforms: { clock, noise: { value: noise } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `
      varying vec2 q;
      varying float seed,fade;
      void main(){
        vec4 eye=modelViewMatrix*vec4(position,1.);
        fade=exp(-eye.z*eye.z*.00016);
        seed=position.z*.914;
        q=vec2(uv.x*3.4,uv.y*13.);
        eye.x+=q.x;
        eye.y+=q.y-.35;
        gl_Position=projectionMatrix*eye;
      }`,
      fragmentShader: `
      uniform sampler2D noise;
      uniform float clock;
      varying vec2 q;
      varying float seed,fade;
      float cloud(vec2 p){
        return .54*texture2D(noise,p*.009).r+.28*texture2D(noise,p*.021).g+
        .12*texture2D(noise,p*.056).b+.06*texture2D(noise,p*.125).a;
      }
      void main(){
        vec2 uv=vec2(q.x+sin(q.y*.6+clock*1.4+seed)*.087,q.y-clock*2.4)+seed;
        float v=cloud(uv*.69);
        float hot=1.-q.y*.35-abs(q.x)*.89+(cloud(uv*1.5)-.5)*1.6;
        float smoke=(1.-smoothstep(.14,1.,abs(q.x-.54*sin(seed+q.y*.52))/(1.23+.142*q.y)))*smoothstep(.25,.57,v);
        smoke*=1.-smoothstep(4.,13.,q.y);
        vec3 flames=mix(vec3(1.44,.087,.003),vec3(3.1,1.67,.47),smoothstep(.05,.84,hot));
        vec3 haze=vec3(.008,.01,.013)+vec3(.52,.071,.002)*exp(-q.y*1.3)*v;
        float alpha=smoothstep(-.13,.18,hot);
        gl_FragColor=vec4(mix(haze,flames,alpha),fade*min(1.,alpha+smoke*.92)*smoothstep(.0,.4,q.y));
        #include <colorspace_fragment>
      }`,
    }),
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  return mesh
}
