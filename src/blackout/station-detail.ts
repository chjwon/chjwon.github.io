import * as THREE from 'three'
import { radio, relays, turnout } from './mission'
import { powerShader, type PowerUniforms } from './station-lighting'
import { detailAtlas, Finish, wearTexture } from './station-detail-art'

type Point = [number, number, number]
const iron = 0x263239,
  inox = 0x9caaa9,
  steel = 0x556878,
  rubber = 0x10191e,
  oxide = 0xa24b34

// Extrude to a single indexed draw. The same section can be a square
// support, a sloping gusset, or a run of cylindrical conduit.
class Frame {
  private positions: number[] = []
  private colors: number[] = []
  private uvs: number[] = []
  private indices: number[] = []
  private tint = new THREE.Color()

  private quad(a: Point, b: Point, c: Point, d: Point, color: number, finish = Finish.Paint) {
    const v = this.positions.length / 3
    this.positions.push(...a, ...b, ...c, ...d)
    this.indices.push(v, v + 1, v + 2, v, v + 2, v + 3)
    const rgb = this.tint.setHex(color)
    for (let i = 0; i < 4; i++) this.colors.push(rgb.r, rgb.g, rgb.b)
    const boarding = finish >= Finish.Platform
    const w = boarding ? 128 : 256
    const u = boarding ? ((finish - Finish.Platform) % 8) * 128 : (finish % 4) * 256
    const t = boarding ? 512 + Math.floor((finish - Finish.Platform) / 8) * 256 : Math.floor(finish / 4) * 256
    const l = (u + 4) / 1024,
      r = (u + w - 4) / 1024,
      top = 1 - (t + 4) / 1024,
      bottom = 1 - (t + 252) / 1024
    this.uvs.push(l, bottom, r, bottom, r, top, l, top)
  }
  panel(
    face: 'x' | '-x' | 'z' | '-z' | 'y' | '-y',
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    f: Finish,
    color = 0xffffff,
  ) {
    const u = (w / 2) * (face.startsWith('-') ? -1 : 1),
      v = h / 2
    if (face.endsWith('z'))
      this.quad([x - u, y - v, z], [x + u, y - v, z], [x + u, y + v, z], [x - u, y + v, z], color, f)
    else if (face.endsWith('x'))
      this.quad([x, y - v, z + u], [x, y - v, z - u], [x, y + v, z - u], [x, y + v, z + u], color, f)
    else this.quad([x - v, y, z - u], [x - v, y, z + u], [x + v, y, z + u], [x + v, y, z - u], color, f)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    this.beam([x, y, z - d / 2], [x, y, z + d / 2], w, h, color)
  }
  beam(a: Point, b: Point, w: number, h: number, color: number, n = 4, cap = false) {
    const axis = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize()
    const u = (Math.abs(axis.y) > 0.98 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0))
      .cross(axis)
      .normalize()
    const v = new THREE.Vector3().crossVectors(axis, u)
    const ring = (p: Point, k: number): Point => {
      const angle = (k * 2 * Math.PI) / n
      const r = (n === 4 ? (k === 0 || k === 3 ? 1 : -1) : Math.cos(angle)) * w * 0.5
      const t = (n === 4 ? (k < 2 ? 1 : -1) : Math.sin(angle)) * h * 0.5
      return [p[0] + r * u.x + t * v.x, p[1] + r * u.y + t * v.y, p[2] + r * u.z + t * v.z]
    }
    const low = Array.from({ length: n }, (_, i) => ring(a, i)),
      high = Array.from({ length: n }, (_, i) => ring(b, i))
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      this.quad(low[i], low[j], high[j], high[i], color)
    }
    if (n === 4) {
      this.quad(low[3], low[2], low[1], low[0], color)
      this.quad(high[0], high[1], high[2], high[3], color)
    } else if (cap) {
      for (let i = 0; i < n; i += 2) {
        this.quad(b, high[i], high[i + 1], high[(i + 2) % n], color)
      }
    }
  }
  cable(points: Point[], diameter: number, color: number, segments = 16) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    const tube = new THREE.TubeGeometry(path, segments, diameter * 0.5, 6)
    const from = (idx: number): Point =>
      new THREE.Vector3().fromBufferAttribute(tube.attributes.position, idx).toArray()
    for (let j = 0; j < segments; j++)
      for (let k = 0; k < 6; k++) {
        const v = j * 7 + k
        this.quad(from(v), from(v + 7), from(v + 8), from(v + 1), color)
      }
    tube.dispose()
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setIndex(this.indices)
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2))
    g.computeVertexNormals()
    return g
  }
  mesh(grid: PowerUniforms) {
    const g = this.geometry()
    const map = detailAtlas(),
      wear = wearTexture()
    const material = new THREE.ShaderMaterial({
      uniforms: { ...grid, surface: { value: map }, wear: { value: wear } },
      vertexColors: true,
      vertexShader: `
        varying vec3 p,n,tint;
        varying vec2 st;
        void main(){
          st=uv;
          tint=color;
          n=normal;
          p=position;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:
        powerShader +
        `
        varying vec3 p,n,tint;
        varying vec2 st;
        uniform sampler2D surface,wear;
        void main(){
          vec2 state=powerAt(p.xz);
          vec3 eye=cameraPosition-p;
          vec3 view=normalize(eye);
          vec3 material=tint*texture2D(surface,st).rgb;
          float track=smoothstep(-4.,12.,p.x);
          float dz=mod(p.z+6.,12.)-6.;
          vec3 toLamp=vec3(sign(p.x)*3.64-p.x,3.65-p.y,-dz);
          float lamp=exp(-length(toLamp)*1.02);
          float face=.69+.22*n.y+.16*n.x;
          float ambient=.48+.52*smoothstep(.08,.87,p.y);
          vec3 red=vec3(1.,.16,.047)*lamp*state.y;
          vec3 sky=vec3(.19,.48,.7)*sideLight(p)*(state.y+.72*state.x);
          vec3 field=stationField(p.xz,state);
          vec3 base=vec3(.28,.41,.53)*(.15+.46*track);
          vec3 diffuse=base*(.05+state.y)+vec3(.52,.64,.67)*state.x+field*.77;
          diffuse+=sky*(.24+.58*max(n.x,0.));
          diffuse+=vec3(.42,.75,1.)*(arcGlow(p)*state.y+fault(p))*4.;
          vec3 shade=diffuse*face+red*(.45+1.7*max(0.,dot(n,normalize(toLamp))));
          vec3 ray=reflect(-view,n);
          float grazing=pow(clamp(1.-dot(n,view),0.,1.),3.);
          float metallic=step(.75,st.y)*(1.-step(.25,st.x));
          vec3 reflection=vec3(.65,.89,1.)*track*(.04+.13*state.y+.18*state.x);
          float high=p.x+ray.x*(4.42-p.y)/max(.03,ray.y);
          float proximity=min(abs(abs(high)-2.7),abs(abs(high)-6.8));
          reflection+=state.x*step(.03,ray.y)*exp(-proximity*5.)*vec3(.82,.96,1.);
          reflection+=red*(.46+1.62*max(0.,dot(ray,normalize(toLamp))));
          // Weathering follows gravity on vertical surfaces. The unbroken
          // steel differs from the mottled aggregate below the drip rail.
          float stone=step(.75,st.y)*step(.25,st.x)*(1.-step(.5,st.x));
          vec2 uv=vec2(p.x+p.z,p.y+abs(n.y)*p.z);
          float drip=texture2D(wear,uv*vec2(.41,.015)).r;
          float pit=texture2D(wear,uv*1.96).r;
          float stain=texture2D(wear,uv*.054).r;
          vec2 edge=abs(fract(st*4.)-.5)*2.;
          float rim=smoothstep(.69,.97,max(edge.x,edge.y));
          float patina=smoothstep(.43,.83,.33*drip+.14*pit+.53*stain);
          float roughness=1.-.22*patina*(stone+metallic);
          float shadow=1.-stone*(.23*rim+.12*edge.y+.29*patina);
          vec3 col=shade*material*ambient*shadow*roughness;
          col*=1.+(stone+.27*metallic)*(pit-.51)*.51;
          col+=red*vec3(.027,.006,.014)*metallic;
          col+=vec3(1.,.72,.38)*state.x*exp(-abs(p.x+8.64)*3.-abs(p.y-2.61)*2.5)*material;
          col+=reflection*(.043+grazing*.49)*(.22+.78*metallic)*roughness;
          col+=(material+.25)*vec3(1.,.58,.32)*(flare(p)+headlamp(p));
          col=mix(hazeColor,col,exp(-.000289*dot(eye,eye)));
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
    })
    material.addEventListener('dispose', () => {
      map.dispose()
      wear.dispose()
    })
    return new THREE.Mesh(g, material)
  }
}

