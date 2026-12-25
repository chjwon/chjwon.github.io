import * as T from 'three'
import { direct, directCollapse } from './director'
import { introSeconds, openings } from './story'
import { createMissionProps } from './mission-props'
import { createEvacuees } from './evacuees'
import { createBridge } from './bridge'
import { createBoulevard } from './boulevard'
import { createMall } from './mall'
import { createStation } from './station'
import { createRangeScene } from './range-scene'
import { createOptics } from './optics'
import { createImpacts } from './impacts'
import { createWeapon } from './weapon'
import { createDrone, droneTypes } from './drone'
import { createProps } from './props'
import { clamp, districts, type Chapter, type Mission, type Point, type Event } from './mission'

const vec = ({ x, y, z }: Point) => new T.Vector3(x, y, z)
function rain(scene: T.Scene, street: boolean) {
  const data: number[] = []
  for (let i = 0; i < 3400; i++) {
    const x = street ? Math.random() * 32 - 16 : 8.1 + Math.random() * 19,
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

function effects(scene: T.Scene, camera: T.PerspectiveCamera, chapter: Chapter) {
  const impacts = createImpacts(scene, chapter)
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
  const sparks = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ toneMapped: false }), 380)
  sparks.frustumCulled = false
  sparks.count = 0
  scene.add(sparks)
  const particles: { p: T.Vector3; v: T.Vector3; life: number; size: number; color: T.Color }[] = []
  const streaks: { a: Point; b: Point; life: number; enemy: boolean }[] = []
  const flash = new T.PointLight(0xff933e, 0, 8, 2)
  const muzzle = new T.PointLight(0xffad63, 0, 4, 2)
  scene.add(flash, muzzle)
  const temp = new T.Object3D(),
    orange = new T.Color(0xff481d),
    locks = { sniper: new T.Color(0x63baf7), interceptor: new T.Color(0xffac35) },
    yellow = new T.Color(0xffdc96)
  function add(e: Event) {
    impacts.add(e)
    if (e.type === 'mark') {
      temp.position.copy(e.at).addScaledVector(vec(e.normal), 0.014)
      temp.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), vec(e.normal))
      temp.scale.setScalar(0.76 + Math.random() * 0.46)
      temp.updateMatrix()
      marks.setMatrixAt(index++ % 96, temp.matrix)
      marks.count = Math.min(96, index)
      marks.instanceMatrix.needsUpdate = true
    }
    if (e.type === 'tracer') streaks.push({ a: e.from, b: e.to, life: 0.074, enemy: e.hostile })
    if (e.type === 'burst') {
      if (e.size > 1) {
        shock = Math.max(shock, Math.min(1, (e.size * 2) / (1 + camera.position.distanceTo(vec(e.at)))))
        flash.position.copy(e.at)
        flash.intensity = e.size * 25
      }
      for (let j = 0; j < e.size * 32; j++) {
        const v = new T.Vector3().randomDirection().multiplyScalar((0.3 + Math.random()) * (3 + e.size * 3))
        v.y += 1.5
        particles.push({
          p: vec(e.at),
          v,
          life: (0.14 + Math.random() * 0.35) * Math.min(1.6, 0.56 + e.size),
          size: 0.008 + Math.random() * 0.017,
          color: Math.random() < 0.65 ? yellow : orange,
        })
      }
    }
  }
  const start = new T.Vector3(),
    end = new T.Vector3(),
    direction = new T.Vector3(),
    toEye = new T.Vector3()
  function update(m: Mission, dt: number) {
    impacts.update(m, dt)
    shock *= Math.exp(-dt * 8)
    muzzle.intensity = m.flash * 6
    muzzle.position.set(0.12, -0.2, -0.8).applyQuaternion(camera.quaternion).add(camera.position)
    flash.intensity *= Math.exp(-dt * 12)
    let count = 0
    function draw(color: T.Color) {
      if (count >= sparks.instanceMatrix.count) return
      temp.updateMatrix()
      sparks.setMatrixAt(count, temp.matrix)
      sparks.setColorAt(count++, color)
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]
      p.life -= dt
      if (p.life < 0) {
        particles.splice(i, 1)
        continue
      }
      p.v.y -= dt * 13
      p.p.addScaledVector(p.v, dt)
      if (p.p.y < 0.025) {
        p.p.y = 0.025
        p.v.y = Math.abs(p.v.y) * 0.48
      }
      temp.position.copy(p.p)
      temp.scale.set(p.size, p.size, p.size * 4 * clamp(p.life * 12))
      temp.lookAt(p.p.clone().add(p.v))
      draw(p.color)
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
    for (let i = streaks.length - 1; i >= 0; i--) {
      const s = streaks[i]
      if (s.life <= 0) {
        streaks.splice(i, 1)
        continue
      }
      line(s.a, s.b, s.enemy ? 0.028 : 0.009, s.enemy ? orange : yellow)
      s.life -= dt
    }
    if (m.boss?.target) line(m.boss, m.boss.target, 0.02 + m.boss.charge * 0.08, orange)
    for (const e of m.enemies) {
      if (e.target && m.canSee(e, e.target))
        line(e, e.target, (e.role === 'sniper' ? 0.012 : 0.004) + e.charge * 0.013, e.role ? locks[e.role] : orange)
    }
    sparks.count = count
    sparks.instanceMatrix.needsUpdate = true
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true
  }
  return {
    add,
    update,
    get shock() {
      return shock
    },
    blast: flash,
    get muzzle() {
      return muzzle.position
    },
    clear() {
      impacts.clear()
      shock = marks.count = index = 0
      particles.length = streaks.length = sparks.count = 0
      flash.intensity = muzzle.intensity = 0
    },
  }
}

