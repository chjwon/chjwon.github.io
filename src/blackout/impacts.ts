import * as T from 'three'
import { createWreckage } from './drone'
import { clamp, districts, type Chapter, type Point, type Event, type Mission } from './mission'

const rand = Math.random
const twoPi = Math.PI * 2
const between = (lo: number, hi: number) => lo + rand() * (hi - lo)
const vec = (p: Point) => new T.Vector3(p.x, p.y, p.z)

// Bake five octaves of soft value noise once. The same turbulent field
// gives the fire its ragged outline, the vapour its density and the soot its edge.
function turbulence() {
  const size = 128,
    pixels = new Uint8Array(size * size * 4),
    values = new Float32Array(size * size)
  const smooth = (t: number) => t * t * (3 - 2 * t)
  for (let cells = 4; cells <= 64; cells *= 2) {
    const grid = Float32Array.from({ length: (cells + 1) ** 2 }, rand)
    const amplitude = 0.46 * Math.pow(4 / cells, 0.78)
    for (let i = 0; i < values.length; i++) {
      const x = ((i % size) * cells) / size,
        y = (Math.floor(i / size) * cells) / size
      const base = Math.floor(x) + (cells + 1) * Math.floor(y)
      const u = smooth(x % 1),
        v = smooth(y % 1)
      const first = grid[base] * (1 - u) + grid[base + 1] * u
      const next = grid[base + cells + 1] * (1 - u) + grid[base + cells + 2] * u
      values[i] += amplitude * (first * (1 - v) + next * v)
    }
  }
  for (let i = 0; i < values.length; i++) {
    const r = Math.hypot((i % size) / size - 0.5, Math.floor(i / size) / size - 0.5) * 2
    const noise = clamp(0.5 + (values[i] - 0.5) * 1.7)
    pixels[4 * i] = 255 * noise
    pixels[4 * i + 3] = 255 * clamp((0.67 - r + noise * 0.29) * 3) * (0.53 + 0.46 * rand())
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

// All puffs face the active camera, including the floor's reflection camera.
// Instance channels pack opacity, temperature and softness.
function plume(texture: T.Texture, fire: boolean) {
  const material = new T.ShaderMaterial({
    uniforms: { cloud: { value: texture } },
    defines: fire ? { FIRE: 1 } : {},
    transparent: true,
    depthWrite: false,
    blending: fire ? T.AdditiveBlending : T.NormalBlending,
    vertexShader: `
      varying vec2 tex;
      varying vec3 state;
      varying float floorFade;
      void main(){
        vec4 centre=modelViewMatrix*instanceMatrix[3];
        vec2 offset=mat2(instanceMatrix)*position.xy;
        centre.xy+=offset;
        float height=instanceMatrix[3].y+dot(offset,viewMatrix[1].xy);
        floorFade=height/max(.015,length(instanceMatrix[0].xy)*.157);
        gl_Position=projectionMatrix*centre;
        tex=uv; state=instanceColor;
      }`,
    fragmentShader: `
      varying vec2 tex;
      varying vec3 state;
      varying float floorFade;
      uniform sampler2D cloud;
      void main(){
        float r=length(tex*2.-1.);
        float n=texture2D(cloud,tex).r;
        float edge=(1.-smoothstep(.39,1.,r))*smoothstep(0.,1.,floorFade);
        float density=clamp(.56-r*.9+n*.83,0.,1.)*edge;
        #ifdef FIRE
          float energy=clamp((1.-r)*.92+(n-.5)*.85,0.,1.);
          vec3 hot=mix(vec3(1.,.107,.009),vec3(1.,.64,.1),smoothstep(.18,.8,energy*state.y));
          hot=mix(hot,vec3(1.,.997,.85),smoothstep(.62,1.,energy*state.y));
          float glow=exp(-5.*r)*edge;
          gl_FragColor=vec4(mix(hot,vec3(1.,.29,.04),state.z),state.x*mix(density*density,glow,state.z));
        #else
          vec3 soot=mix(vec3(.056,.067,.081),vec3(.235,.264,.297),n);
          vec3 dust=mix(soot,vec3(.69,.73,.77),state.z);
          vec3 tint=mix(dust,vec3(.91,.31,.069),state.y*n);
          gl_FragColor=vec4(tint,density*state.x);
        #endif
      }`,
  })
  const batch = new T.InstancedMesh(new T.PlaneGeometry(), material, fire ? 330 : 140)
  batch.renderOrder = fire ? 4 : 3
  return batch
}

type Puff = {
  p: T.Vector3
  v: T.Vector3
  age: number
  ttl: number
  size: number
  roll: number
  kind: 'smoke' | 'flame' | 'glow' | 'ember' | 'dust'
}
type Fragment = {
  p: T.Vector3
  v: T.Vector3
  axis: T.Vector3
  spin: number
  q: T.Quaternion
  settle: T.Quaternion
  kind: number
  age: number
  size: number
  floor: number
  stuck: boolean
}

export function createImpacts(scene: T.Scene, chapter: Chapter = 1) {
  const crates = districts[chapter].cover
  const field = turbulence()
  const smoke = plume(field, false),
    fire = plume(field, true)
  const soot = new T.InstancedMesh(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: field, color: 0x151313, transparent: true, opacity: 0.82, depthWrite: false }),
    120,
  )
  const metal = new T.MeshPhongMaterial({
    vertexColors: true,
    specular: 0x576473,
    shininess: 39,
    side: T.DoubleSide,
    emissive: 0x10141b,
  })
  const parts = createWreckage().map((g) => new T.InstancedMesh(g, metal, 64))
  const chips = new T.InstancedMesh(
    new T.BoxGeometry(0.081, 0.024, 0.043),
    new T.MeshPhongMaterial({ color: 0x9b9fa3, emissive: 0x121619 }),
    144,
  )
  const debris = [...parts, chips]
  const meshes = [...debris, soot, fire, smoke]
  for (const mesh of meshes) {
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }
  // Allocate instance colours before the first shader compilation.
  const color = new T.Color()
  for (const mesh of [smoke, fire]) mesh.setColorAt(0, color)
  const puffs: Puff[] = [],
    fragments: Fragment[] = []
  const transform = new T.Matrix4(),
    scale = new T.Vector3(),
    rotation = new T.Quaternion()
  const up = new T.Vector3(0, 1, 0),
    shadow = new T.Vector3()
  const bottomOffsets = [0.064, 0.077, 0.035, 0.013]
  const scorch: { p: T.Vector3; size: number; angle: number; life: number }[] = []
  function puff(kind: Puff['kind'], at: Point, v: T.Vector3, ttl: number, size: number, delay = 0) {
    puffs.push({ kind, p: vec(at), v, ttl, size, age: -delay, roll: rand() * twoPi })
  }
  function fragment(at: Point, kind: number, size: number, speed: number) {
    const v = new T.Vector3().randomDirection().multiplyScalar(speed)
    v.y += between(1.2, 3.2)
    const p = vec(at).addScaledVector(v, kind === 3 ? 0.044 : 0.091)
    fragments.push({
      kind,
      p,
      v,
      size,
      axis: new T.Vector3().randomDirection(),
      spin: between(8, 22),
      q: new T.Quaternion().random(),
      settle: new T.Quaternion().setFromAxisAngle(up, rand() * twoPi),
      age: 0,
      floor: 0,
      stuck: false,
    })
  }
  function add(e: Event) {
    if (e.type !== 'burst') return
    const { at, size } = e
    const big = size > 1,
      drone = big && size < 2,
      armor = size === 0.42
    if (big) {
      const height = drone ? at.y : 0.03
      if (at.x < 8.9 && at.x > -8.8) {
        if (scorch.length >= 24) scorch.shift()
        scorch.push({
          p: new T.Vector3(at.x, 0.014, at.z),
          size: size * (height > 1 ? 1.14 : 1.67),
          angle: twoPi * rand(),
          life: 45,
        })
      }
      if (drone) {
        const factor = 'kind' in at && at.kind === 'heavy' ? 1.38 : 1
        for (const part of [0, 0, 1, 2, 2, 2]) fragment(at, part, factor, between(1.5, 4.25))
      }
      puff('glow', at, new T.Vector3(), 0.29, size * 3.75)
      for (let i = 0; i < 10; i++) {
        const v = new T.Vector3().randomDirection().multiplyScalar(size * between(0.68, 2.09))
        v.y += 0.8
        puff('flame', at, v, between(0.21, 0.44), size * between(0.57, 1.15), rand() * 0.075)
        puff(
          'smoke',
          at,
          v.clone().multiplyScalar(0.65),
          between(1.22, 2.04),
          size * between(0.77, 1.35),
          rand() * 0.17,
        )
      }
      for (let i = 0; i < 6; i++) {
        const a = (twoPi * i) / 6
        puff(
          'dust',
          { x: at.x, y: height + 0.05, z: at.z },
          new T.Vector3(Math.sin(a) * size * 2, 0.34, Math.cos(a) * size * 2),
          0.77,
          size * 0.78,
        )
      }
    } else {
      puff('glow', at, new T.Vector3(), 0.105, armor ? 0.91 : 0.56)
      for (let i = 0; i < 3; i++) {
        const v = new T.Vector3().randomDirection().multiplyScalar(between(0.22, 1.13))
        v.y += 0.42
        puff('dust', at, v, between(0.27, 0.68), between(0.29, 0.71))
      }
    }
    for (let i = 0; i < (big ? 23 : armor ? 5 : 2); i++) {
      const v = new T.Vector3().randomDirection().multiplyScalar(between(0.6, big ? 6.8 : 3.2))
      v.y += 1.4
      puff('ember', at, v, between(0.4, big ? 2.25 : 0.84), between(0.091, 0.188))
    }
    for (let i = 0; i < (big ? 14 : 3); i++)
      fragment(at, 3, between(0.5, big ? 1.84 : 1.02), between(1.2, big ? 7.9 : 3.9))
    if (puffs.length > 390) puffs.splice(0, puffs.length - 390)
    if (fragments.length > 168) fragments.splice(0, fragments.length - 168)
  }

  function advance(f: Fragment, dt: number) {
    const { p, v, kind } = f
    const bottom = bottomOffsets[kind] * f.size
    if (!f.stuck) {
      const prevY = p.y
      v.y -= dt * 13
      p.addScaledVector(v, dt)
      f.q.premultiply(rotation.setFromAxisAngle(f.axis, f.spin * dt))
      f.floor = chapter !== 1 || p.x < 9 ? 0 : -1.17
      if (p.x < -8.68) {
        p.x = -8.68
        v.x = Math.abs(v.x) * 0.4
      }
      if (Math.abs(p.z) > 42.75) {
        p.z = Math.sign(p.z) * 42.75
        v.z *= -0.45
      }
      if (p.y > 4.83) {
        p.y = 4.83
        v.y = -Math.abs(v.y) * 0.35
      }
      for (const [x, z, w, h, d] of crates) {
        if (Math.abs(p.x - x) < w * 0.5 && Math.abs(p.z - z) < d * 0.5 && prevY >= h) f.floor = h
      }
      if (p.y <= f.floor + bottom) {
        p.y = f.floor + bottom
        v.y = Math.abs(v.y) * 0.31
        v.x *= 0.63
        v.z *= 0.63
        f.spin *= 0.46
        if (v.y < 0.45) f.stuck = true
      }
    }
    if (f.stuck || f.spin < 3) f.q.slerp(f.settle, 1 - Math.exp(-14 * dt))
    if (f.age < 0.65 && kind !== 3 && rand() < dt * 16) {
      puff('smoke', p, new T.Vector3(0, 0.64, 0), 0.52, 0.387)
    }
  }

  function billow(
    mesh: T.InstancedMesh,
    p: T.Vector3,
    size: number,
    turn: number,
    opacity: number,
    heat: number,
    soft: number,
  ) {
    if (mesh.count >= mesh.instanceMatrix.count) return
    transform.makeRotationZ(turn).scale(scale.setScalar(size)).setPosition(p)
    mesh.setMatrixAt(mesh.count, transform)
    mesh.setColorAt(mesh.count++, color.setRGB(opacity, heat, soft))
  }

  function update(m: Mission, dt: number) {
    for (const mesh of meshes) mesh.count = 0
    for (let i = scorch.length - 1; i >= 0; i--) {
      const mark = scorch[i]
      if ((mark.life -= dt) <= 0) {
        scorch.splice(i, 1)
        continue
      }
      transform
        .makeRotationY(mark.angle)
        .scale(scale.setScalar(mark.size * clamp(mark.life / 2)))
        .setPosition(mark.p)
      soot.setMatrixAt(soot.count++, transform)
    }
    for (let i = fragments.length - 1; i >= 0; i--) {
      const f = fragments[i],
        mesh = debris[f.kind]
      const remaining = (f.kind === 3 ? 4 : 21) - (f.age += dt)
      if (remaining <= 0) {
        fragments.splice(i, 1)
        continue
      }
      advance(f, dt)
      if (f.kind !== 3 && f.p.y - f.floor < 0.48 && soot.count < soot.instanceMatrix.count) {
        const spread =
          (f.kind === 2 ? 0.49 : 0.81) * f.size * clamp(remaining * 2) * clamp(1.22 - (f.p.y - f.floor) * 2.4)
        shadow.set(f.p.x, f.floor + 0.011, f.p.z)
        transform
          .makeRotationFromQuaternion(f.settle)
          .scale(scale.set(spread, 1, f.kind === 2 ? spread * 0.5 : spread))
          .setPosition(shadow)
        soot.setMatrixAt(soot.count++, transform)
      }
      if (mesh.count < mesh.instanceMatrix.count) {
        transform.compose(f.p, f.q, scale.setScalar(f.size * clamp(remaining * 2)))
        mesh.setMatrixAt(mesh.count++, transform)
      }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const a = puffs[i],
        { kind, p, v } = a
      a.age += dt
      if (a.age < 0) continue
      const t = a.age / a.ttl
      if (t >= 1) {
        puffs.splice(i, 1)
        continue
      }
      const fade = 1 - t
      if (kind === 'ember') {
        v.y -= 12 * dt
        p.addScaledVector(v, dt)
        if (p.y < 0.019 && (chapter !== 1 || p.x < 9)) {
          p.y = 0.019
          v.y = Math.abs(v.y) * 0.36
          v.x *= 0.71
          v.z *= 0.71
        }
        const intensity = fade * (1.82 + 0.42 * Math.cos(a.roll + m.time * 39))
        billow(fire, p, a.size, a.roll, intensity, 0.77, 1)
        billow(fire, p, a.size * 0.29, a.roll, intensity * 2.3, 1.43, 0.1)
      } else if (kind === 'glow') {
        billow(fire, p, a.size, a.roll, fade * fade * 2.72, 1, 1)
      } else {
        v.multiplyScalar(Math.exp(-dt * 2.1))
        v.y += dt * (kind === 'flame' ? 4 : 1.6)
        p.addScaledVector(v, dt)
        p.y = Math.max(0.056, p.y)
        const width = a.size * (0.18 + Math.sqrt(t))
        if (kind === 'flame') billow(fire, p, width, a.roll + t * 0.37, fade * 1.38, 1.41 - t * 1.14, 0)
        else
          billow(
            smoke,
            p,
            width,
            a.roll + t * 0.46,
            fade * fade * (kind === 'dust' ? 0.43 : 0.88),
            Math.max(0, 1 - t * 3.9),
            kind === 'dust' ? 0.91 : 0,
          )
      }
    }
    for (const mesh of meshes) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }
  function clear() {
    puffs.length = fragments.length = scorch.length = 0
    for (const mesh of meshes) {
      mesh.count = 0
      mesh.visible = false
    }
  }
  clear()
  return { add, update, clear }
}
