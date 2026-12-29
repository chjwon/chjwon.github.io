import * as T from 'three'
import { createWreck } from './wreck'
import { createWreckage } from './drone'
import {
  clamp,
  districts,
  heavyScale,
  motorSpan,
  patrolLensDepth,
  patrolPitch,
  patrolRoll,
  specialistMotorCenter,
  type Chapter,
  type Point,
  type Event,
  type Mission,
} from './mission'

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
  intercept?: boolean
  floor?: number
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

export function createImpacts(scene: T.Scene, chapter: Chapter = 1, impactProbe?: T.Texture | null) {
  const { cover: crates, halfWidth, halfLength } = districts[chapter]
  const sideLimit = halfWidth - 0.32
  const endLimit = halfLength - 0.25
  const ceiling = chapter === 1 ? 4.83 : chapter === 2 ? 3.61 : chapter === 3 ? 10.9 : Infinity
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
  // The glass and folded metal share the pooled wreckage shader. Keep
  // the same vertex layout when an old GLB lacks the two small pieces.
  const splinter = (name: string, radius: number, halfHeight: number) => {
    const shape = new T.IcosahedronGeometry(1).scale(radius, halfHeight, 0.016)
    const rgb = new Float32Array(3 * shape.attributes.position.count)
    for (let i = 0; i < rgb.length; i += 9) rgb.fill(0.32 + (i % 7) * 0.068, i, i + 9)
    shape.setAttribute('color', new T.BufferAttribute(rgb, 3))
    const mesh = new T.InstancedMesh<T.BufferGeometry>(shape, metal, 168)
    mesh.name = name
    return mesh
  }
  const chips = splinter('Spall', 0.04, 0.008)
  const glass = splinter('OpticalShard', 0.045, 0.006)
  const debris = [...parts, chips, glass]
  const meshes = [...debris, soot, fire, smoke]
  for (const mesh of meshes) {
    mesh.count = 0
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
  }
  // Allocate instance colours before the first shader compilation.
  const color = new T.Color()
  for (const mesh of [smoke, fire, chips, glass]) mesh.setColorAt(0, color)
  const puffs: Puff[] = [],
    fragments: Fragment[] = []
  const transform = new T.Matrix4(),
    scale = new T.Vector3(),
    rotation = new T.Quaternion()
  const up = new T.Vector3(0, 1, 0),
    shadow = new T.Vector3()
  const bottomOffsets = [0.064, 0.077, 0.035]
  const bounds = [chips, glass].map(({ geometry }) => {
    geometry.computeBoundingBox()
    return geometry.boundingBox!
  })
  const normal = new T.Vector3()
  const scorch: { p: T.Vector3; size: number; angle: number; life: number }[] = []
  function puff(kind: Puff['kind'], at: Point, v: T.Vector3, ttl: number, size: number, delay = 0) {
    puffs.push({ kind, p: vec(at), v, ttl, size, age: -delay, roll: rand() * twoPi })
  }
  // An intercepted round vents across the body axis, leaving a short
  // hollow crown of vapour. Carry the whole burst downrange, then let
  // gravity pull the burning splinters through the slower moving smoke.
  function airburst(at: Point, velocity: Point) {
    const start = puffs.length
    const flight = vec(velocity).clampLength(0, 28)
    const axis = flight.clone().normalize()
    const radial = new T.Vector3().crossVectors(axis, Math.abs(axis.y) < 0.93 ? up : normal.set(1, 0, 0)).normalize()
    const lateral = new T.Vector3().crossVectors(axis, radial)
    const phase = rand() * twoPi
    puff('glow', at, new T.Vector3(), 0.115, 3.9)
    for (let i = 0; i < 9; i++) {
      const angle = phase + (i + between(-0.17, 0.17)) * twoPi / 9
      const direction = radial.clone().multiplyScalar(Math.cos(angle)).addScaledVector(lateral, Math.sin(angle))
      const speed = between(5.6, 10.4)
      const jet = direction.multiplyScalar(speed).addScaledVector(flight, between(0.08, 0.28))
      puff('flame', at, jet, between(0.11, 0.21), between(0.56, 1.23))
      puff('smoke', at, jet.clone().multiplyScalar(0.68), between(0.47, 0.93), between(0.53, 1.34), 0.014)
      for (let j = 0; j < 2; j++) {
        const spark = jet.clone().multiplyScalar(between(0.73, 1.3)).addScaledVector(axis, between(-2.2, 3.2))
        puff('ember', at, spark, between(0.28, 0.74), between(0.059, 0.134))
      }
    }
    for (let i = 0; i < 9; i++) {
      fragment(at, 3, between(0.52, 1.36), between(3.6, 9.4))
      fragments[fragments.length - 1].v.addScaledVector(flight, 0.32)
    }
    for (let i = start; i < puffs.length; i++) puffs[i].intercept = true
  }
  function touchdown(at: Point, velocity: Point, strength: number, core: boolean) {
    // Keep the low spray on the struck surface, even on a raised gantry.
    // Grazing fragments kick sparks forward instead of another fireball.
    const angle = Math.atan2(velocity.x, velocity.z)
    for (let i = 0; i < (core ? 8 : 3); i++) {
      const a = angle + between(-1.43, 1.43)
      const speed = strength * between(1.5, 4.2)
      const v = new T.Vector3(Math.sin(a) * speed, between(0.5, 1.51), Math.cos(a) * speed)
      puff('ember', at, v, between(0.17, 0.49), between(0.063, 0.117))
      puffs[puffs.length - 1].floor = at.y
    }
    puff('dust', at, new T.Vector3(0, 0.24, 0), 0.46, (core ? 0.95 : 0.51) * strength)
    if (core) {
      if (scorch.length >= 24) scorch.shift()
      scorch.push({ p: vec(at), size: 1.16 * strength, angle, life: 24 })
    }
  }
  const wreck =
    impactProbe === undefined
      ? undefined
      : createWreck(
          scene,
          impactProbe,
          (at, hot, size) => {
            puff('smoke', at, new T.Vector3(0.16, 0.57, 0), hot ? 0.72 : 0.42, size)
            if (hot) puff('ember', at, new T.Vector3(0, 0.28, 0), 0.19, size * 0.42)
          },
          touchdown,
          (asset) => {
            for (const [i, batch] of [chips, glass].entries()) {
              const piece = asset.getObjectByName(batch.name)
              if (!(piece instanceof T.Mesh)) continue
              batch.geometry.dispose()
              batch.geometry = piece.geometry
              batch.geometry.computeBoundingBox()
              bounds[i] = batch.geometry.boundingBox!
            }
          },
        )
  function groundShadow(at: Point, floor: number, size: number) {
    if (soot.count >= soot.instanceMatrix.count) return
    shadow.set(at.x, floor + 0.012, at.z)
    transform.makeScale(size, 1, size).setPosition(shadow)
    soot.setMatrixAt(soot.count++, transform)
  }
  function fragment(at: Point, kind: number, size: number, speed: number, surface?: Point) {
    const v = new T.Vector3().randomDirection().multiplyScalar(speed)
    v.y += between(1.2, 3.2)
    // Launch into the exposed hemisphere. A glancing shot leaves a
    // grazing fan rather than blowing through the back of the aircraft.
    if (surface) {
      normal.copy(surface).normalize()
      v.addScaledVector(normal, 0.68 + 0.31 * speed - v.dot(normal))
    }
    const p = vec(at).addScaledVector(v, kind >= 3 ? (surface ? 0.013 : 0.044) : 0.091)
    fragments.push({
      kind,
      p,
      v,
      size,
      axis: new T.Vector3().randomDirection(),
      spin: between(8, 22) * (surface ? 1.85 : 1),
      q: new T.Quaternion().random(),
      settle: new T.Quaternion().setFromAxisAngle(up, rand() * twoPi),
      age: 0,
      floor: 0,
      stuck: false,
    })
  }
  function trimBurst() {
    if (puffs.length > 390) puffs.splice(0, puffs.length - 390)
    if (fragments.length > 168) fragments.splice(0, fragments.length - 168)
  }
  function add(e: Event) {
    if (e.type === 'mark' && e.surface) {
      const glass = e.surface === 'glass',
        wet = e.surface === 'puddle',
        metal = e.surface === 'metal'
      const normal = vec(e.normal)
      if (glass || metal) puff('glow', e.at, normal.clone(), 0.12, glass ? 1.61 : 0.56)
      for (let j = 0; j < (glass ? 10 : metal ? 3 : 7); j++) {
        const v = new T.Vector3().randomDirection().multiplyScalar(between(0.31, 1.31))
        v.addScaledVector(normal, 0.72 - Math.min(0, v.dot(normal)))
        puff(
          glass || metal ? 'smoke' : 'dust',
          e.at,
          v,
          between(0.26, wet ? 0.47 : 0.83),
          between(0.12, wet ? 0.29 : 0.46),
          j * 0.007,
        )
      }
      if (puffs.length > 390) puffs.splice(0, puffs.length - 390)
      return
    }
    if (e.type !== 'burst' || e.deflection) return
    const { at, size } = e
    if (e.interceptVelocity) {
      airburst(at, e.interceptVelocity)
      trimBurst()
      return
    }
    if (e.pod) {
      wreck?.scatterPod(at, e.pod)
      if (e.pod.safe) {
        for (let j = 0; j < 5; j++) {
          const drift = new T.Vector3().randomDirection().multiplyScalar(0.67)
          drift.y += 0.39
          puff('smoke', at, drift, 0.57, 0.31, j * 0.016)
        }
        return
      }
    }
    const big = size > 1,
      drone = big && size < 2,
      armor = !!e.contact
    if (big) {
      if (!drone && !e.airburst) wreck?.shock(at)
      const height = drone ? at.y : 0.03
      if (!e.airburst && at.x < halfWidth - 0.1 && at.x > -halfWidth + 0.2) {
        if (scorch.length >= 24) scorch.shift()
        scorch.push({
          p: new T.Vector3(at.x, 0.014, at.z),
          size: size * (height > 1 ? 1.14 : 1.67),
          angle: twoPi * rand(),
          life: 45,
        })
      }
      if (drone && !(e.breakup && wreck?.scatter(at, e.breakup))) {
        const factor = e.breakup?.size ?? ('kind' in at && at.kind === 'heavy' ? 1.38 : 1)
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
      for (let i = 0; !e.airburst && i < 6; i++) {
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
      const jet = e.contact ? vec(e.contact.normal) : new T.Vector3()
      puff('glow', at, jet, 0.105, e.contact?.critical ? 1.39 : armor ? 0.91 : 0.56)
      if (e.contact) {
        for (let i = 0; i < 4; i++) {
          const v = jet.clone().multiplyScalar(between(0.44, 2.5))
          v.y += between(0.08, 0.81)
          puff('smoke', at, v, between(0.34, 0.68), between(0.21, 0.48), i * 0.027)
        }
      }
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
    if (e.contact) {
      const { critical, normal } = e.contact
      for (let i = 0; i < (critical ? 7 : 4); i++)
        fragment(at, critical ? 4 : 3, between(0.46, 1.25), between(1.8, 5.6), normal)
    } else {
      for (let i = 0; i < (big ? 14 : 3); i++)
        fragment(at, 3, between(0.5, big ? 1.84 : 1.02), between(1.2, big ? 7.9 : 3.9))
    }
    trimBurst()
  }

  function support(f: Fragment, size: number) {
    const box = bounds[f.kind - 3]
    if (!box) return bottomOffsets[f.kind] * size
    // GLB position quantisation can shift the centre by a fraction of a
    // millimetre. Find the low corner relative to the actual mesh origin.
    const { min, max } = box
    const { x, y, z } = normal.copy(up).applyQuaternion(rotation.copy(f.q).conjugate())
    return -size * (x * (x > 0 ? min.x : max.x) + y * (y > 0 ? min.y : max.y) + z * (z > 0 ? min.z : max.z))
  }
  function advance(f: Fragment, dt: number, size: number) {
    const { p, v, kind } = f
    if (!f.stuck) {
      const prevY = p.y
      v.y -= dt * 13
      p.addScaledVector(v, dt)
      f.q.premultiply(rotation.setFromAxisAngle(f.axis, f.spin * dt))
      f.floor = chapter !== 1 || p.x < 9 ? 0 : -1.17
      if (p.x < -sideLimit || (chapter !== 1 && p.x > sideLimit)) {
        p.x = Math.sign(p.x) * sideLimit
        v.x = -Math.sign(p.x) * Math.abs(v.x) * 0.4
      }
      if (Math.abs(p.z) > endLimit) {
        p.z = Math.sign(p.z) * endLimit
        v.z *= -0.45
      }
      if (p.y > ceiling) {
        p.y = ceiling
        v.y = -Math.abs(v.y) * 0.35
      }
      for (const [x, z, w, h, d] of crates) {
        if (Math.abs(p.x - x) < w * 0.5 && Math.abs(p.z - z) < d * 0.5 && prevY >= h) f.floor = h
      }
      const contact = f.floor + support(f, size)
      if (p.y <= contact) {
        p.y = contact
        v.y = Math.abs(v.y) * 0.31
        v.x *= 0.63
        v.z *= 0.63
        f.spin *= 0.46
        if (v.y < 0.45) f.stuck = true
      }
    }
    if (f.stuck || f.spin < 3) {
      f.q.slerp(f.settle, 1 - Math.exp(-14 * dt))
      if (kind >= 3) {
        const contact = f.floor + support(f, size)
        p.y = f.stuck ? contact : Math.max(p.y, contact)
      }
    }
    if (f.age < 0.65 && kind < 3 && rand() < dt * 16) {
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

  // Exhaust escapes through the failed hub and curls in the rotor
  // wash. Reuse the plume and ember batches instead of a light per fan.
  function motorWake(m: Mission, dt: number, reducedFlashes: boolean) {
    if (!dt) return
    for (const e of m.enemies) {
      if (!e.motorDamage) continue
      const heavy = e.kind === 'heavy'
      const scale = heavy ? heavyScale : 1
      const c = Math.cos(e.yaw), s = Math.sin(e.yaw)
      const bank = patrolRoll(e)
      const cb = Math.cos(bank), sb = Math.sin(bank)
      for (let i = 0; i < 2; i++) {
        if (!(e.motorDamage & (1 << i))) continue
        const side = i ? 1 : -1
        const vent = (motorSpan(heavy) + 0.05) * scale * side
        const x = cb * vent - sb * 0.13 * scale
        const at = e.role
          ? specialistMotorCenter(e, side, m.time, m.reducedMotion)
          : { x: e.x + c * x, y: e.y + sb * vent + cb * 0.13 * scale, z: e.z - s * x }
        const phase = m.time * 19 + e.id * 1.32 + i * 6.7
        // Include every emission crossed this frame, bounded on resume.
        const start = Math.max(Math.floor(phase) - 2, Math.floor(phase - 19 * dt))
        for (let j = start + 1; j <= phase; j++) {
          const flow = side * (0.31 + Math.sin(j * 0.76) * 0.24)
          const v = new T.Vector3(c * flow - s * 0.33, 0.41 + 0.28 * Math.cos(j), -s * flow - c * 0.33)
          if (e.flight) {
            v.x += 0.21 * e.flight.x
            v.z += 0.21 * e.flight.z
          }
          puff('smoke', at, v, 0.81, 0.49 * scale)
          if (j % 7 < 2 && !reducedFlashes) {
            puff('ember', at, new T.Vector3(c * side * 1.42, Math.sin(j * 9) * 2, -s * side * 1.42), 0.31, 0.116)
          }
        }
      }
    }
  }
  function update(m: Mission, dt: number, reducedFlashes = false) {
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
    motorWake(m, dt, reducedFlashes)
    if (wreck) {
      for (const e of m.enemies) {
        if (e.motorDamage && !e.stun) continue
        if (e.hp > e.maxHp * 0.37 && !e.stun) continue
        if (rand() > dt * (e.stun ? 25 : 8)) continue
        const size = e.kind === 'heavy' ? heavyScale : 1
        const hit = e.shellHits?.at(-1)
        const glass = e.stun || (!hit && e.lensHit)
        const side = glass ? 0 : (hit?.x ?? 0.91) * 0.5 * size
        const pitch = e.role ? 0 : patrolPitch(e, m.player)
        const front = (glass ? patrolLensDepth * Math.cos(pitch) : (hit?.z ?? 0) * 0.34) * size
        const y = (glass ? -patrolLensDepth * Math.sin(pitch) : (hit?.y ?? 0) * 0.3) * size
        const c = Math.cos(e.yaw),
          s = Math.sin(e.yaw)
        const vent = { x: e.x + side * c + front * s, y: e.y + y, z: e.z + front * c - side * s }
        puff('smoke', vent, new T.Vector3(0.18, 0.73, 0), 0.61, 0.37)
        if (e.stun || rand() < 0.32)
          puff('ember', vent, new T.Vector3().randomDirection().multiplyScalar(2.4), 0.25, 0.14)
      }
      wreck.update(m, dt, groundShadow, reducedFlashes)
    }
    if (puffs.length > 390) puffs.splice(0, puffs.length - 390)
    for (let i = fragments.length - 1; i >= 0; i--) {
      const f = fragments[i],
        mesh = debris[f.kind]
      const remaining = (f.kind >= 3 ? 4 : 21) - (f.age += dt)
      if (remaining <= 0) {
        fragments.splice(i, 1)
        continue
      }
      const size = f.size * clamp(remaining * 2)
      advance(f, dt, size)
      if (f.kind < 3 && f.p.y - f.floor < 0.48 && soot.count < soot.instanceMatrix.count) {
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
        transform.compose(f.p, f.q, scale.setScalar(size))
        if (f.kind >= 3) {
          const heat = reducedFlashes ? 0 : Math.max(0, 1 - f.age * 2.8) ** 2
          if (mesh === glass) color.setRGB(1.03 + heat, 1.53 + 2.3 * heat, 1.75 + 4 * heat)
          else color.setRGB(0.92 + 6 * heat, 0.85 + 0.76 * heat, 0.76 - 0.41 * heat)
          mesh.setColorAt(mesh.count, color)
        }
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
      // A late save can happen a metre from the eye. Avoid filling the
      // scope with one billboard as the hot pieces pass the player.
      const distance = a.intercept ? p.distanceTo(m.player) : Infinity
      const fade = (1 - t) * clamp((distance - 0.55) / 5.85)
      if (kind === 'ember') {
        v.y -= 12 * dt
        p.addScaledVector(v, dt)
        const floor = a.floor ?? 0.019
        if (p.y < floor && (chapter !== 1 || p.x < 9)) {
          p.y = floor
          v.y = Math.abs(v.y) * 0.36
          v.x *= 0.71
          v.z *= 0.71
        }
        const intensity = fade * (reducedFlashes ? 0.38 : 1.82 + 0.42 * Math.cos(a.roll + m.time * 39))
        billow(fire, p, a.size, a.roll, intensity, 0.77, 1)
        billow(fire, p, a.size * 0.29, a.roll, intensity * 2.3, 1.43, 0.1)
      } else if (kind === 'glow') {
        if (!reducedFlashes) billow(fire, p, Math.min(a.size, 0.25 * distance), a.roll, fade * fade * 2.72, 1, 1)
      } else {
        v.multiplyScalar(Math.exp(-dt * 2.1))
        v.y += dt * (kind === 'flame' ? 4 : 1.6)
        p.addScaledVector(v, dt)
        p.y = Math.max(0.056, p.y)
        const width = Math.min(a.size * (0.18 + Math.sqrt(t)), 0.137 * distance)
        if (kind === 'flame')
          billow(fire, p, width, a.roll + t * 0.37, fade * (reducedFlashes ? 0.125 : 1.38), 1.41 - t * 1.14, 0)
        else
          billow(
            smoke,
            p,
            width,
            a.roll + t * 0.46,
            fade * fade * (kind === 'dust' ? 0.43 : 0.88),
            reducedFlashes ? 0 : Math.max(0, 1 - t * 3.9),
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
    wreck?.clear()
    puffs.length = fragments.length = scorch.length = 0
    for (const mesh of meshes) {
      mesh.count = 0
      mesh.visible = false
    }
  }
  clear()
  // The salvaged pieces share an instanced metal shader. Link it once
  // alongside the fallback debris and the two different plume programs.
  const ready = wreck?.ready.then(() => wreck.batches[0])
  return { add, update, clear, ready, attachPod: wreck?.attachPod, effects: [soot, parts[0], fire, smoke, chips] }
}
