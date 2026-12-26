import * as T from 'three'

// Room architecture. Repeated hardware is instanced per finish and light sources
// have separate luminous geometry so the tubes, their glow and their spill agree.
type Finish = string | T.Material
const pi = Math.PI
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function grain(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}

function grit(c: CanvasRenderingContext2D, scale: number) {
  const rand = grain(978)
  const { width, height } = c.canvas
  const a = c.getImageData(0, 0, width, height)
  for (let i = 0; i < a.data.length; i += 4) {
    const n = (rand() + rand() - 1) * scale
    for (let j = 0; j < 3; j++) a.data[i + j] += n
  }
  c.putImageData(a, 0, 0)
}

function stone() {
  const r = grain(202)
  const map = painted(1024, 1024, (c) => {
    c.fillStyle = '#535449'
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 64; i++) {
      const x = (i % 8) * 128,
        y = Math.floor(i / 8) * 128
      const v = 135 + Math.floor(r() * 27)
      c.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v - 9) + ')'
      c.fillRect(x + 1, y + 1, 126, 126)
      c.strokeStyle = '#dad8c475'
      c.strokeRect(x + 2, y + 2, 124, 124)
      c.fillStyle = '#302a1e3e'
      c.fillRect(x + 1, y + 1, 126, 2)
      c.fillRect(x + 1, y + 1, 1, 126)
    }
    for (let i = 0; i < 3000; i++) {
      const x = r() * 1024,
        y = r() * 1024,
        d = 2 + r() ** 4 * 90
      const g = c.createRadialGradient(x, y, 0, x, y, d)
      g.addColorStop(0, i % 4 ? '#28281813' : '#ebe7c916')
      g.addColorStop(1, '#0000')
      c.fillStyle = g
      c.fillRect(x - d, y - d, d * 2, d * 2)
    }
    for (let i = 0; i < 1100; i++) {
      const x = r() * 1024,
        y = r() * 1024
      c.strokeStyle = i % 3 ? '#1a1a1128' : '#fffddd37'
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + r() ** 5 * 37 - 3, y + r() ** 4 * 19 - 2)
      c.stroke()
    }
    grit(c, 24)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}

export function lightBlob() {
  return painted(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [t, a] of [
      [0, 1],
      [0.15, 0.67],
      [0.4, 0.27],
      [0.75, 0.05],
      [1, 0],
    ])
      g.addColorStop(t, 'rgba(255,255,255,' + a + ')')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}

