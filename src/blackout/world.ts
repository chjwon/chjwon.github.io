import { serviceCircuit } from './blackout'
import { approach } from './entry'
import { createBreachPods } from './breach-pod'
import { createCarriers } from './carrier'
import { podTrace } from './pod-trace'
import { createRoadblocks } from './roadblock'
import { createMorning } from './morning'
import type { SunUniforms } from './bridge-sun'
import { patrolLibrary } from './patrol'
import { preloadChapter, releaseModel, stageModels } from './asset'
import * as T from 'three'
import { direct, directCollapse, directDeparture, directReunion } from './director'
import { crossingSeconds, introSeconds, openings, outroSeconds, reunionSeconds, type Transmission } from './story'
import { createMissionProps } from './mission-props'
import { createEvacuees } from './evacuees'
import { createBridge } from './bridge'
import type { Footfall } from './footing'
import { createBoulevard } from './boulevard'
import { createHall } from './hall'
import { createMall } from './mall'
import { createStation } from './station'
import { createRangeScene } from './range-scene'
import { createOptics } from './optics'
import { createSurfaceDamage } from './surface-damage'
import { createImpacts } from './impacts'
import { createWeapon } from './weapon'
import { createDrone, droneTypes } from './drone'
import { createProps } from './props'
import { clamp, districts, mountedPod, patrolRoll, specialistRoll, type Chapter, type Mission, type Point, type Event } from './mission'

const vec = ({ x, y, z }: Point) => new T.Vector3(x, y, z)
function stationRain(scene: T.Scene) {
  const data: number[] = []
  for (let i = 0; i < 3400; i++) {
    const x = 8.1 + Math.random() * 19,
      y = Math.random() * 19,
      z = Math.random() * 134 - 67
    data.push(x, y, z, x - 0.036, y - 0.37, z + 0.045)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(data, 3))
  const m = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float time;
      varying float v;
      void main(){
        vec3 p=position;
        p.y=mod(position.y+float(gl_VertexID%2)*.37-time*17.,19.)-float(gl_VertexID%2)*.37-1.;
        p.x+=.2*sin(position.z*3.);
        v=.28*max(0.,1.-distance(p,cameraPosition)/34.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `varying float v;void main(){gl_FragColor=vec4(.56,.85,.98,v);}`,
  })
  scene.add(new T.LineSegments(g, m))
  return (time: number) => {
    m.uniforms.time.value = time
  }
}