// The lowest diagonal is above the warning light. The concrete skin and
// junction boxes stay inside each column's existing movement boundary.
function platform(b: Frame) {
  for (let z = -36; z <= 36; z += 12) {
    for (const sign of [-1, 1]) {
      const x = sign * 4.5
      for (const d of [-1, 1]) {
        const face = d > 0 ? 'z' : '-z'
        const side = d > 0 ? 'x' : '-x'
        for (const [y, h] of [
          [0.976, 0.431],
          [1.565, 0.66],
          [2.09, 0.31],
          [3.89, 0.47],
        ]) {
          b.panel(face, x, y, z + d * 0.428, 0.731, h, Finish.Concrete, 0xb7c5c8)
          b.panel(side, x + d * 0.428, y, z, 0.731, h, Finish.Concrete, 0xb7c5c8)
        }
        b.panel(face, x, 0.494, z + d * 0.457, 0.82, 0.32, Finish.Louvre)
        b.panel(side, x + d * 0.457, 0.494, z, 0.82, 0.32, Finish.Louvre)
        // Vented back and a narrow polished lip under each station board.
        if (sign !== (z % 24 === 0 ? -1 : 1)) b.panel(face, x, 3.18, z + d * 0.452, 0.65, 0.47, Finish.Vent)
        b.box(x, 2.74, z + d * 0.456, 0.86, 0.043, 0.043, inox)
        // Paired webs with a contrasting lower flange and gusset straps.
        const feet = x + d * 0.43,
          top = x + d * 1.72
        b.beam([feet, 4.13, z], [top, 4.9, z], 0.21, 0.22, steel)
        b.beam([feet, 4.03, z], [top, 4.8, z], 0.28, 0.044, inox)
        b.box(x + d * 0.47, 4.28, z, 0.095, 0.54, 0.45, iron)
        b.box(top, 4.826, z, 0.5, 0.1, 0.46, steel)
        for (const t of [-1, 1]) b.box(x + d * 0.537, 4.24, z + t * 0.16, 0.04, 0.066, 0.066, inox)
      }
      // Ribbed safety guard and the electric feed to the battery lamp.
      const lx = x - 0.86 * sign
      for (const d of [-1, 1]) {
        b.box(lx, 3.653, z + d * 0.194, 0.299, 0.019, 0.019, rubber)
        for (const k of [-1, 0, 1]) b.box(lx + k * 0.123, 3.65, z + d * 0.194, 0.017, 0.191, 0.019, iron)
      }
      for (const d of [-1, 1]) b.box(lx, 3.554, z + d * 0.194, 0.312, 0.021, 0.03, iron)
      b.beam([x - sign * 0.574, 3.96, z], [x - sign * 0.574, 4.72, z], 0.048, 0.048, oxide, 8)
      b.box(x - sign * 0.58, 4.53, z, 0.26, 0.076, 0.37, inox)

      // Strapped return pipes with a painted union and ring seals.
      const pipe = x + 0.479 * sign
      const side = sign > 0 ? 'x' : '-x'
      for (const d of [-1, 1]) {
        b.beam([pipe, 0.28, z + d * 0.314], [pipe, 4.82, z + d * 0.314], 0.056, 0.056, d < 0 ? steel : inox, 8)
        for (const y of [0.61, 1.875, 3.91]) b.box(pipe, y, z + d * 0.314, 0.075, 0.061, 0.116, iron)
      }
      if (sign < 0 && z % 24 === 0) {
        b.box(pipe, 1.42, z, 0.09, 1.21, 0.509, iron)
        b.box(pipe + 0.036 * sign, 1.45, z, 0.037, 1.09, 0.474, 0x8fa195)
        b.panel(side, pipe + 0.059 * sign, 1.73, z, 0.377, 0.295, Finish.Breaker)
        b.panel(side, pipe + 0.059 * sign, 1.16, z, 0.384, 0.19, Finish.Louvre)
        b.box(pipe + 0.064 * sign, 1.43, z + 0.16, 0.03, 0.165, 0.04, rubber)
      }
      if (z % 24 === 0 && sign < 0) {
        b.box(x + 0.479, 1.39, z, 0.093, 0.78, 0.62, 0x364d44)
        b.panel('x', x + 0.527, 1.39, z, 0.533, 0.607, Finish.Rescue)
      }
    }
  }
}