export function createWorld(renderer: T.WebGLRenderer, chapter: Chapter, range = false) {
  const canvas = renderer.domElement
  const optics = createOptics(renderer)
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(66, 1, 0.04, 200)
  const area = districts[chapter]
  const station = !range && chapter === 1 ? createStation(scene) : undefined
  const environment:
    | {
        update(m: Mission, dt: number, camera: T.PerspectiveCamera): void
        dispose(): void
        setReflections?: (enabled: boolean) => void
      }
    | undefined = range
    ? createRangeScene(scene)
    : chapter === 2
      ? createMall(scene, area.cover)
      : chapter === 3
        ? createBoulevard(scene, area.cover)
        : chapter === 4
          ? createBridge(scene, area.cover)
          : undefined
  const props = range ? undefined : createProps(scene, chapter)
  const missionProps = !range && chapter <= 2 ? createMissionProps(scene, chapter) : undefined
  const survivors = chapter === 2 ? createEvacuees(scene) : undefined
  const weapon = createWeapon()
  const tint = new T.Color(),
    rim = new T.Color()
  // View models live in a separate millimetre-scale scene. Approximate the
  // nearest practicals in world space before shading the glove and receiver.
  function lightWeapon(m: Mission) {
    const { x, z } = m.player
    const side = Math.sin(m.yaw)
    const pool = 0.5 + 0.5 * Math.cos((Math.PI * z) / 3)
    if (range) {
      tint.setRGB(0.92, 1.06, 1.19)
      rim.setRGB(1.51, 0.84, 0.52)
    } else if (chapter === 1) {
      const restored = m.power === 2 || (m.power === 1 && z > 0)
      tint.setRGB(0.84 + 0.28 * pool, 0.96 + 0.11 * pool, 1.14)
      if (restored) rim.setRGB(0.62, 1.24, 1.55)
      else rim.setRGB(1.6 + 0.42 * pool, 0.24 + 0.19 * pool, 0.14 + 0.16 * pool)
    } else if (chapter === 2) {
      const shop = 0.5 + 0.5 * Math.sin(z * 0.44 + x * 0.31 + side)
      tint.setRGB(0.7 + 0.15 * shop, 0.84, 0.94 - 0.19 * shop)
      rim.setRGB(0.71 + 0.52 * shop, 0.97, 1.12 - 0.48 * shop)
    } else if (chapter === 3) {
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
  const weather = !range && (chapter === 1 || chapter === 3) ? rain(scene, chapter === 3) : () => {}
  const fx = effects(scene, camera, chapter)
  const drones: Record<(typeof droneTypes)[number], ReturnType<typeof createDrone>[]> = {
    scout: [],
    heavy: [],
    interceptor: [],
    sniper: [],
  }
  const bombs = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.093, 1),
    new T.MeshBasicMaterial({ color: 0xffb13a }),
    6,
  )
  bombs.frustumCulled = false
  scene.add(bombs)
  const translation = new T.Matrix4()
  let width = 1,
    height = 1
  function resize(w: number, h: number, low: boolean) {
    width = w
    height = h
    const scale = Math.min(devicePixelRatio, low ? 1 : 1.5, Math.sqrt((low ? 980000 : 2400000) / (w * h)))
    renderer.setSize(Math.floor(w * scale), Math.floor(h * scale), false)
    optics.resize(canvas.width, canvas.height, low)
    camera.aspect = w / h
    station?.setReflections(!low)
    environment?.setReflections?.(!low)
  }
  function render(m: Mission, dt: number, swayX: number, swayY: number, intro = 1) {
    const smooth = T.MathUtils.smoothstep
    const stationBeat = intro * openings[1].length
    const grid =
      chapter === 1 ? Math.min(1, stationBeat < 1 ? stationBeat * 0.2 : 0.2 + (stationBeat - 1) * 0.53) : intro
    const dark = chapter !== 1 ? 0 : smooth(grid, 0.21, 0.39) * (1 - smooth(grid, 0.5, 0.66))
    const now = m.time + intro * introSeconds(chapter)
    const settle = reduceMotion ? 0 : 1 - smooth(intro, 0.68, 1)
    const roll = reduceMotion ? 0 : Math.sin(m.foot) * m.move * 0.006 * (1 - m.aim) + m.slideTime * 0.08
    const tremor = reduceMotion ? 0 : fx.shock * 0.027 + m.kick * 0.005 + m.pain * 0.012
    camera.position.copy(m.player)
    camera.position.z += 1.3 * settle
    camera.rotation.set(
      m.pitch + settle * 0.154 + tremor * Math.sin(now * 87),
      -m.yaw - settle * 0.11,
      roll + tremor * Math.cos(now * 94),
      'YXZ',
    )
    camera.fov = 66 + 5 * m.sprint - (m.weapon === 'pistol' ? 12 : 6) * m.aim + 4 * m.slideTime
    if (m.slash && !reduceMotion) {
      const follow = Math.sin(m.slash * Math.PI)
      if (m.strike === 2) camera.fov -= 2.3 * follow
      else camera.rotation.z += (m.strike === 0 ? 1 : -1) * 0.026 * follow * Math.sin((m.slash - 0.36) * 6)
    }
    if (intro < 1) direct(camera, chapter, intro, reduceMotion)
    if (m.transforming) directCollapse(camera, m, reduceMotion)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const e of m.events) fx.add(e)
    fx.update(m, dt)
    const light = range
      ? 1
      : chapter === 4
        ? 1.08
        : chapter === 3
          ? 0.88
          : (m.power === 2 ? 1 : m.power === 1 ? 0.79 : 0.57) * (1 - 0.75 * dark)
    station?.update(now, dt, m.power, m.train, false, grid, fx.muzzle, m.flash)
    environment?.update(m, dt, camera)
    weather(now)
    props?.update(m, light, fx.muzzle)
    missionProps?.(m, dt)
    survivors?.(m, dt)
    const active = { heavy: 0, scout: 0, interceptor: 0, sniper: 0 }
    for (const e of m.enemies) {
      const type = e.role ?? e.kind
      const pool = drones[type]
      const index = active[type]++
      if (!pool[index]) {
        const model = createDrone(type)
        pool.push(model)
        scene.add(model.root)
      }
      const drone = pool[index]
      drone.root.visible = chapter !== 1 || intro > 0.18 + e.id * 0.03
      drone.root.position.copy(e)
      const bank =
        type === 'interceptor'
          ? -0.31 * Math.cos(3.35 * (m.time + e.id * 4)) * (1 - e.charge)
          : 0.052 * Math.sin(now * 2.1 + e.id)
      drone.root.rotation.set(0, e.yaw, bank + Math.min(1, e.stun * 3) * 0.45, 'YXZ')
      drone.update(m.time + e.id, dt, e.charge, e.flash, e.damage)
    }
    for (const kind of droneTypes)
      for (let j = active[kind]; j < drones[kind].length; j++) drones[kind][j].root.visible = false
    bombs.count = m.bombs.length
    m.bombs.forEach((b, i) => bombs.setMatrixAt(i, translation.makeTranslation(b.p.x, b.p.y, b.p.z)))
    bombs.instanceMatrix.needsUpdate = true
    lightWeapon(m)
    weapon.update({
      weapon: m.weapon,
      parts: m.parts,
      slash: m.slash,
      strike: m.strike,
      empty: !m.ammo,
      tint,
      rim,
      time: now,
      ready: smooth(intro, 0.85, 1) * m.ready,
      light,
      dt,
      aspect: width / height,
      aim: m.aim,
      move: m.move,
      sprint: m.sprint,
      crouch: m.crouch,
      kick: m.kick,
      reload: m.reload,
      flash: m.flash,
      swayX,
      swayY,
      grenade: m.toss,
    })
    optics.draw(
      scene,
      camera,
      now,
      m.weapon === 'rifle' && m.parts.optic === 'standard' ? m.aim : 0,
      m.flash,
      dark * 0.82,
      m,
      fx.blast,
    )
    renderer.clearDepth()
    if (intro > 0.85 && !m.transforming) renderer.render(weapon.scene, weapon.camera)
  }
  // Let the train leave the station, then close the campaign on the sunrise.
  function departure(m: Mission, t: number, dt: number) {
    if (chapter === 4) {
      camera.position.set(-1.65 + t * 0.45, 1.38 + t * 0.35, -32 - t * 1.1)
      camera.fov = 58 - 1.5 * t
      camera.lookAt(-0.5, 1.65, -39 - t * 1.8)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      environment?.update(m, dt, camera)
      fx.clear()
      optics.draw(scene, camera, m.time + t, 0, 0, 0, m)
      return
    }
    const travel = Math.max(t - 1, 0)
    if (!station) return
    station.update(m.time + 4 + t, dt, 2, 1 + (travel * travel * 1.65) / 115, true)
    weather(m.time + 4 + t)
    camera.position.set(6.3 + 0.18 * t, 1.36 + 0.07 * t, -26 - 0.27 * t)
    camera.fov = 60
    camera.rotation.set(0.035, -0.225 - 0.045 * t, 0, 'YXZ')
    camera.updateProjectionMatrix()
    fx.clear()
    optics.draw(scene, camera, m.time + t, 0, 0, 0, m)
  }
  function dispose() {
    optics.dispose()
    station?.dispose()
    environment?.dispose()
    const materials = new Set<T.Material>()
    for (const layer of [scene, weapon.scene])
      layer.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite || o instanceof T.Line || o instanceof T.Points) {
          o.geometry.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
          for (const material of Array.isArray(o.material) ? o.material : [o.material]) materials.add(material)
        }
      })
    for (const mat of materials) {
      for (const field of Object.values(mat)) if (field instanceof T.Texture) field.dispose()
      mat.dispose()
    }
  }
  return { chapter, range, camera, resize, render, dispose, departure, clear: fx.clear }
}