function effects(scene: T.Scene, camera: T.PerspectiveCamera, chapter: Chapter, impactProbe?: T.Texture | null) {
  const trail = podTrace()
  const impacts = createImpacts(scene, chapter, impactProbe)
  const damage = impactProbe === undefined ? undefined : createSurfaceDamage(scene, impactProbe)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const texture = document.createElement('canvas')
  texture.width = texture.height = 64
  const c = texture.getContext('2d')!
  const grad = c.createRadialGradient(32, 32, 0, 32, 32, 31)
  for (const [i, color] of [
    '#030203',
    '#030203',
    '#14120e',
    '#413329',
    '#998771',
    '#2b201aae',
    '#100c0b77',
    '#0000',
  ].entries())
    grad.addColorStop(i / 7, color)
  c.fillStyle = grad
  c.fillRect(0, 0, 64, 64)
  const marks = new T.InstancedMesh(
    new T.PlaneGeometry(0.115, 0.115),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(texture),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
    96,
  )
  marks.count = 0
  marks.frustumCulled = false
  let index = 0,
    shock = 0
  scene.add(marks)
  // Taper the trailing end of each fleck in velocity space. Laser locks,
  // tracers and EMP arcs share the draw but retain constant width and colour.
  const shafts = new T.BoxGeometry(1, 1, 1, 1, 1, 3)
  const taper = new T.InstancedBufferAttribute(new Uint8Array(380), 1)
  shafts.setAttribute('fleck', taper.setUsage(T.DynamicDrawUsage))
  const light = new T.MeshBasicMaterial({ toneMapped: false })
  light.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute float fleck;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      if (fleck > .5) {
        float t = position.z + .5;
        transformed.xy *= .055 + smoothstep(0., .76, t) - .63 * smoothstep(.76, 1., t);
        vColor.rgb *= mix(vec3(.18,.07,.035), vec3(1.42,1.27,1.15), t);
      }`,
    )
  }
  const sparks = new T.InstancedMesh(shafts, light, taper.count)
  sparks.frustumCulled = false
  sparks.count = 0
  sparks.setColorAt(0, new T.Color())
  scene.add(sparks)
  const particles: { p: T.Vector3; v: T.Vector3; life: number; size: number; trail: number; color: T.Color }[] = []
  const arcs: { a: Point; b: Point; age: number }[] = []
  const streaks: { a: Point; b: Point; life: number; enemy: boolean }[] = []
  const trailTime = 0.074
  const tail = new T.Vector3()
  let fresh: (typeof streaks)[number] | undefined
  let slot = 0
  const flash = new T.PointLight(0xff933e, 0, 8, 2)
  const muzzle = new T.PointLight(0xffad63, 0, 4, 2)
  scene.add(flash, muzzle)
  const temp = new T.Object3D(),
    plasma = new T.Color(1.58, 2.67, 4.05),
    tungsten = new T.Color(4.25, 1.18, 0.18),
    orange = new T.Color(0xff481d),
    locks = { sniper: new T.Color(0x63baf7), interceptor: new T.Color(0xffac35) },
    yellow = new T.Color(0xffdc96)
  function add(e: Event) {
    impacts.add(e)
    if (e.type === 'mark' && e.surface && damage) {
      damage.add(e)
      const glass = e.surface === 'glass'
      if (glass || e.surface === 'metal') {
        const normal = vec(e.normal)
        if (glass && !reduced.matches) {
          flash.position.copy(e.at)
          flash.position.y -= 0.12
          flash.color.setHex(0x9bdbff)
          flash.intensity = 24
        }
        for (let j = 0; j < (glass ? 43 : 15); j++) {
          const v = new T.Vector3().randomDirection()
          v.addScaledVector(normal, 0.27 - Math.min(0, v.dot(normal)) * 1.48)
          v.multiplyScalar((0.24 + Math.random()) * (glass ? 4.9 : 6.5))
          particles.push({
            p: vec(e.at),
            v,
            life: 0.089 + Math.random() * (glass ? 0.55 : 0.27),
            size: 0.006 + Math.random() * 0.01,
            trail: 0.023,
            color: glass && j % 3 === 0 ? plasma : tungsten,
          })
        }
      }
      return
    }
    if (e.type === 'mark') {
      temp.position.copy(e.at).addScaledVector(vec(e.normal), 0.014)
      temp.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), vec(e.normal))
      temp.scale.setScalar(0.76 + Math.random() * 0.46)
      temp.updateMatrix()
      marks.setMatrixAt(index++ % 96, temp.matrix)
      marks.count = Math.min(96, index)
      marks.instanceMatrix.needsUpdate = true
    }
    if (e.type === 'tracer') {
      if (!e.hostile) muzzle.position.copy(e.from)
      streaks.push({ a: e.from, b: e.to, life: trailTime, enemy: e.hostile })
    }
    if (e.type === 'burst') {
      if (e.deflection) {
        const ray = vec(e.deflection)
        for (let j = 0; j < 11; j++) {
          const v = new T.Vector3().randomDirection().multiplyScalar(j ? 3.2 : 0.24)
          v.addScaledVector(ray, j ? 2.3 + Math.random() * 6 : 15)
          particles.push({
            p: vec(e.at), v, life: 0.13 + Math.random() * 0.11, size: j ? 0.014 : 0.022,
            trail: j ? 0.027 : 0.055, color: j % 4 ? plasma : tungsten,
          })
        }
        return
      }
      if (e.emp) for (const link of e.emp) arcs.push({ a: e.at, b: link, age: 0 })
      if (e.pod?.safe) {
        flash.color.setHex(0x66ebff)
        flash.position.copy(e.at)
        flash.intensity = 13
      }
      if (e.size > 1 || e.contact) flash.color.setHex(e.emp ? 0x89dbff : 0xff933e)
      if (e.size > 1) {
        shock = Math.max(shock, Math.min(1, (e.size * 2) / (1 + camera.position.distanceTo(vec(e.at)))))
        flash.position.copy(e.at)
        flash.intensity = e.size * 25
      }
      const hit = e.contact
      const cone = hit && vec(hit.normal)
      if (hit && !hit.lethal && flash.intensity < 5) {
        flash.position.copy(e.at)
        flash.intensity = hit.critical ? 8 : 3
      }
      const n = hit ? (hit.critical ? 27 : 16) : e.size * 32
      for (let j = 0; j < n; j++) {
        const v = new T.Vector3().randomDirection()
        if (cone && hit) {
          // Scatter a fan into the free hemisphere, with the longest
          // streaks leaving tangentially rather than through the hull.
          const inward = v.dot(cone)
          v.addScaledVector(cone, 0.22 - Math.min(0, inward) * 1.3)
          v.multiplyScalar((0.41 + Math.random()) * (hit.critical ? 10.2 : 7.3))
        } else {
          v.multiplyScalar((0.3 + Math.random()) * (3 + e.size * 3))
        }
        v.y += 1.5
        particles.push({
          p: vec(e.at),
          v,
          life: (0.14 + Math.random() * 0.35) * Math.min(1.6, 0.56 + e.size),
          size: 0.008 + Math.random() * 0.017,
          trail: e.pod?.safe ? 0.087 : hit ? 0.015 + Math.random() * 0.017 : 0,
          color: e.emp || e.pod?.safe
            ? plasma
            : hit
              ? hit.critical && j % 3 === 0
                ? plasma
                : tungsten
              : Math.random() < 0.65
                ? yellow
                : orange,
        })
      }
    }
  }
  const cooled = new T.Color()
  const start = new T.Vector3(),
    end = new T.Vector3(),
    direction = new T.Vector3(),
    toEye = new T.Vector3()
  const arcLast = new T.Vector3(),
    arcNext = new T.Vector3()
  function update(m: Mission, dt: number, reducedFlashes: boolean) {
    impacts.update(m, dt, reducedFlashes)
    damage?.update(dt)
    shock *= Math.exp(-dt * 8)
    muzzle.intensity = m.flash * 6
    flash.intensity = (reducedFlashes ? Math.min(0.8, flash.intensity) : flash.intensity) * Math.exp(-dt * 12)
    let count = 0
    function draw(color: T.Color, particle = false) {
      if (count >= sparks.instanceMatrix.count) return
      temp.updateMatrix()
      taper.setX(count, particle ? 1 : 0)
      sparks.setMatrixAt(count, temp.matrix)
      sparks.setColorAt(count++, color)
    }
    const drag = Math.exp(-2.1 * dt)
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.life -= dt
      if (p.life < 0) {
        particles.splice(i, 1)
        continue
      }
      // Hot particles slow in the air as the coarse debris overtakes them.
      p.v.multiplyScalar(drag)
      p.v.y -= dt * 13
      p.p.addScaledVector(p.v, dt)
      if (p.p.y < 0.025) {
        p.p.y = 0.025
        p.v.y = Math.abs(p.v.y) * 0.48
      }
      if (reducedFlashes && p.size >= 0.015) continue
      const distance = camera.position.distanceTo(p.p)
      if (distance < 0.28) continue
      // Keep the sight readable even if the spray crosses the camera.
      const fade = clamp(p.life * 10)
      const width = Math.min(p.size * 0.69, 0.0038 * (distance - 0.28)) * fade
      const trail = Math.min(0.015, p.trail * 0.53)
      temp.position.copy(p.p).addScaledVector(p.v, -trail * 0.5)
      temp.scale.set(width, width, width * 3.6 + p.v.length() * trail * fade)
      temp.lookAt(end.copy(p.p).add(p.v))
      cooled.copy(p.color).multiplyScalar(fade * (reducedFlashes ? 0.55 : 1.25))
      draw(cooled, true)
    }
    function line(a: Point, b: Point, width: number, color: T.Color) {
      start.copy(a)
      end.copy(b)
      direction.subVectors(end, start)
      let length = direction.length()
      if (length < 0.001) return
      if (color !== yellow) {
        // Trim the last part of an incoming laser where it crosses the eye.
        // Otherwise its near-plane intersection can cover the whole reticle.
        direction.divideScalar(length)
        toEye.subVectors(camera.position, start)
        const closest = clamp(toEye.dot(direction), 0, length)
        const squared = toEye.addScaledVector(direction, -closest).lengthSq()
        if (squared < 0.64) {
          width *= 0.23 + 0.77 * T.MathUtils.smoothstep(squared, 0, 0.025)
          length = closest - Math.sqrt(0.64 - squared)
          if (length <= 0.001) return
          end.copy(start).addScaledVector(direction, length)
        }
      }
      temp.position.copy(start).lerp(end, 0.5)
      temp.lookAt(end)
      temp.scale.set(width, width, length)
      draw(color)
    }
    fresh = undefined
    for (let i = streaks.length - 1; i >= 0; i--) {
      const s = streaks[i]
      if (s.life <= 0) {
        streaks.splice(i, 1)
        continue
      }
      if (s.enemy) line(s.a, s.b, 0.028, orange)
      else if (!reducedFlashes) {
        // Keep the tip on contact. Let the trail leave the muzzle before
        // the next frame so it cannot swivel with the recoiling gun.
        const t = 1 - s.life / trailTime
        const first = count
        tail.copy(s.a).lerp(s.b, t * t)
        line(tail, s.b, 0.0034 * (1 - t), yellow)
        if (t === 0 && count > first) {
          fresh = s
          slot = first
        }
      }
      s.life -= dt
    }
    if (m.boss?.target) line(m.boss, m.boss.target, 0.02 + m.boss.charge * 0.08, orange)
    for (const e of m.enemies) {
      if (!e.target || !m.canSee(e, e.target)) continue
      if (e.carrier && (e.attacksHostages || e.attacksBus)) {
        const origin = mountedPod(e)
        for (let i = 0; i < 12; i++) {
          const t = (i + (reducedFlashes ? 0 : (m.time * 4) % 1)) / 12
          arcLast.copy(origin).lerp(e.target, t)
          arcNext.copy(origin).lerp(e.target, Math.min(1, t + 0.04))
          line(arcLast, arcNext, 0.009 + 0.01 * e.charge, tungsten)
        }
      } else line(e, e.target, (e.role === 'sniper' ? 0.012 : 0.004) + e.charge * 0.013, e.role ? locks[e.role] : orange)
    }
    for (const pod of m.pods) trail(pod, line, flash, reducedFlashes || reduced.matches)
    // Segment endpoints stay on the actual targets. Reuse the spark
    // batch and leave priority to laser locks during dense explosions.
    for (let i = arcs.length - 1; i >= 0; i--) {
      const bolt = arcs[i]
      bolt.age += dt
      if (bolt.age > 0.38) {
        arcs.splice(i, 1)
        continue
      }
      const fade = clamp((0.38 - bolt.age) * 4)
      const seed = reduced.matches || reducedFlashes ? 0 : Math.floor(bolt.age * 19)
      arcLast.copy(bolt.a)
      for (let k = 1; k <= 15; k++) {
        const t = k / 15
        arcNext.copy(bolt.a).lerp(bolt.b, t)
        const wobble = 0.19 * Math.sin(Math.PI * t) * fade
        const phase = k * 39.71 + seed * 5.51 + i * 2.25
        arcNext.x += wobble * Math.sin(phase * 1.54)
        arcNext.y += wobble * Math.cos(phase)
        arcNext.z += wobble * Math.sin(phase * 0.94)
        line(arcLast, arcNext, 0.026 * fade, plasma)
        arcLast.copy(arcNext)
      }
    }
    sparks.count = count
    if (count) taper.needsUpdate = true
    sparks.instanceMatrix.needsUpdate = true
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
  }
  // Weapon and world have different FOVs. Match their projections at
  // the original barrel depth, after the hands and slide have moved.
  function alignTracer(m: Mission, weapon: ReturnType<typeof createWeapon>) {
    const s = fresh
    if (!s || slot >= sparks.count || !weapon.flash.visible) return
    const tip = weapon.flash.position
    const depth = start.copy(s.a).applyMatrix4(camera.matrixWorldInverse).z
    if (depth >= -0.12 || tip.z >= -6) return
    const k = depth / tip.z * weapon.camera.projectionMatrix.elements[5] / camera.projectionMatrix.elements[5]
    start.set(tip.x * k, tip.y * k, depth).applyMatrix4(camera.matrixWorld)
    // Near cover retain the gameplay path if either segment is screened.
    if (!m.canSee(camera.position, start) || !m.canSee(start, s.b)) return
    s.a = start.clone()
    end.copy(s.b)
    temp.position.copy(start).lerp(end, 0.5)
    temp.lookAt(end)
    const width = Math.min(0.0034, -depth * 0.006)
    temp.scale.set(width, width, start.distanceTo(end))
    temp.updateMatrix()
    sparks.setMatrixAt(slot, temp.matrix)
  }
  return {
    add,
    update,
    alignTracer,
    ready: impacts.ready,
    attachPod: impacts.attachPod,
    effects: [...impacts.effects, sparks, ...(damage?.batches ?? [])],
    get shock() {
      return shock
    },
    blast: flash,
    get muzzle() {
      return muzzle.position
    },
    clear() {
      impacts.clear()
      damage?.clear()
      shock = marks.count = index = 0
      fresh = undefined
      arcs.length = particles.length = streaks.length = sparks.count = 0
      flash.intensity = muzzle.intensity = 0
    },
  }
}

// The first boulevard ambush introduces three airframes in one tick.
// compile() links the shaders but leaves their vertex and texture uploads
// for the first reflection. Spread the shared assets over the approach.
function ambushUploads(scene: T.Scene, renderer: T.WebGLRenderer) {
  const textures = new Set<T.Texture>()
  const shapes = new Set<T.BufferGeometry>()
  // Three updates attributes during projection before checking material
  // visibility. Borrow a geometry for one frame without drawing any pixels,
  // touching a live aircraft's transforms, or creating a second render pass.
  const staging = new T.Mesh(undefined, new T.MeshBasicMaterial({ visible: false }))
  staging.frustumCulled = false
  staging.visible = false
  scene.add(staging)
  return {
    queue(root: T.Group, detailed: boolean) {
      root.traverse((part) => {
        if (!(part instanceof T.Mesh || part instanceof T.Sprite)) return
        const m = part.material
        if (m instanceof T.ShaderMaterial) shapes.add(part.geometry)
        if (detailed && m instanceof T.MeshStandardMaterial) {
          shapes.add(part.geometry)
          if (m.map) textures.add(m.map)
          if (m.normalMap) textures.add(m.normalMap)
          if (m.roughnessMap) textures.add(m.roughnessMap)
        } else if (!detailed && (m instanceof T.MeshPhongMaterial || m instanceof T.MeshBasicMaterial) && m.vertexColors) {
          shapes.add(part.geometry)
          if (m.map) textures.add(m.map)
        } else if (m instanceof T.SpriteMaterial && m.map) textures.add(m.map)
      })
    },
    step() {
      const texture = textures.values().next().value
      if (texture) {
        renderer.initTexture(texture)
        textures.delete(texture)
      }
      const shape = shapes.values().next().value
      if (!shape) return textures.size > 0
      staging.geometry = shape
      staging.visible = true
      shapes.delete(shape)
      return true
    },
    finish() {
      staging.removeFromParent()
    },
  }
}

type Equipment = ReturnType<typeof createWeapon>
export function createWorld(renderer: T.WebGLRenderer, chapter: Chapter, range = false, kit?: Equipment) {
  if (!range) preloadChapter(chapter)
  try {
    return stageModels(() => buildWorld(renderer, chapter, range, kit))
  } catch (error) {
    if (kit) {
      kit.scene.add(kit.brass.group)
      releaseModel(kit.scene)
    }
    throw error
  }
}

function buildWorld(renderer: T.WebGLRenderer, chapter: Chapter, range: boolean, kit?: Equipment) {
  const canvas = renderer.domElement
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(66, 1, 0.04, 200)
  const area = districts[chapter]
  const station = !range && chapter === 1 ? createStation(scene, camera) : undefined
  const optics = createOptics(renderer, station?.grid, chapter)
  const weapon = kit ?? createWeapon(optics.sceneColor, range ? undefined : chapter)
  kit?.reflect(optics.sceneColor)
  scene.add(weapon.brass.group)
  const probe = weapon.scene.environment
  const roadblocks = !range && chapter >= 4
    ? createRoadblocks(scene, probe, chapter === 4 ? optics.stage : undefined)
    : undefined
  let disposed = false
  const pods = !range && (chapter === 3 || chapter === 4) ? createBreachPods(scene, probe) : undefined
  const carriers = pods && createCarriers(scene, probe, pods.payload)
  for (const kit of [pods, carriers]) {
    if (kit) void kit.ready.then(() => optics.prepareOpening(kit.group, true))
  }
  const morning = chapter === 5 ? createMorning(probe) : undefined
  const environment:
    | {
        update(m: Mission, dt: number, camera: T.PerspectiveCamera, cinematicSeconds?: number, reducedFlashes?: boolean): void
        dispose(): void
        ready?: Promise<unknown>
        boardingReady?: boolean
        windowOccupied?: boolean
        touchingGlass?: boolean
        wiping?: boolean
        steps?: Footfall[]
        friendlyNear?: (m: Mission, camera: T.PerspectiveCamera) => boolean
        sun?: SunUniforms
        bus?: T.Group
        backstage?: { group: T.Group; ready: Promise<unknown> }[]
        streetAtlas?: T.Texture
        effects?: T.Object3D
        attackEffects?: T.Group
        setReflections?: (enabled: boolean) => void
      }
    | undefined = range
    ? createRangeScene(scene)
    : chapter === 2
      ? createMall(scene, area.cover, probe)
      : chapter === 3
        ? createHall(scene, area.cover, probe)
        : chapter === 4
          ? createBoulevard(scene, area.cover, probe, optics.stage)
          : chapter === 5
            ? createBridge(scene, area.cover, probe)
            : undefined
  if (environment?.sun) optics.setSun(environment.sun)
  if (environment?.effects) optics.prepare(environment.effects)
  // Compile against the real target and exercise each distinct vertex
  // layout before the first pulse. Pass individual roots so each bank
  // keeps its instance colour and matrix attributes on the warm-up draw.
  if (environment?.attackEffects) {
    for (const part of environment.attackEffects.children) optics.prepareContact(part)
  }
  // The boarding party and the window close-up have the entire
  // approach to prepare. Resolve one program per frame.
  for (const { group, ready } of environment?.backstage ?? []) {
    void ready.then(() => {
      if (!disposed) optics.prepareHidden(group)
    })
  }
  // A single turn on the bridge can reveal all of 07.
  const bus = environment?.bus
  if (bus) void environment?.ready?.then(() => optics.prepareOpening(bus, true))
  const props = range ? undefined : createProps(scene, chapter, weapon.scene.environment)
  const missionProps = !range && chapter <= 2 ? createMissionProps(scene, chapter, weapon.scene.environment) : undefined
  const survivors = chapter === 2 ? createEvacuees(scene, probe) : undefined
  const patrol = range ? undefined : patrolLibrary(scene, probe)
  let detailDistance = 32
  const tint = new T.Color(),
    rim = new T.Color()
  // View models live in a separate millimetre-scale scene. Approximate the
  // nearest practicals in world space before shading the glove and receiver.
  function lightWeapon(m: Mission, restored: number) {
    const { x, z } = m.player
    const side = Math.sin(m.yaw)
    const pool = 0.5 + 0.5 * Math.cos((Math.PI * z) / 3)
    if (range) {
      tint.setRGB(0.92, 1.06, 1.19)
      rim.setRGB(1.51, 0.84, 0.52)
    } else if (chapter === 1) {
      tint.setRGB(0.84 + 0.28 * pool, 0.96 + 0.11 * pool, 1.14)
      const blue =
        T.MathUtils.smoothstep(x, -2, 5) * Math.exp(-((z - 4.5 - 12 * Math.round((z - 4.5) / 12)) ** 2) * 0.156)
      tint.multiplyScalar(0.76 + 0.24 * restored)
      tint.b += blue * 0.46
      rim.setRGB(
        1.69 + 0.43 * pool - 1.46 * restored,
        0.25 + 0.16 * pool + restored + blue * 0.53,
        0.18 + restored * 1.34 + blue * 1.65,
      )
    } else if (chapter === 2 || chapter === 3) {
      const shop = 0.5 + 0.5 * Math.sin(z * 0.44 + x * 0.31 + side)
      tint.setRGB(0.7 + 0.15 * shop, 0.84, 0.94 - 0.19 * shop)
      rim.setRGB(0.71 + 0.52 * shop, 0.97, 1.12 - 0.48 * shop)
    } else if (chapter === 4) {
      const beacon = Math.exp(-Math.hypot(x, z - m.busZ) * 0.155) * Math.cos(m.time * 11)
      const sign = 0.5 + 0.5 * Math.sin(z * 0.25 - side * 1.55)
      tint.setRGB(0.82 + 0.34 * sign + 0.53 * beacon, 0.98, 1.27 - 0.66 * beacon)
      rim.setRGB(0.37 + 1.56 * sign + 0.7 * beacon, 1.17 - 0.65 * sign, 1.78 - 1.29 * sign - 0.34 * beacon)
    } else {
      const sun = 0.5 + 0.5 * Math.cos(m.yaw - 0.4)
      tint.setRGB(1.44 - 0.56 * sun, 1.05, 0.84 + 0.46 * sun)
      rim.setRGB(0.8 + 1.15 * sun, 1.02, 0.98 - 0.55 * sun)
    }
    const energy = Math.min(1, (fx.blast.intensity * 0.08) / (1 + fx.blast.position.distanceTo(camera.position)))
    tint.r += 1.2 * energy
    tint.g += 0.3 * energy
  }
  const weather = !range && chapter === 1 ? stationRain(scene) : () => {}
  const fx = effects(scene, camera, chapter, range ? undefined : probe)
  // The first kill can need both salvage and spent-case programs in
  // any district. Late downloads still go through the incremental queue.
  const prepareShot = range ? optics.prepare : optics.prepareContact
  if (roadblocks) {
    void roadblocks.ready.then(() => {
      const panel = roadblocks.previewFinish()
      if (panel) prepareShot(panel)
    })
  }
  if (pods) {
    void Promise.all([pods.ready, fx.ready]).then(() => {
      if (disposed) return
      const shell = fx.attachPod?.(pods.hardware())
      if (shell) prepareShot(shell)
    })
  }
  for (const mesh of fx.effects) prepareShot(mesh)
  void fx.ready?.then((metal) => {
    if (metal) prepareShot(metal)
  })
  void weapon.ready.then(() => {
    if (disposed) return
    if (!range) optics.prepareSidearms(weapon.prepareSidearms)
    const casing = weapon.brass.group.children[0]
    if (casing) prepareShot(casing)
  })
  const drones: Record<(typeof droneTypes)[number], ReturnType<typeof createDrone>[]> = {
    scout: [],
    heavy: [],
    interceptor: [],
    sniper: [],
  }
  type Airframe = (typeof droneTypes)[number]
  let fallbackIndex = 0
  function pooled(type: Airframe, index: number) {
    const pool = drones[type]
    if (!pool[index]) {
      const drone = createDrone(type, patrol, fallbackIndex > 0 ? optics.prepareVehicle : undefined)
      drone.root.visible = false
      pool.push(drone)
      scene.add(drone.root)
    }
    return pool[index]
  }
  // Clearing the three scouts can bring a sniper, heavy and interceptor
  // into view on that same tick. The two specialists share shaders, so
  // bind the interceptor with the opening shot. Spread the remaining
  // chassis builds across the following frames.
  const upcoming: Airframe[] = station
    ? ['interceptor', 'scout', 'sniper', 'heavy']
    : chapter === 4
      ? ['scout', 'interceptor', 'sniper']
      : ['scout', 'interceptor']
  if (pods) upcoming.unshift('heavy')
  let ambush = chapter === 4 && !range ? ambushUploads(scene, renderer) : undefined
  let fleetReady = false
  void patrol?.ready.then(() => {
    fleetReady = true
  })
  let preparedFault = false
  let reflections = true
  let width = 1,
    height = 1
  function resize(w: number, h: number, low: boolean) {
    width = w
    height = h
    detailDistance = station ? (low ? 14 : 32) : low ? 12 : 23
    const scale = Math.min(devicePixelRatio, low ? 1 : 1.5, Math.sqrt((low ? 980000 : 2400000) / (w * h)))
    renderer.setSize(Math.floor(w * scale), Math.floor(h * scale), false)
    camera.userData.scope = optics.resize(canvas.width, canvas.height, low)
    camera.aspect = w / h
    reflections = !low
    station?.setReflections(reflections)
    environment?.setReflections?.(!low)
  }
  let reducedFlashes = false
  function motionSettings() {
    const reduced = motion.matches
    const arcs = reduced || reducedFlashes ? 0 : 1
    if (station && station.grid.arcs.value !== arcs) {
      station.grid.arcs.value = arcs
      station.setReflections(reflections)
    }
    return reduced
  }
  function render(m: Mission, dt: number, swayX: number, swayY: number, intro = 1, ko = true, speech?: Transmission) {
    const reduceMotion = motionSettings()
    m.reducedMotion = reduceMotion
    const smooth = T.MathUtils.smoothstep
    const stationBeat = intro * openings[1].length
    const grid =
      chapter === 1 ? Math.min(1, stationBeat < 1 ? stationBeat * 0.2 : 0.2 + (stationBeat - 1) * 0.53) : intro
    const dark = chapter !== 1 ? 0 : smooth(grid, 0.21, 0.39) * (1 - smooth(grid, 0.5, 0.66))
    const now = m.time + intro * introSeconds(chapter)
    const left = (1 - intro) * introSeconds(chapter)
    const pose = intro < 1 ? approach(chapter, left, reduceMotion) : undefined
    const settle = pose?.settle ?? 0
    const roll = reduceMotion ? 0 : Math.sin(m.foot) * m.move * m.strideWeight * 0.006 * (1 - m.aim) + m.slideTime * 0.08
    const tremor = reduceMotion ? 0 : fx.shock * 0.027 + m.kick * 0.005 + m.pain * 0.012
    camera.position.copy(m.player)
    camera.position.z += (chapter === 3 ? 0.35 : 0.83) * settle
    camera.position.y += settle * (chapter === 4 ? -0.21 : 0.08)
    camera.rotation.set(
      m.pitch + settle * (chapter === 4 ? 0.085 : chapter === 3 ? 0.04 : -0.058) + tremor * Math.sin(now * 87),
      -m.yaw + settle * (chapter === 4 ? 0.25 : chapter === 2 ? -0.17 : 0.088),
      roll + tremor * Math.cos(now * 94),
      'YXZ',
    )
    camera.fov = 66 + 5 * m.sprint - (m.weapon === 'pistol' ? 12 : 6) * m.aim + 4 * m.slideTime
    if (m.slash && !reduceMotion) {
      const follow = Math.sin(m.slash * Math.PI)
      if (m.strike === 2) camera.fov -= 2.3 * follow
      else camera.rotation.z += (m.strike === 0 ? 1 : -1) * 0.026 * follow * Math.sin((m.slash - 0.36) * 6)
    }
    const focusDistance = m.transforming
      ? directCollapse(camera, m, reduceMotion)
      : pose && !pose.reveal ? direct(camera, chapter, intro, reduceMotion) : 0
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const e of m.events) {
      if (e.type === 'mark' && e.surface === 'puddle') station?.splash(e.at.x, e.at.z, now)
      fx.add(e)
    }
    fx.update(m, dt, reducedFlashes)
    const light = range
      ? 1
      : chapter === 5
        ? 1.08
        : chapter === 4
          ? 0.88
          : chapter === 3
            ? 0.82
            : (m.power === 2 ? 1 : m.power === 1 ? 0.79 : 0.57) * (1 - 0.75 * dark)
    const transmission = station && stationBeat >= 2 && stationBeat < 3 ? stationBeat - 2 : -1
    station?.update(
      now, dt, m.power, m.train, false, grid, fx.muzzle, m.flash, m.brokenLights, serviceCircuit(m),
      m.recovered ? null : transmission,
    )
    roadblocks?.update(m, camera, detailDistance)
    environment?.update(m, dt, camera, intro < 1 ? intro * introSeconds(chapter) : undefined, reducedFlashes)
    weather(now)
    props?.update(m, light, fx.muzzle, transmission)
    missionProps?.update(m, dt)
    survivors?.update(m, dt, 0, undefined, speech)
    // Keep the queue intact on a slow download so the finished models
    // still get a turn after their fallback meshes have been prepared.
    if ((station || (ambush && !m.wave)) && !fleetReady && fallbackIndex < upcoming.length) {
      const type = upcoming[fallbackIndex++]
      const drone = pooled(type, 0)
      if (ambush && type !== 'heavy') ambush.queue(drone.root, false)
      if (ambush || type === 'interceptor') optics.prepareContact(drone.root, true)
    } else if (fleetReady && upcoming.length) {
      const type = upcoming.shift()!
      const drone = pooled(type, 0)
      const mounted = drone.mount()
      // At the 12 m low-detail cutoff the first wave arrives as proxies.
      if (ambush && !m.wave && type !== 'heavy') ambush.queue(drone.root, mounted && detailDistance > 12)
      // Late aircraft already request preparation when mounted.
      if (fallbackIndex === 0) {
        const opening = station ? type === 'interceptor' : chapter === 4 || type === 'heavy'
        if (opening) optics.prepareContact(drone.root, true)
        else optics.prepareVehicle(drone.root)
      }
    }
    // A late download should never compete with the fight itself.
    if (ambush) {
      const queued = fleetReady ? !upcoming.length : fallbackIndex === upcoming.length
      if (m.wave || (queued && !ambush.step())) {
        ambush.finish()
        ambush = undefined
      }
    }
    const active = { heavy: 0, scout: 0, interceptor: 0, sniper: 0 }
    for (const e of m.enemies) {
      const type = e.role ?? e.kind
      const drone = pooled(type, active[type]++)
      const waking = chapter === 1 && intro < 1
      const first = waking && e.id === 1 && stationBeat < 3
      const boot = first ? smooth(stationBeat, 1.39, 1.62) : 1
      drone.root.visible = !waking || first || stationBeat > 2
      const descent = first && !reduceMotion ? 1 - smooth(stationBeat, 1.36, 1.85) : 0
      drone.root.position.copy(e)
      drone.root.position.y += descent * 0.44
      const stagger = reduceMotion ? 0 : e.damage * (e.impactSide ?? 0)
      const bank = e.role
        ? specialistRoll(e, m.time, reduceMotion)
        : waking
          ? 0.052 * Math.sin(now * 2.1 + e.id) - 0.29 * stagger + Math.min(1, e.stun * 3) * 0.45
          : patrolRoll(e)
      drone.root.rotation.set(descent * 0.23, first ? -0.26 + descent * 1.62 : e.yaw, bank, 'YXZ')
      const power = boot * (1 - smooth(e.stun, 0, 0.24))
      drone.update(now + e.id, dt, first ? 0.58 * boot : e.charge, e.flash, e.damage, power, reducedFlashes)
      if (patrol && drone.root.visible) {
        const level = 1 - 0.97 * dark
        const illumination = station
          ? (0.64 + 0.36 * Math.max(station.illumination(e.x, e.z), 1 - smooth(grid, 0.2, 0.38))) * level
          : light
        const reach = detailDistance * (m.aim > 0.6 ? 1.7 : 1)
        drone.track(
          e,
          camera.position,
          e.role ? m.time : now,
          dt,
          boot,
          illumination,
          reduceMotion,
          camera.position.distanceToSquared(drone.root.position) < reach * reach,
          reducedFlashes,
        )
        // The cut at 4.4 s turns away from the rails. Link the programs
        // for L17, the spray and the gimbal over the preceding shot.
        if (station && first && !preparedFault && stationBeat > 0.54 && stationBeat < 1) {
          preparedFault = true
          optics.prepare(drone.root)
          for (const part of station.cut) optics.prepare(part)
        }
      }
    }
    for (const kind of droneTypes)
      for (let j = active[kind]; j < drones[kind].length; j++) drones[kind][j].root.visible = false
    carriers?.update(m, dt, reducedFlashes || reduceMotion, drones.heavy)
    pods?.update(m, dt, reducedFlashes || reduceMotion)
    weapon.projectiles(scene, camera, m)
    weapon.brass.update(m)
    const mains = station?.illumination(m.player.x, m.player.z) ?? 0
    lightWeapon(m, mains)
    weapon.update({
      wallPressure: intro === 1 && !m.transforming ? m.wallPressure : 0,
      friendlyNear:
        intro === 1 &&
        !range &&
        ((chapter === 4 && (m.nearby === 'openRoad' || (m.gateOpen && m.gateAge < 0.65))) ||
          (survivors?.friendlyNear(m, camera) ?? environment?.friendlyNear?.(m, camera) ?? false)),
      shot: m.events.some((e) => e.type === 'tracer' && !e.hostile),
      yaw: m.yaw,
      weapon: m.weapon,
      parts: m.parts,
      slash: m.slash,
      strike: m.strike,
      empty: !m.ammo,
      tint,
      rim,
      time: now,
      ready: (pose?.ready ?? 1) * m.ready,
      wrist: pose?.wrist,
      ko,
      light: station ? 0.58 + 0.46 * mains : light,
      dt,
      aspect: width / height,
      aim: m.aim,
      move: m.move * m.strideWeight,
      jumpLoad: intro === 1 ? m.jumpLoad : 0,
      sprint: m.sprint,
      crouch: m.crouch,
      kick: m.kick,
      reload: m.reload,
      flash: m.flash,
      swayX,
      swayY,
      grenade: m.toss,
    })
    fx.alignTracer(m, weapon)
    optics.draw(
      scene,
      camera,
      now,
      m.weapon === 'rifle' && m.parts.optic === 'standard' ? m.aim : 0,
      m.flash,
      dark * 0.52,
      m,
      fx.blast,
      (!pose || (pose.reveal && (pose.wrist > 0 || left < 1.25 || reduceMotion))) && !m.transforming
        ? weapon
        : undefined,
      transmission >= 0,
      focusDistance,
      pose?.wrist,
      reducedFlashes,
    )
  }
  function reunion(m: Mission, t: number, dt: number) {
    const focus = directReunion(camera, t, motionSettings())
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const kind of droneTypes) for (const drone of drones[kind]) drone.root.visible = false
    environment?.update(m, dt, camera)
    missionProps?.update(m, dt)
    survivors?.update(m, dt, 0, t, undefined, camera.position)
    fx.clear()
    optics.draw(scene, camera, m.time + t * reunionSeconds, 0, 0, 0, m, undefined, undefined, false, focus, undefined, reducedFlashes)
  }
  let boardingClose: boolean | undefined
  let windowOccupied: boolean | undefined
  function departure(m: Mission, progress: number, dt: number) {
    const reduceMotion = motionSettings()
    const seconds = progress * outroSeconds(chapter)
    const now = m.time + introSeconds(chapter) + seconds
    if (morning && seconds >= crossingSeconds) {
      morning.render(renderer, optics, camera.aspect, seconds - crossingSeconds, reduceMotion)
      return
    }
    if (morning && seconds >= 0.4) morning.prepare(renderer, optics)
    // Keep the same framing even if the coach arrives mid-shot.
    windowOccupied ??= environment?.windowOccupied ?? false
    // Choose the reverse shot once at the ramp. If the close-up meshes
    // arrive late, keep the wide angle through the rest of this take.
    if (chapter === 3 && seconds >= crossingSeconds / 2) boardingClose ??= !!environment?.boardingReady
    const close = chapter === 3 ? boardingClose : windowOccupied
    const focus = directDeparture(camera, chapter, seconds / crossingSeconds, reduceMotion, close)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    const travel = Math.max(seconds - 1, 0)
    station?.update(now, dt, 2, 1 + (travel * travel * 1.65) / 115, true, 1, undefined, 0, m.brokenLights)
    roadblocks?.update(m, camera, detailDistance)
    environment?.update(m, dt, camera, seconds, reducedFlashes)
    survivors?.update(m, dt, progress, undefined, undefined, camera.position)
    weather(now)
    fx.clear()
    optics.draw(scene, camera, now, 0, 0, 0, m, undefined, undefined, false, focus, undefined, reducedFlashes)
  }
  function dispose(carry?: Set<T.Material>, next?: Chapter) {
    disposed = true
    // On a quick exit, shaders prepared for a later effect can still be
    // linking. Finish their first binding before releasing scene materials.
    // Three caches this lookup for every program that has already drawn.
    if (!renderer.getContext().isContextLost()) {
      for (const program of renderer.info.programs ?? []) program.getUniforms()
    }
    // The two calls on the wrist receiver belong to chapters 1 and 5.
    // In the intervening chapters we can keep the player's complete rig.
    const transfer = carry && !range && next && next > 1 && next < 5 && weapon.pack()
    morning?.dispose()
    optics.dispose()
    station?.dispose()
    environment?.dispose()
    releaseModel(scene, carry)
    if (transfer) return weapon
    releaseModel(weapon.scene, carry)
  }
  return {
    ready: Promise.all([
      weapon.ready,
      morning?.ready,
      pods?.ready,
      carriers?.ready,
      roadblocks?.ready,
      props?.ready,
      missionProps?.ready,
      station?.ready,
      environment?.ready,
      survivors?.ready,
      patrol?.ready,
      fx.ready,
    ]),
    chapter,
    range,
    camera,
    resize,
    prepareStreet() {
      // A saved boulevard can upload its 4K atlas while the player
      // reads the title. Reuse the opening scout in the first wave.
      if (disposed || !environment?.streetAtlas) return
      renderer.initTexture(environment.streetAtlas)
      if (fleetReady && ambush && upcoming.length) pooled(upcoming[0], 0)
    },
    primeOpening() {
      if (!disposed && !range) optics.primeOpening(scene, camera, 'title', weapon)
    },
    primeFittings() {
      if (!disposed && !range) optics.primeOpening(scene, camera, 'fittings', weapon)
    },
    setReducedFlashes(enabled: boolean) {
      reducedFlashes = enabled
    },
    render(m: Mission, dt: number, swayX: number, swayY: number, intro = 1, ko = true, speech?: Transmission) {
      // The environment, hands and post-processing share this one-frame
      // envelope. Keep the shot and the simulation clock intact, even on
      // context loss or when a long frame spans the whole muzzle flash.
      const decay = m.flash
      if (reducedFlashes) m.flash = 0
      else if (m.events.some((e) => e.type === 'tracer' && !e.hostile)) m.flash = Math.max(0.83 * m.stats.flash, decay)
      // Avoid flooding a nearby sign or tiled wall with the full open-air light.
      if (m.flash > 0) m.flash *= 1 - 0.79 * m.wallPressure ** 2
      try {
        render(m, dt, swayX, swayY, intro, ko, speech)
      } finally {
        m.flash = decay
      }
    },
    dispose,
    departure,
    windowShot() {
      return !!windowOccupied
    },
    steps: survivors?.steps ?? environment?.steps,
    get wiping() {
      return !!environment?.wiping
    },
    touchingGlass() {
      return !!windowOccupied && !!environment?.touchingGlass
    },
    reunion,
    clear() {
      boardingClose = windowOccupied = undefined
      pods?.clear()
      carriers?.clear()
      weapon.clear()
      fx.clear()
      station?.clearWaves()
    },
  }
}