// Independent cable, sprinkler and ventilation systems. Conduit runs
// behind the hanging clocks and has to clear the fluorescent housings.
function systems(b: Frame) {
  for (const [x, y, d, tint] of [
    [-1.3, 4.66, 0.131, oxide],
    [-1.08, 4.65, 0.092, inox],
    [-0.91, 4.65, 0.092, steel],
    [5.63, 4.68, 0.102, oxide],
    [5.81, 4.68, 0.1, inox],
    [-7.68, 4.53, 0.12, rubber],
    [-7.42, 4.64, 0.21, steel],
  ]) {
    b.beam([x, y, -43], [x, y, 43], d, d, tint, 10)
    for (let z = -39; z < 42; z += 6)
      b.beam([x, y, z - 0.047], [x, y, z + 0.047], d + 0.04, d + 0.04, tint === oxide ? 0xccc1a5 : iron, 8)
  }
  for (let z = -42; z <= 42; z += 6) {
    for (const [x, w] of [
      [-1.12, 0.73],
      [5.71, 0.58],
      [-7.5, 0.81],
    ]) {
      b.box(x, 4.51, z, w, 0.051, 0.082, steel)
      for (const d of [-1, 1]) b.box(x + d * w * 0.45, 4.7, z, 0.034, 0.459, 0.055, inox)
    }
    b.box(0.43, 4.744, z, 1.81, 0.27, 0.104, iron)
    b.box(0.43, 4.579, z, 1.94, 0.066, 0.143, inox)
  }
  // Folded steel air trunk and inset return grilles, with seam strips.
  b.box(0.43, 4.78, 0, 1.72, 0.36, 86, 0x657681)
  for (let z = -39; z <= 39; z += 6) {
    b.panel('-y', 0.43, 4.595, z, 5.91, 1.68, Finish.Concrete, 0x8d9da2)
    for (const k of [-1, 1]) b.box(0.43, 4.594, z + k * 1.49, 1.75, 0.04, 0.034, iron)
    if (z % 12 === 3 || z % 12 === -9) {
      b.box(0.43, 4.558, z, 1.273, 0.089, 2.1, iron)
      b.panel('-y', 0.43, 4.507, z, 1.98, 1.19, Finish.Louvre)
    }
  }
  // Inspection camera with a hood, gimbal, wall arm and black lens.
  for (const [x, z, d] of [
    [-3.1, 24, 1],
    [3.54, 0, -1],
    [-3.13, -24, -1],
    [7.9, 36, -1],
  ]) {
    b.box(x, 4.419, z, 0.081, 0.911, 0.081, iron)
    b.box(x, 3.96, z, 0.19, 0.18, 0.203, steel)
    b.beam([x, 3.94, z - 0.25 * d], [x, 3.763, z + 0.266 * d], 0.241, 0.238, 0xc3c6b8)
    b.beam([x, 4.05, z - 0.236 * d], [x, 3.846, z + 0.38 * d], 0.289, 0.061, inox)
    b.beam([x, 3.773, z + 0.22 * d], [x, 3.737, z + 0.317 * d], 0.147, 0.147, rubber)
    b.box(x, 3.723, z + 0.321 * d, 0.089, 0.086, 0.018, 0x365967)
  }
}

