import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createActor } from './actor'
import { loadHands } from './hand'
import { loadPortrait } from './portrait'
import { createLens, direct, screenCopy } from './lens'
import type { Frame } from './film'
import { articulate, knockMotion } from './performance'
import { dressRoom, slots, spawn, type Point } from './rooms'
import { loadProps } from './props'
import type { Pose, Room, Simulation } from './simulation'

export type Quality = 'auto' | 'high' | 'low'
export async function createStage(canvas: HTMLCanvasElement, room: Room) {
  const [props, wall, portraits, hands] = await Promise.all([
    loadProps(),
    new T.TextureLoader().loadAsync('/games/one-more/plaster.webp'),
    loadPortrait(),
    loadHands(),
  ])
  wall.colorSpace = T.SRGBColorSpace
  wall.wrapS = T.MirroredRepeatWrapping
  wall.anisotropy = 4
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.enabled = true
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  const lens = createLens(renderer)
  const scene = new T.Scene()
  scene.background = new T.Color(0x141712)
  scene.fog = new T.FogExp2(0x35463d, 0.044)
  const studio = new RoomEnvironment()
  const bake = new T.PMREMGenerator(renderer)
  const lightMap = bake.fromScene(studio, 0.035)
  scene.environment = lightMap.texture
  scene.environmentIntensity = 0.094
  studio.dispose()
  bake.dispose()
  const camera = new T.PerspectiveCamera(62, 1, 0.035, 40)
  let playFov = camera.fov
  scene.add(camera)
  const hand = hands.createPlayer()
  camera.add(hand.root)
  const witness = createActor('00', portraits, hands)
  const echoes = { A: createActor('A', portraits, hands), B: createActor('B', portraits, hands) }
  const reaching = { A: 0, B: 0 }
  let glancePitch = -0.115
  scene.add(witness.root, echoes.A.root, echoes.B.root)
  const shadowLight = new T.PointLight(0xfff4d6, 0.22, 1.95)
  camera.add(shadowLight)
  shadowLight.position.set(0.12, 0.18, -0.03)
  let set = dressRoom(room, props, wall)
  scene.add(set.root)
  let width = 0,
    height = 0,
    ratio = 0,
    activeRoom = room,
    press = 0,
    raise = 0,
    clock = 0,
    bob = 0
  let slow = 0,
    adaptive = 1.38
  const pose = spawn(room)
  const temp = new T.Vector3(),
    gaze = new T.Vector3(),
    handDirection = new T.Vector3()
  function reset(next: Room) {
    Object.assign(pose, spawn(next))
    press = 0
    reaching.A = reaching.B = 0
    if (next === activeRoom) return
    set.dispose()
    set = dressRoom(next, props, wall)
    scene.add(set.root)
    activeRoom = next
    width = 0
    raise = 0
  }
  function resize(mode: Quality) {
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1
    const dpr = Math.min(
      window.devicePixelRatio,
      mode === 'low' ? 0.84 : mode === 'high' ? 2 : adaptive,
      Math.sqrt((mode === 'high' ? 4200000 : mode === 'auto' ? 2240000 : 950000) / w / h),
    )
    if (w === width && h === height && dpr === ratio) return
    const shadow = mode !== 'low'
    if (renderer.shadowMap.enabled !== shadow) {
      renderer.shadowMap.enabled = shadow
      scene.traverse((o) => {
        if (o instanceof T.Mesh) for (const m of [o.material].flat()) m.needsUpdate = true
      })
    }
    width = w
    height = h
    ratio = dpr
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    playFov = T.MathUtils.clamp(
      (2 * Math.atan((activeRoom === 4 ? 0.802 : 1.04) / camera.aspect) * 180) / Math.PI,
      activeRoom === 4 ? 49 : 60,
      87,
    )
  }
  function draw(sim: Simulation, dt: number, speed: number, mode: Quality, steady: boolean, film?: Frame) {
    if (activeRoom !== sim.room) reset(sim.room)
    clock += dt
    if (mode === 'auto' && clock > 1 && !film) {
      slow = Math.max(0, slow + (dt > 1 / 29 ? 1 : -0.35))
      if (slow > 23 && adaptive > 0.77) {
        adaptive -= 0.16
        slow = 0
      }
    }
    resize(mode)
    bob += speed * dt * 5.9
    const sway = steady ? 0 : Math.min(speed, 1) * 0.016 * Math.sin(bob) + 0.003 * Math.sin(clock * 1.9)
    camera.position.set(pose.x, (activeRoom === 4 ? 1.308 : 1.574) + sway, pose.z)
    camera.rotation.set(pose.pitch, pose.yaw, 0, 'YXZ')
    const shot = film && direct(camera, film, steady)
    if (!shot && camera.fov !== playFov) {
      camera.fov = playFov
      camera.updateProjectionMatrix()
    }
    shadowLight.intensity = film ? 0.025 : 0.22
    camera.updateMatrixWorld()
    press = T.MathUtils.clamp(press + dt * (sim.held ? 2.6 : -3.4), 0, 1)
    hand.update(press, clock, sim.held, sim.progress)
    // Keep the hand aligned with the contact when looking back at the door.
    // Its projection can leave the field of view while the grip remains held.
    if (sim.held) {
      const contact = set.devices.find((d) => d.id === sim.held)
      if (contact) {
        handDirection.copy(contact.position).applyMatrix4(camera.matrixWorldInverse)
        hand.root.visible = handDirection.z < -0.15 && press > 0.001
        if (hand.root.visible) {
          const offset = (0.53 * hand.root.scale.x) / -handDirection.z
          hand.root.position.x += handDirection.x * offset
          hand.root.position.y += handDirection.y * offset
        }
      }
    }
    if (film) hand.root.visible = false
    for (const slot of slots) {
      const a = echoes[slot],
        e = sim.echo(slot)
      // The live tapes are in the pressure chamber during inspection.
      a.root.visible = !!e && sim.room !== 4 && !film
      if (!e || !a.root.visible) continue
      const target = set.devices.find((d) => d.id === e.held)
      const x = target?.stand.x ?? e.x,
        z = target?.stand.z ?? e.z
      const travel = Math.hypot(x - a.root.position.x, z - a.root.position.z)
      a.root.visible = Math.hypot(x - pose.x, z - pose.z) > 0.46
      a.root.position.set(x, 0, z)
      a.root.rotation.y = target ? Math.PI : e.yaw + Math.PI
      reaching[slot] = T.MathUtils.clamp(reaching[slot] + dt * (target ? 2.7 : -3.1), 0, 1)
      const grip = !!target && ['lever', 'air', 'lock', 'window', 'aisle'].includes(target.id)
      if (target && grip) {
        temp.copy(target.position)
        temp.y -= 0.211 * Math.sin(0.75)
        temp.z += 0.177 + 0.211 * Math.cos(0.75) - 0.34
      }
      a.update({
        time: sim.time,
        speed: travel > 0.36 ? 0 : Math.min(travel / Math.max(0.001, dt), 2.3),
        reach: reaching[slot],
        grip,
        target: grip ? temp : target?.position,
        lookPitch: target ? -0.37 : e.pitch,
      })
    }
    const v = film?.shot.view
    witness.root.visible = sim.room >= 4 && v !== 'empty' && v !== 'next'
    if (witness.root.visible) {
      const inspection = film?.scene === 4 || (sim.room === 4 && sim.count === 2)
      const reveal = (sim.room === 4 && sim.count === 0 && !inspection) || film?.scene === 'stop'
      raise = T.MathUtils.clamp(raise + dt * (reveal || sim.held === 'stop' ? 0.91 : -1.46), 0, 1)
      if (film?.scene === 'intercom' || film?.scene === 'stop') raise = 1
      if (inspection) raise = 0
      const lift = T.MathUtils.smoothstep(raise, 0, 1)
      const x = sim.room === 4 ? 0.345 : 0.31
      witness.root.position.set(x, 0, -2.456 + 0.185 * lift)
      witness.root.scale.set(1.025, 1.018, 1)
      const gazeYaw = Math.atan2((film ? -0.05 : pose.x) - x, pose.z + 2.34)
      const angle = inspection ? -0.59 : 0
      witness.root.rotation.y = T.MathUtils.damp(witness.root.rotation.y, angle, 2, dt)
      const mouth = film?.shot.speaker === '00번' ? articulate(film) : undefined
      const glance = film?.scene === 'intercom' && (v === 'listen' || v === 'hand')
      glancePitch = T.MathUtils.damp(glancePitch, inspection ? -0.26 : glance ? -0.19 : -0.113, 5, dt)
      witness.update({
        time: clock,
        palm: raise,
        reach: sim.room === 5 && sim.doorOpen && !reveal ? 0.94 : 0,
        lookYaw: gazeYaw * 0.82 - witness.root.rotation.y * 0.56,
        lookPitch: glancePitch,
        tension: 0.32 + 0.46 * lift,
        speech: mouth?.open,
        round: mouth?.round,
        knock: film && knockMotion(film, sim.firstCall),
      })
    }
    set.update(sim, clock, dt, steady, screenCopy(film), film?.scene === 4)
    if (shot && mode !== 'low') lens.draw(scene, camera, shot.distance, shot.aperture, steady ? 0 : clock)
    else renderer.render(scene, camera)
  }
  function visible(point: Point) {
    const v = temp.copy(point.position).sub(camera.position)
    camera.getWorldDirection(gaze)
    if (v.dot(gaze) < 0.05) return null
    const d = v.length()
    // The sound booth has a solid west wall.
    if (activeRoom === 2 && point.id === 'receiver' && pose.x < 0.21 && pose.z < 0.1) return null
    v.copy(point.position).project(camera)
    if (Math.abs(v.x) > 0.983 || Math.abs(v.y) > 0.93) return null
    return { x: 0.5 + v.x * 0.5, y: 0.5 - v.y * 0.5, d, aim: Math.hypot(v.x * camera.aspect, v.y) }
  }
  function dispose() {
    set.dispose()
    witness.dispose()
    slots.forEach((s) => echoes[s].dispose())
    hand.dispose()
    hands.dispose()
    portraits.dispose()
    lightMap.dispose()
    wall.dispose()
    props.dispose()
    lens.dispose()
    renderer.dispose()
  }
  return {
    draw,
    pose,
    reset,
    dispose,
    visible,
    path: (p: Pose, d: Point) => set.path(p, d),
    get devices() {
      return set.devices
    },
    move: (p: Pose, dx: number, dz: number) => set.move(p, dx, dz),
  }
}
export type Stage = Awaited<ReturnType<typeof createStage>>