export class SetBuilder {
  readonly root = new T.Group()
  readonly boxes = new T.BoxGeometry()
  readonly tube = new T.CylinderGeometry(0.5, 0.5, 1, 16)
  readonly blob = lightBlob()
  readonly tile = stone()
  private finishes = new Map<string, T.Material>()
  private batches = new Map<T.BufferGeometry, Map<T.Material, T.Matrix4[]>>()
  private textures: T.Texture[] = []
  constructor(readonly wall: T.Texture) {}
  metal(f: Finish) {
    if (typeof f !== 'string') return f
    let m = this.finishes.get(f)
    if (!m) {
      m = new T.MeshStandardMaterial({ color: f, roughness: 0.56, metalness: 0.28 })
      this.finishes.set(f, m)
    }
    return m
  }
  private batch(
    geo: T.BufferGeometry,
    f: Finish,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx: number,
    ry: number,
    rz: number,
  ) {
    const m = this.metal(f)
    let group = this.batches.get(geo)
    if (!group) this.batches.set(geo, (group = new Map()))
    let instances = group.get(m)
    if (!instances) group.set(m, (instances = []))
    instances.push(
      new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
        new T.Vector3(w, h, d),
      ),
    )
  }
  box(f: Finish, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, rx = 0, rz = 0) {
    this.batch(this.boxes, f, x, y, z, w, h, d, rx, ry, rz)
  }
  pipe(f: Finish, x: number, y: number, z: number, diameter: number, length: number, axis: 'x' | 'y' | 'z' = 'y') {
    this.batch(
      this.tube,
      f,
      x,
      y,
      z,
      diameter,
      length,
      diameter,
      axis === 'z' ? pi / 2 : 0,
      0,
      axis === 'x' ? pi / 2 : 0,
    )
  }
  build() {
    this.batches.forEach((finishes, g) =>
      finishes.forEach((items, m) => {
        const mesh = new T.InstancedMesh(g, m, items.length)
        items.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
        mesh.castShadow = mesh.receiveShadow = !('isMeshBasicMaterial' in m)
        this.root.add(mesh)
      }),
    )
  }
  plane(m: T.Material, x: number, y: number, z: number, w: number, h: number, ry = 0, rx = 0) {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), m)
    mesh.rotation.set(rx, ry, 0, 'YXZ')
    mesh.position.set(x, y, z)
    this.root.add(mesh)
    return mesh
  }
  label(
    title: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    ry = 0,
    bg = '#e0d9ba',
    fg = '#252b26',
  ) {
    const res = 512
    const map = painted(res, Math.max(32, Math.round((res * h) / w)), (c) => {
      const H = c.canvas.height
      c.fillStyle = bg
      c.fillRect(0, 0, res, H)
      c.strokeStyle = fg
      c.lineWidth = 3
      c.strokeRect(7, 7, res - 14, H - 14)
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillStyle = fg
      c.font = 'bold ' + Math.round(H * 0.49) + 'px sans-serif'
      c.fillText(title, 256, H * 0.524, res - 50)
      grit(c, 20)
    })
    return this.plane(
      new T.MeshStandardMaterial({
        map,
        roughness: 0.64,
        emissiveMap: map,
        emissive: 0x777772,
        emissiveIntensity: 0.36,
      }),
      x,
      y,
      z,
      w,
      h,
      ry,
    )
  }
  glow(x: number, y: number, z: number, w: number, h: number, color: number, opacity: number) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: this.blob,
        color,
        opacity,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    s.position.set(x, y, z)
    s.scale.set(w, h, 1)
    this.root.add(s)
    return s
  }
  shadow(x: number, z: number, w: number, d: number, strength = 0.75, y = 0.009) {
    this.plane(
      new T.MeshBasicMaterial({
        map: this.blob,
        color: 0x000000,
        opacity: strength,
        transparent: true,
        depthWrite: false,
      }),
      x,
      y,
      z,
      w,
      d,
      0,
      -pi / 2,
    )
  }
  panel(x: number, z: number, w: number, height: number, angle: number, wall = true) {
    const map = (wall ? this.wall : this.tile).clone()
    map.repeat.set(w / (wall ? 5.9 : 3.8), wall ? 1 : height / 3.8)
    map.needsUpdate = true
    this.textures.push(map)
    const geo = new T.PlaneGeometry(w, height, 32, 24)
    const colors: number[] = []
    const uv = geo.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i)
      const edge = Math.min(u * w, (1 - u) * w, v * height, (1 - v) * height)
      const factor = (0.32 + 0.68 * (1 - Math.exp(-edge * 3.8))) * (wall ? 0.64 + 0.36 * v : 1)
      colors.push(factor * 0.96, factor, factor * 0.99)
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    const m = new T.MeshStandardMaterial({
      map,
      vertexColors: true,
      bumpMap: map,
      bumpScale: wall ? 0.009 : 0.018,
      roughness: wall ? 0.78 : 0.36,
      metalness: wall ? 0.04 : 0.12,
      roughnessMap: wall ? null : map,
    })
    const p = new T.Mesh(geo, m)
    p.position.set(x, wall ? height / 2 : 0, z)
    p.rotation.set(wall ? 0 : -pi / 2, angle, 0)
    p.receiveShadow = true
    this.root.add(p)
    if (wall) this.box('#424840', x, 0.066, z, w, 0.132, 0.055, angle)
  }
  roomShell(back: number) {
    const depth = 3.5 - back,
      mid = (3.5 + back) / 2
    this.panel(0, mid, 8.6, depth, 0, false)
    this.panel(0, back, 8.6, 3.05, 0)
    this.panel(0, 3.5, 8.6, 3.05, pi)
    this.panel(-4.3, mid, depth, 3.05, pi / 2)
    this.panel(4.3, mid, depth, 3.05, -pi / 2)
    const ceiling = this.tile.clone()
    ceiling.repeat.set(1.55, depth / 5.5)
    ceiling.needsUpdate = true
    this.plane(new T.MeshStandardMaterial({ map: ceiling, color: 0xcbc7b4 }), 0, 3.05, mid, 8.6, depth, 0, pi / 2)
    for (const x of [-3.97, -3.8, 3.98]) {
      this.pipe('#787a6c', x, 2.85, mid, 0.068, depth, 'z')
      for (let z = back + 0.45; z < 3.5; z += 1.4) {
        this.pipe('#383b36', x, 2.85, z, 0.085, 0.05, 'z')
        this.box('#454d46', x, 2.97, z, 0.024, 0.19, 0.045)
      }
    }
    for (const x of [-3.67, -0.69, 3.68]) {
      this.pipe('#666959', x, 1.7, back + 0.046, 0.03, 2.64)
      for (const y of [0.62, 1.9, 2.74]) this.box('#41473f', x, y, back + 0.039, 0.078, 0.024, 0.085)
      this.box('#807965', x, 0.46, back + 0.06, 0.14, 0.18, 0.1)
      this.box('#393933', x, 0.46, back + 0.12, 0.04, 0.085, 0.022)
    }
    // Recessed vent, ceiling conduit and a disused line of lockers.
    this.box('#292f2a', 1.87, 3, mid, 0.55, 0.075, 0.53)
    for (let i = 0; i < 10; i++)
      this.box('#747c6f', 1.87, 2.954, mid - 0.23 + i * 0.048, 0.51, 0.015, 0.029, 0, 0.33)
    for (let i = 0; i < 4; i++) {
      const x = -3.78 + i * 0.51
      this.box('#434e46', x, 1.03, 3.13, 0.5, 2, 0.63)
      this.box('#56645a', x, 1.04, 2.8, 0.465, 1.94, 0.045)
      this.box('#a5a290', x - 0.15, 1.08, 2.758, 0.026, 0.19, 0.06)
      for (let j = 0; j < 5; j++) this.box('#252b24', x, 1.87 - j * 0.036, 2.767, 0.24, 0.02, 0.012)
      this.label('B3   ·   0' + (4 - i), x, 1.49, 2.77, 0.195, 0.07, pi)
    }
    this.shadow(-3, 2.76, 3.4, 1.55)
  }
  fluorescent(x: number, z: number, lit = true) {
    this.box('#5c625a', x, 2.984, z, 1.49, 0.115, 0.33)
    this.box('#a3a49a', x, 2.914, z, 1.44, 0.03, 0.29)
    const bulb = lit ? new T.MeshBasicMaterial({ color: new T.Color(2, 2.9, 2.53) }) : '#767870'
    for (const offset of [-0.081, 0.081]) {
      this.pipe(bulb, x, 2.876, z + offset, 0.043, 1.31, 'x')
      for (const s of [-1, 1]) this.box('#77796a', x + 0.664 * s, 2.883, z + offset, 0.045, 0.055, 0.06)
    }
    if (lit) {
      this.glow(x, 2.828, z, 2.9, 0.79, 0xc2ffe9, 0.42)
      this.glow(x, 2.876, z + 0.176, 2.43, 0.16, 0xc2ffe9, 0.62)
    }
  }
  observation(z: number) {
    const frame = '#45443d'
    for (const sign of [-1, 1]) {
      this.box('#4e554c', 3.08 * sign, 1.53, z, 2.47, 3.06, 0.15)
      this.box(frame, 1.84 * sign, 1.68, z, 0.13, 1.96, 0.23)
      this.box('#20201b', 1.77 * sign, 1.68, z, 0.03, 1.85, 0.116)
      for (let j = 0; j < 6; j++) this.pipe('#a39e89', 1.84 * sign, 0.89 + j * 0.32, z + 0.119, 0.027, 0.012, 'z')
    }
    this.box(frame, 0, 0.44, z, 3.8, 0.88, 0.19)
    this.box(frame, 0, 2.839, z, 3.8, 0.44, 0.19)
    for (const y of [0.9, 2.59]) {
      this.box('#252623', 0, y, z, 3.65, 0.068, 0.214)
      this.box('#807c63', 0, y, z + 0.096, 3.63, 0.02, 0.043)
    }
    const smudge = painted(1024, 512, (c) => {
      const r = grain(500)
      c.fillStyle = '#91b4aa13'
      c.fillRect(0, 0, 1024, 512)
      for (let i = 0; i < 11000; i++) {
        c.fillStyle = i % 3 ? '#dcfcec16' : '#26281f22'
        c.fillRect(r() * 1024, r() * 512, r() * 1.8, r() ** 18 * 26 + 1)
      }
      c.filter = 'blur(3px)'
      c.fillStyle = '#dfecde20'
      for (const x of [243, 571, 718]) c.fillRect(x, 299, 72, 5)
      c.fillStyle = '#ffc78418'
      for (const x of [633, 703]) c.fillRect(x, 462, 42, 13)
    })
    this.plane(
      new T.MeshBasicMaterial({ map: smudge, transparent: true, depthWrite: false }),
      0,
      1.75,
      z + 0.03,
      3.61,
      1.66,
    )
  }
  dispose() {
    const materials = new Set<T.Material>()
    this.root.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Sprite) {
        if (o instanceof T.Mesh) o.geometry.dispose()
        if (o instanceof T.InstancedMesh) o.dispose()
        const a = Array.isArray(o.material) ? o.material : [o.material]
        a.forEach((m: T.Material) => materials.add(m))
      }
    })
    materials.forEach((m) => {
      if ('map' in m && m.map instanceof T.Texture) m.map.dispose()
      m.dispose()
    })
    this.textures.forEach((t) => t.dispose())
    this.blob.dispose()
    this.tile.dispose()
  }
}