function trackside(b: Frame) {
  // The 24m train cars have doors at +9,+3,-3,-9. Number from
  // the leading end and keep the departure aperture at -33 clear.
  for (let z = -39; z <= 39; z += 6) {
    b.panel('y', 7.322, 0.009, z, 0.513, 0.485, Finish.Platform + (45 - z) / 6)
    for (const d of [-1, 1]) {
      b.box(7.37, 0.008, z + d * 1.18, 0.604, 0.009, 0.055, 0xf5e8cd)
      b.box(7.62, 0.008, z + d * 0.976, 0.064, 0.009, 0.46, 0xf5e8cd)
    }
  }
  // Beyond the platform edge, catenaries track the roof of the train.
  // The bronze contact wire always clears its 3.58 m body.
  b.beam([11.3, 4.35, -82], [11.3, 4.35, 82], 0.038, 0.038, 0xb98c66, 6)
  b.box(15.127, -0.85, 0, 0.64, 1.63, 129, iron)
  b.box(14.799, -0.2, 0, 0.064, 0.093, 129, steel)
  b.box(14.73, 3.44, 0, 0.05, 0.049, 163, iron)
  b.box(14.68, 3.31, 0, 0.041, 0.033, 163, iron)
  for (let z = -54; z <= 54; z += 12) {
    b.box(15.41, 2.48, z, 0.269, 8.12, 0.32, iron)
    b.box(15.27, 2.48, z, 0.067, 8.12, 0.497, steel)
    b.box(15.21, 0.14, z, 0.581, 3.34, 0.38, steel)
    b.box(13.03, 5.37, z, 4.73, 0.132, 0.14, steel)
    b.beam([15.4, 4.23, z], [12.32, 5.37, z], 0.102, 0.092, iron)
    b.beam([15.4, 6.26, z], [10.68, 5.4, z], 0.042, 0.042, steel)
    b.box(11.3, 4.9, z, 0.055, 1.12, 0.065, iron)
    for (let i = 0; i < 6; i++) b.box(11.3, 4.92 + i * 0.057, z, 0.169, 0.025, 0.169, 0xcfd0c3)
    for (let k = 0; k < 4; k++) {
      const h = (a: number) => 4.87 + 0.51 * (a * 0.5 - 1) ** 2
      b.beam([11.3, h(k), z + 3 * k], [11.3, h(k + 1), z + 3 * k + 3], 0.041, 0.04, iron)
      b.box(11.3, (h(k) + 4.35) / 2, z + 3 * k, 0.014, h(k) - 4.35, 0.016, iron)
    }
    if (Math.abs(z) > 43) continue
    b.panel('-x', 14.918, 1.21, z, 0.37, 0.773, Finish.Guard)
    b.box(15.216, 2.73, z, 0.338, 0.391, 0.563, 0x92a3a6)
    b.panel('-x', 15.038, 2.73, z, 0.391, 0.26, Finish.Louvre)
  }
}

function stores(b: Frame) {
  for (const z of [-36, 0, 24]) {
    for (const k of [-1, 1]) {
      b.box(-8.68, 0.57, z + k * 3.61, 0.11, 0.078, 3.14, steel)
      b.box(-8.68, 2.27, z + k * 3.61, 0.11, 0.052, 3.14, iron)
      b.box(-8.73, 2.56, z + k * 3.62, 0.178, 0.314, 3.08, steel)
      b.panel('x', -8.636, 2.56, z + k * 3.62, 2.97, 0.272, Finish.Louvre)
      b.box(-8.673, 2.72, z + k * 2.07, 0.33, 0.11, 0.438, rubber)
      b.box(-8.646, 2.649, z + k * 2.07, 0.296, 0.053, 0.374, 0xffe3b5)
      b.box(-8.735, 1.674, z + k * 5.02, 0.236, 2.34, 0.304, iron)
      b.beam([-8.613, 0.42, z + k * 4.79], [-8.613, 4.11, z + k * 4.79], 0.074, 0.074, steel, 8)
      b.box(-8.598, 1.62, z + k * 4.79, 0.18, 0.466, 0.289, 0x98a19b)
      b.panel('x', -8.502, 1.62, z + k * 4.79, 0.219, 0.251, Finish.Breaker)
    }
    b.box(-8.643, 3.988, z, 0.28, 0.103, 10.67, inox)
  }
  // Bakery shutter and a short striped canvas awning on two stays.
  b.box(-8.875, 1.49, 27.61, 0.092, 1.43, 1.11, 0x945834)
  b.panel('x', -8.824, 1.49, 27.61, 1.024, 1.37, Finish.Bread)
  for (let i = 0; i < 21; i++) {
    const z = 24 + (i - 10) * 0.212
    const color = i % 2 ? 0xa53e24 : 0xeed4a2
    b.beam([-8.68, 2.9, z], [-8.034, 2.609, z], 0.212, 0.047, color)
    b.box(-8.045, 2.537, z, 0.04, 0.151, 0.212, color)
    b.box(-8.04, 2.49, z, 0.052, 0.018, 0.212, 0x81341f)
  }
  for (const k of [-1, 1]) {
    b.beam([-8.62, 2.34, 24 + k * 2.04], [-8.048, 2.588, 24 + k * 2.04], 0.036, 0.042, steel)
  }
}

function departure(b: Frame) {
  // An exposed terminal and short service loops above the platform clock.
  b.box(0.05, 4.381, 24, 4.94, 0.098, 0.245, steel)
  b.box(0.05, 4.333, 24, 4.93, 0.031, 0.271, inox)
  b.box(-0.894, 4.45, 24, 0.337, 0.32, 0.404, iron)
  for (const s of [-1, 1]) {
    b.panel(s > 0 ? 'z' : '-z', -0.894, 4.45, 24 + s * 0.204, 0.284, 0.21, Finish.Louvre)
    b.cable(
      [
        [-0.876, 4.534, 24],
        [-1.226, 4.465, 24 + s * 0.137],
        [-1.36, 4.283, 24 + s * 0.107],
        [-1.26, 4.161, 24],
      ],
      0.036,
      rubber,
      10,
    )
    for (const x of [-2.07, -1.09, -0.988, 2.368]) b.box(x, 3.7, 24 + s * 0.114, 0.034, 0.95, 0.047, steel)
    for (const y of [3.248, 4.156]) b.box(0.69, y, 24 + s * 0.12, 3.364, 0.032, 0.049, inox)
    for (const x of [-0.949, 2.327])
      for (const y of [3.294, 4.109]) b.box(x, y, 24 + s * 0.125, 0.023, 0.023, 0.024, inox)
    const point = (i: number): Point => [
      -1.58 + 0.431 * Math.cos((i * Math.PI) / 20),
      3.7 + 0.431 * Math.sin((i * Math.PI) / 20),
      24 + s * 0.137,
    ]
    for (let i = 0; i < 40; i++) b.beam(point(i), point(i + 1), 0.046, 0.027, inox)
    b.box(-1.58, 3.7, 24 + s * 0.129, 0.026, 0.026, 0.042, oxide)
  }
}

// The faceplates, indicator strips, radio pickup and throw lever themselves
// stay in the mission scene. These are the permanently installed fittings.
function switchgear(b: Frame) {
  for (const { x, z } of relays) {
    b.box(x, 1.856, z, 1.093, 0.033, 0.789, steel)
    b.box(x, 1.873, z, 0.831, 0.016, 0.653, iron)
    b.panel('y', x, 1.882, z, 0.568, 0.74, Finish.Vent)
    for (const s of [-1, 1]) {
      const frame = z + s * 0.415
      b.box(x, 1.636, frame, 1.045, 0.065, 0.051, iron)
      b.box(x, 1.596, frame, 0.94, 0.019, 0.131, inox)
      b.box(x, 0.965, frame, 0.959, 0.026, 0.057, steel)
      b.box(x + 0.25, 0.863, frame, 0.27, 0.082, 0.048, iron)
      b.panel(s > 0 ? 'z' : '-z', x + 0.25, 0.863, frame + s * 0.028, 0.245, 0.064, Finish.Louvre)
      b.box(x - 0.19, 0.567, z + s * 0.441, 0.176, 0.061, 0.061, oxide)
      for (const t of [-1, 1]) {
        const side = x + t * 0.496
        b.box(side, 0.95, frame, 0.051, 1.461, 0.038, iron)
        b.box(side, 1.281, frame, 0.055, 0.571, 0.051, steel)
        b.box(side, 1.387, frame, 0.063, 0.064, 0.056, inox)
        b.box(side, 1.169, frame, 0.063, 0.063, 0.056, inox)
        b.box(side, 0.262, frame, 0.131, 0.11, 0.063, rubber)
        b.box(side, 0.262, frame + s * 0.037, 0.069, 0.064, 0.023, steel)
        b.box(side, 0.074, frame, 0.156, 0.147, 0.091, steel)
        const edge = x + t * 0.576
        b.box(edge, 1.349, z + s * 0.19, 0.067, 0.544, 0.218, iron)
        b.panel(t > 0 ? 'x' : '-x', edge + t * 0.034, 1.349, z + s * 0.19, 0.183, 0.503, Finish.Louvre)
        for (const y of [0.536, 0.921]) {
          b.box(edge, y, z + s * 0.3, 0.076, 0.119, 0.141, iron)
          b.box(edge + t * 0.03, y, z + s * 0.3, 0.089, 0.086, 0.09, inox)
        }
        b.cable(
          [
            [edge, 0.921, z + s * 0.3],
            [edge + t * 0.114, 0.899, z + s * 0.291],
            [edge + t * 0.162, 0.664, z + s * 0.23],
            [edge + t * 0.135, 0.548, z + s * 0.271],
            [edge, 0.536, z + s * 0.3],
          ],
          0.044,
          s > 0 ? oxide : rubber,
          12,
        )
      }
    }
  }
  // Buried feed to the track turnout, capped where it joins the plinth.
  for (const side of [-1, 1]) {
    const { x, z } = turnout
    const u = x + side * 0.558
    b.box(u, 0.72, z, 0.033, 0.934, 0.731, iron)
    b.panel(side > 0 ? 'x' : '-x', u + side * 0.019, 0.567, z, 0.534, 0.421, Finish.Louvre)
    b.panel(side > 0 ? 'x' : '-x', u + side * 0.019, 0.994, z, 0.256, 0.247, Finish.Breaker)
    b.box(x, 0.174, z + side * 0.446, 0.918, 0.077, 0.04, iron)
    b.panel(side > 0 ? 'z' : '-z', x, 0.174, z + side * 0.47, 0.893, 0.066, Finish.Guard)
    b.box(x + side * 0.501, 0.7, z + 0.407, 0.061, 0.934, 0.075, steel)
    b.box(x + side * 0.501, 0.7, z - 0.407, 0.061, 0.934, 0.075, steel)
  }

  // The radio can be taken, leaving an empty charging cradle.
  const { x, z } = radio
  b.box(x, 0.802, z, 0.318, 0.054, 0.252, iron)
  b.box(x, 0.828, z, 0.255, 0.026, 0.154, rubber)
  for (const s of [-1, 1]) b.box(x + s * 0.125, 0.844, z, 0.027, 0.076, 0.168, steel)
  b.box(x - 0.057, 0.838, z + 0.112, 0.071, 0.016, 0.021, 0xe9be62)
  b.cable(
    [
      [x, 0.809, z - 0.063],
      [x, 0.82, z - 0.189],
      [x + 0.159, 0.823, z - 0.205],
      [x + 0.28, 0.82, z - 0.139],
      [x + 0.302, 0.818, z + 0.163],
      [x + 0.358, 0.818, z + 0.31],
      [x + 0.449, 0.761, z + 0.391],
      [x + 0.48, 0.497, z + 0.372],
    ],
    0.016,
    rubber,
    24,
  )
  b.box(x + 0.47, 0.482, z + 0.363, 0.066, 0.126, 0.057, iron)
}

export function createStationDetails(scene: THREE.Scene, grid: PowerUniforms) {
  const b = new Frame()
  platform(b)
  systems(b)
  trackside(b)
  stores(b)
  departure(b)
  switchgear(b)
  const mesh = b.mesh(grid)
  mesh.name = 'Haejin / structural fittings'
  scene.add(mesh)
}

// Mounted to the collectible itself so no parts remain floating above
// the cradle after pickup. The upper-left tile in both atlases is paint.
export function detailRadio(lost: THREE.Mesh) {
  const b = new Frame()
  const { x, z } = radio
  const knob = x + 0.042
  const tip = x - 0.061
  b.beam([tip, 1.1, z], [tip, 1.183, z], 0.049, 0.049, rubber, 12)
  b.beam([tip, 1.17, z], [tip, 1.38, z], 0.033, 0.033, iron, 12)
  for (let j = 0; j < 5; j++)
    b.beam([tip, 1.141 + 0.008 * j, z], [tip, 1.146 + 0.008 * j, z], 0.053, 0.053, j === 0 ? inox : steel, 10)
  b.beam([tip, 1.375, z], [tip, 1.405, z], 0.037, 0.037, rubber, 12, true)
  b.beam([knob, 1.11, z], [knob, 1.166, z], 0.071, 0.071, iron, 16)
  b.beam([knob, 1.164, z], [knob, 1.166, z], 0.071, 0.071, steel, 16, true)
  b.box(knob, 1.167, z + 0.011, 0.006, 0.004, 0.021, 0xf0c050)
  for (let i = 0; i < 16; i++) {
    const angle = (i * Math.PI) / 8
    b.box(knob + 0.036 * Math.cos(angle), 1.14, z + 0.036 * Math.sin(angle), 0.005, 0.033, 0.005, steel)
  }
  for (const s of [-1, 1]) {
    const face = z + s * 0.074
    b.box(x, 1.009, face, 0.193, 0.012, 0.011, steel)
    b.box(x, 1.081, face, 0.177, 0.009, 0.012, steel)
    // Channel 08, in the free area between signal bars and battery.
    for (const u of [x + 0.013, x + 0.026]) {
      for (const d of [-1, 1]) {
        b.box(u + d * 0.004, 1.045, face, 0.0025, 0.021, 0.004, rubber)
        b.box(u, 1.045 + d * 0.0095, face, 0.01, 0.0025, 0.004, rubber)
      }
    }
    b.box(x + (s > 0 ? 0.026 : 0.013), 1.045, face, 0.01, 0.0025, 0.004, rubber)
    b.box(x, 0.987, face, 0.177, 0.026, 0.012, iron)
    for (const i of [-1, 0, 1])
      b.box(x + 0.055 * i, 0.987, face + s * 0.006, 0.044, 0.017, 0.009, i === 1 ? 0xd46b28 : inox)
    for (let j = 0; j < 6; j++) b.box(x, 0.876 + j * 0.017, face, 0.15, 0.007, 0.012, steel)
    for (const d of [-1, 1]) {
      b.beam([x + d * 0.097, 0.856, face], [x + d * 0.097, 1.091, face], 0.019, 0.017, 0x435564, 8)
      b.box(x + d * 0.089, 0.873, face, 0.015, 0.014, 0.023, inox)
      b.box(x + d * 0.096, 1.094, face, 0.014, 0.014, 0.023, inox)
    }
    b.box(x + s * 0.114, 0.971, z, 0.019, 0.166, 0.097, iron)
    b.box(x + s * 0.124, 1.021, z, 0.01, 0.034, 0.083, s > 0 ? 0xdb7935 : steel)
    for (let i = 0; i < 7; i++) b.box(x + s * 0.124, 0.918 + 0.011 * i, z, 0.01, 0.005, 0.076, steel)
  }
  const g = b.geometry()
  const tint = g.getAttribute('color'),
    n = g.getAttribute('normal')
  for (let i = 0; i < n.count; i++) {
    const gain = 0.84 + 0.36 * n.getY(i) + 0.11 * n.getZ(i) + 0.18 * n.getX(i)
    tint.setXYZ(i, tint.getX(i) * gain, tint.getY(i) * gain, tint.getZ(i) * gain)
  }
  lost.add(new THREE.Mesh(g, lost.material))
}
