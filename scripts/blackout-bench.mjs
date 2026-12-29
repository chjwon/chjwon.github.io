// Run a short, repeatable WebGL combat pass without a public server or
// instrumentation in the shipped game. All requests resolve in Playwright.
import assert from 'node:assert/strict'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import ts from 'typescript'

const root = new URL('../', import.meta.url)
const models = 'public/games/seoul-blackout/models/'
const origin = 'https://blackout.test'
const html = `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<style>@font-face{font-family:Anton;src:url(/anton.woff2)}canvas{position:absolute;inset:0;width:100%;height:100%}</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/","three/examples/":"/three/examples/"}}</script>
<canvas></canvas><canvas></canvas>`

const compiled = new Map()
async function moduleSource(path) {
  if (!compiled.has(path)) {
    const code = await readFile(new URL('src/blackout' + path + '.ts', root), 'utf8')
    const { outputText } = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    compiled.set(path, outputText)
  }
  return compiled.get(path)
}

async function serve(route, loaded) {
  const url = new URL(route.request().url())
  const path = url.pathname
  assert.equal(url.origin, origin)
  const file = (name) => route.fulfill({ path: fileURLToPath(new URL(name, root)) })
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: html })
  if (path === '/anton.woff2') return file('node_modules/@fontsource/anton/files/anton-latin-400-normal.woff2')
  if (path === '/games/seoul-blackout/gangnam.webp') return file('public' + path)
  if (path === '/pilot.mjs') return file('scripts/blackout-pilot.mjs')
  if (/^\/three\/[\w/-]+[\w.-]*\.js$/.test(path)) return file('node_modules' + path)
  if (/^\/games\/seoul-blackout\/models\/([a-z0-9-]+\.glb|surfaces\.png)$/.test(path)) {
    loaded.add(path.split('/').at(-1))
    return file('public' + path)
  }
  assert.match(path, /^\/[a-z0-9-]+$/)
  return route.fulfill({ contentType: 'text/javascript', body: await moduleSource(path) })
}

// Deliver the skip and a separate input in the same task. In an embedded
// browser a click fires on release. A held skip must never become a shot.
async function checkSkipInputs() {
  const [{ createGame }, { Mission }, { Soundscape }] = await Promise.all([import('/game'), import('/mission'), import('/audio')])
  const [canvas, overlay] = document.querySelectorAll('canvas')
  canvas.requestPointerLock = undefined
  const game = createGame(canvas, overlay, () => {})
  const tick = Mission.prototype.tick
  const observed = {}
  let reports = 0
  Mission.prototype.tick = function (...args) {
    observed.mission = this
    return tick.apply(this, args)
  }
  // Count the submission of the actual gun report relative to the WebGL
  // commands in this frame. Ambient and interface sounds have their own clocks.
  const gl = canvas.getContext('webgl2')
  let draws = 0
  let drawnAtReport = 0
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const draw = gl[name].bind(gl)
    gl[name] = (...args) => {
      draws++
      return draw(...args)
    }
  }
  Soundscape.prototype.contact = (_, e) => {
    if (e.name === 'rifle') {
      reports++
      drawnAtReport = draws
    }
  }
  const key = (code) => window.dispatchEvent(new KeyboardEvent('keydown', { code }))
  const frame = () => new Promise(requestAnimationFrame)
  const results = []
  for (const button of ['KeyF', 0, 2]) {
    for (const separate of [false, true]) {
      reports = 0
      game.start({ chapter: 1, difficulty: 'standard', muted: true }, false)
      draws = 0
      if (separate) key('Space')
      if (button === 'KeyF') key(button)
      else canvas.dispatchEvent(new MouseEvent('mousedown', { button }))
      if (!separate || button === 2) await frame()
      if (button === 'KeyF') window.dispatchEvent(new KeyboardEvent('keyup', { code: button }))
      else canvas.dispatchEvent(new MouseEvent('mouseup', { button, bubbles: true }))
      await frame()
      const { ammo, aim } = observed.mission
      if (reports && !drawnAtReport) throw Error('Report preceded cold scene submission')
      results.push([ammo, reports, aim > 0])
      game.title()
    }
  }
  // Once a frame of the intro is on screen the same independent skip
  // and trigger must fire once, before the new scene submission.
  game.start({ chapter: 4, difficulty: 'standard', muted: true }, false)
  draws = reports = 0
  while (!draws) await frame()
  if (!canvas.hasAttribute('data-intro')) throw Error('Expected an opening frame')
  draws = 0
  key('Space')
  key('KeyF')
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF' }))
  await frame()
  if (!draws || reports !== 1 || drawnAtReport !== 0 || observed.mission.ammo !== 29)
    throw Error('Missed or late shot after an opening frame')
  game.title()
  // Abandon the next chapter before any frame can take material ownership.
  game.start({ chapter: 2, difficulty: 'standard', muted: true }, false)
  game.title()
  game.dispose()
  if (gl.getError()) throw Error('WebGL error after cancelled transition')
  return results
}

// A player may open the range or select a different chapter before the
// station ever draws. Keep the renderer alive across that exact transition.
async function checkOpening({ low, transition = false, transfer = false }) {
  const [T, { createWorld }, { Mission, controls }] = await Promise.all([import('three'), import('/world'), import('/mission')])
  await document.fonts.load('110px Anton')
  const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true })
  renderer.autoClear = false
  const gl = renderer.getContext()
  const title = createWorld(renderer, 1)
  title.resize(innerWidth, innerHeight, low)
  await title.openingReady
  title.primeOpening()
  const prepared = renderer.info.programs.length
  title.primeOpening()
  const repeated = renderer.info.programs.length
  await title.ready
  const range = !low && !transition
  // The third case starts from a previously drawn, fully shaded station.
  // The range and low quality cases switch before the station ever draws.
  if (transition) {
    title.primeFittings()
    const mission = new Mission('standard', 1)
    for (let i = 1; i <= 12; i++) {
      await new Promise(requestAnimationFrame)
      title.render(mission, 1 / 60, 0, 0, i / 1200)
    }
    // A real first shot should use the rifle and muzzle variants that
    // were already linked in the opening, even with no parallel extension.
    const warmed = new Set(renderer.info.programs)
    const input = controls()
    input.fire = true
    mission.tick(input, 1 / 60)
    // Exercise both pooled casing and EMP geometry before switching.
    if (transfer) mission.bombs.push({ p: { ...mission.player }, v: { x: 1, y: 3, z: -6 }, life: 1.5 })
    title.render(mission, 1 / 60, 0, 0)
    if (mission.ammo !== 29) throw Error('Opening shot did not fire')
    const late = renderer.info.programs.filter((p) => !warmed.has(p) && p.type === 'SpriteMaterial')
    if (late.length) throw Error('First shot linked a sprite after the intro')
  }
  const carry = new Set()
  const kit = title.dispose(range ? undefined : carry, transfer ? 4 : undefined)
  if (transfer !== !!kit) throw Error('Equipment must only pass between campaign scenes')
  if (kit?.flash.visible || kit?.brass.group.children.some((o) => o.visible)) throw Error('Old firing state carried over')
  if (transfer && !kit.scene.getObjectByName('AR08_Body')) throw Error('Cold rifle at the street entrance')
  const pool = kit?.scene.getObjectByName('Thrown EMP')
  if (transfer && (!pool || pool.visible)) throw Error('Thrown EMP was not parked with the weapon')
  // Find the live scope uniform without stubbing Three's material compiler.
  const glass = () => {
    let lens
    kit?.scene.traverse((o) => {
      if (o.material) lens ??= renderer.properties.get(o.material).uniforms?.sceneColor
    })
    return lens?.value
  }
  const oldView = glass()
  const prior = new Map(renderer.info.programs.map((p) => [p, p.usedTimes]))
  let reused = 0
  const chapter = range ? 1 : 4
  const next = createWorld(renderer, chapter, range, kit)
  next.resize(innerWidth, innerHeight, low)
  next.clear()
  await next.ready
  const mission = new Mission('standard', chapter, undefined, range ? 'pistol' : undefined)
  const errors = []
  for (let i = 0; i < 4; i++) {
    await new Promise(requestAnimationFrame)
    if (transfer && i === 1) {
      mission.bombs.push({ p: { ...mission.player }, v: { x: 1, y: 3, z: -6 }, life: 1.5 })
      const input = controls()
      input.fire = true
      mission.tick(input, 1 / 60)
    }
    next.render(mission, 1 / 60, 0, 0)
    if (transfer && i === 1) {
      if (!kit.flash.visible || mission.ammo !== 29) throw Error('Transferred rifle did not fire')
      if (!pool.visible || pool.parent !== kit.brass.group.parent) throw Error('EMP did not move to the new scene')
      // The near-field case leaves the weapon before the world batch takes over at 280 ms.
      mission.events.length = 0
      for (let step = 0; step < 18; step++) mission.tick(controls(), 1 / 60)
    }
    if (transfer && i === 2 && !kit.brass.group.children.some((o) => o.visible))
      throw Error('Missing spent case after transfer')
    if (!i && !range) {
      if (!carry.size) throw Error('No opening materials survived the transition')
      const shared = renderer.info.programs.filter((p) => prior.has(p) && p.usedTimes > prior.get(p))
      for (const m of carry) m.dispose()
      carry.clear()
      reused = shared.filter((p) => renderer.info.programs.includes(p)).length
      // Transferred meshes keep the same materials and reference counts.
      // In the rebuild case the new owner must acquire a previous program.
      if (transition && !transfer && !reused) throw Error('No shared program survived the first frame')
    }
    const error = gl.getError()
    if (error !== gl.NO_ERROR) errors.push(error)
  }
  if (transfer && (!oldView || !glass() || glass() === oldView)) throw Error('Scope still samples the station')
  next.dispose()
  const remaining = { ...renderer.info.memory, programs: renderer.info.programs.length }
  if (remaining.geometries > 9 || remaining.textures > 1 || remaining.programs > 3)
    throw Error('Leaked resources after transition ' + JSON.stringify(remaining))
  renderer.dispose()
  const cleanupError = gl.getError()
  if (cleanupError !== gl.NO_ERROR) errors.push(cleanupError)
  return { destination: range ? 'range' : 'road', prepared, repeated, reused, remaining, errors }
}

// Simulate a late post delivery while the player is facing the two doors.
// Keep one fixed view and render both the proxy and finished hardware.
async function measureDispatch(low) {
  const [T, { createWorld }, { Mission }] = await Promise.all([import('three'), import('/world'), import('/mission')])
  await document.fonts.load('110px Anton')
  const renderer = new T.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true })
  renderer.autoClear = false
  let release
  let requested = false
  const delivery = new Promise((resolve) => {
    release = resolve
  })
  const fetch = window.fetch
  window.fetch = async (path, options) => {
    if (String(path).endsWith('/dispatch.glb')) {
      requested = true
      await delivery
    }
    return fetch(path, options)
  }
  const world = createWorld(renderer, 3)
  world.resize(innerWidth, innerHeight, low)
  await world.openingReady
  const m = new Mission('standard', 3)
  Object.assign(m, { player: { x: 0, y: 1.64, z: -18 }, pitch: Math.atan2(-0.24, 6), time: 41, enemies: [] })
  // Capture the hall once, outside the timed loop. The search after each
  // draw is also excluded from the CPU submission duration.
  const render = renderer.render
  let hall
  renderer.render = function (scene, camera) {
    if (!hall && scene.getObjectByName('ReleaseCabinet')) hall = scene
    render.call(this, scene, camera)
  }
  world.render(m, 0.28, 0, 0)
  renderer.render = render
  if (!hall || hall.getObjectByName('Dispatch')) throw Error('Missing temporary gate')
  // Leave time for unrelated combat and cutscene materials to finish
  // warming. Report the whole frame, including any other work that lands.
  const releaseFrame = 90
  const frames = []
  let first = -1
  for (let i = 0; i < releaseFrame + 150 && (first < 0 || i <= first + 4); i++) {
    const stamp = await new Promise(requestAnimationFrame)
    if (i === releaseFrame) release()
    const programs = new Set(renderer.info.programs)
    const start = performance.now()
    world.render(m, 1 / 60, 0, 0)
    const cpu = performance.now() - start
    frames.push({ stamp, cpu, linked: renderer.info.programs.filter((p) => !programs.has(p)).length })
    if (first < 0 && hall.getObjectByName('Dispatch')) first = i
  }
  window.fetch = fetch
  if (!requested || first <= releaseFrame || !frames[first + 1]) throw Error('Missing or premature transfer post')
  await world.ready
  const leaves = []
  hall.traverse((node) => {
    if (node.name === 'SafetyDoor') leaves.push(node)
  })
  if (leaves.length !== 2 || leaves.some((leaf) => leaf.parent.children[0].visible)) throw Error('Gate swap failed')
  const gl = renderer.getContext()
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error on gate swap')
  world.dispose()
  renderer.dispose()
  const { cpu, stamp, linked } = frames[first]
  return {
    first, linked,
    submitMs: +cpu.toFixed(1),
    nextFrameMs: +(frames[first + 1].stamp - stamp).toFixed(1),
  }
}

// Start at the end of the defence. Hold the simulation step fixed so both
// render paths must reproduce the same six pairs of moving feet, even on a
// machine that misses a display refresh at the gate or the camera cut.
async function measureBoarding(low) {
  const [T, { createWorld }, { Mission }, { createHud }, { outroSeconds }] = await Promise.all([
    import('three'), import('/world'), import('/mission'), import('/hud'), import('/story'),
  ])
  await document.fonts.load('110px Anton')
  const [canvas, overlay] = document.querySelectorAll('canvas')
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.autoClear = false
  const world = createWorld(renderer, 3)
  const hud = createHud(overlay)
  world.resize(innerWidth, innerHeight, low)
  hud.resize(innerWidth, innerHeight)
  await world.ready
  const m = new Mission('standard', 3)
  Object.assign(m, { player: { x: 0, y: 1.64, z: 3 }, time: 48, wave: 3, freedom: 1, enemies: [] })
  const hz = 60
  const frame = 1 / hz
  const cut = 8 * hz
  const boardingAngles = [cut, ...[4, 5.25, 6.89].map(t => cut + Math.ceil(t * hz) - 1)]
  const gaze = new T.Vector3()
  const duration = cut + outroSeconds(3) * hz
  const surfaces = { boot: 0, shoe: 0, ramp: 0 }
  const events = []
  const timings = []
  const first = []
  let prev
  for (let i = -hz; i <= duration; i++) {
    const now = await new Promise(requestAnimationFrame)
    if (i > 0) timings[i - 1].interval = now - prev
    prev = now
    if (i === duration) break
    if (i === 0) m.freedom = 2
    const programs = renderer.info.programs.length
    const start = performance.now()
    if (i < cut) {
      m.time += frame
      m.player.z = 3 - Math.max(0, i / hz - 1.05) * 3.72
      world.render(m, frame, 0, 0)
      hud.render(m, world.camera, true, false, false)
    } else {
      m.status = 'won'
      const progress = (i - cut + 1) / (duration - cut)
      world.departure(m, progress, frame)
      hud.intro(progress, true, false, 3, true)
      const reversed = (i >= boardingAngles[2] && i < boardingAngles[3])
      if ((world.camera.getWorldDirection(gaze).z > 0) !== reversed)
        throw Error('Unexpected angle during boarding at frame ' + i)
    }
    const cpu = performance.now() - start
    for (const step of world.steps) {
      if (i < 0) throw Error('Footfall before release')
      surfaces[step.surface]++
      events.push([i, step.surface])
    }
    if (i < 0) continue
    const linked = renderer.info.programs.length - programs
    timings.push({ cpu, interval: 0 })
    if (i === 0 || boardingAngles.includes(i) || linked > 0) first.push({ i, linked })
  }
  if (!renderer.info.programs.some((p) => p.cacheKey.includes('loading-panel'))) throw Error('Missing care cabin')
  const gl = renderer.getContext()
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error boarding 07')
  world.dispose()
  renderer.dispose()
  const tenth = (x) => +x.toFixed(1)
  const p95 = (xs) => tenth(xs.sort((a, b) => a - b)[Math.floor(xs.length * 0.95)])
  const intervals = timings.map((t) => t.interval)
  return {
    events, surfaces, samples: duration,
    p95: p95(intervals), worst: tenth(Math.max(...intervals)), over25: intervals.filter((ms) => ms > 25).length,
    cpuP95: p95(timings.map((t) => t.cpu)),
    first: first.map(({ i, linked }) => ({
      frame: i, linked, submitMs: tenth(timings[i].cpu), nextFrameMs: tenth(timings[i].interval),
    })),
  }
}

// Sample the same rig and animation as the game in a stationary bus.
// Blender converts local offsets and rotations to its bone axes on import.
async function sampleWindowPose() {
  const T = await import('three')
  const { coachPassenger } = await import('/coach-passenger')
  const { windowCut, paneTouch, crossingSeconds } = await import('/story')
  const { directDeparture } = await import('/director')
  const bus = new T.Group(), detail = new T.Group()
  bus.add(detail)
  const camera = new T.PerspectiveCamera(32, 16 / 9, 0.1, 120)
  bus.position.z = -44
  const passenger = coachPassenger(detail, null)
  await passenger.ready
  const { bones, boneInverses } = detail.getObjectByName('Jeongho07').skeleton
  const rest = new Map(bones.map((bone, i) => [
    bone, new T.Vector3().setFromMatrixPosition(boneInverses[i].clone().invert()),
  ]))
  const fps = 30, frames = []
  const round = (value) => Math.round(value * 1e6) * 1e-6
  // Keep the short closure of the eyelids. Half-rate sampling can
  // miss it. The eyes follow the moving camera up to the hard cut.
  for (let i = 0; i < windowCut * fps; i++) {
    directDeparture(camera, 4, i / (fps * crossingSeconds), false, true)
    passenger.update(camera, i / fps, i / fps, 0, true)
    bus.updateMatrixWorld(true)
    const pose = {}
    for (const bone of bones) {
      const offset = bone.position.clone().sub(rest.get(bone))
      if (rest.has(bone.parent)) offset.add(rest.get(bone.parent))
      const p = offset.toArray().map(round)
      const q = bone.quaternion.toArray().map(round)
      const s = bone.scale.toArray().map(round)
      const delta = {}
      if (p.some(Boolean)) delta.p = p
      if (q.slice(0, 3).some(Boolean)) delta.q = q
      if (s.some((v) => v !== 1)) delta.s = s
      if (Object.keys(delta).length) pose[bone.name] = delta
    }
    frames.push({ i, pose })
  }
  const marks = [['Palm', 2.5], ['Touch', paneTouch], ['Blink', 4.13], ['Nod', 4.88], ['Release', 5.31]]
  return { fps, frames, markers: marks.map(([name, t]) => ({ name, i: Math.round(t * fps) })) }
}

// Stay behind the coach before the cut to expose models that have never
// been drawn. Sample the first close-up, glove, contact and departure.
async function measureWindow(low) {
  const [T, { createWorld }, { Mission }, { createHud }, { outroSeconds, paneTouch, windowCut }] = await Promise.all([
    import('three'), import('/world'), import('/mission'), import('/hud'), import('/story'),
  ])
  await document.fonts.load('110px Anton')
  const [canvas, overlay] = document.querySelectorAll('canvas')
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  renderer.autoClear = false
  const world = createWorld(renderer, 4)
  const hud = createHud(overlay)
  world.resize(innerWidth, innerHeight, low)
  world.setReducedFlashes(low)
  hud.resize(innerWidth, innerHeight)
  await world.ready
  const m = new Mission('standard', 4)
  // The player has already visited the gate controls before reaching
  // the tail of the coach. Draw the switch, but keep the window hidden.
  Object.assign(m, { time: 61, wave: 4, busZ: -44, boots: true, gateOpen: true, gateStart: 32, enemies: [] })
  m.player = { x: 9.6, y: 6.29, z: 14.8 }
  world.render(m, 1 / 60, 0, 0)
  m.player = { x: 0, y: 1.64, z: -37 }
  const hz = 60
  const samples = hz * outroSeconds(4)
  const beats = new Set([1, Math.ceil(2.36 * hz), Math.ceil(paneTouch * hz), Math.ceil(windowCut * hz)])
  const cuts = []
  const intervals = []
  const costs = []
  let prev
  for (let i = -hz; i <= samples; i++) {
    const stamp = await new Promise(requestAnimationFrame)
    if (i > 0) intervals.push(stamp - prev)
    prev = stamp
    if (i === samples) break
    if (i < 0) {
      m.time += 1 / hz
      world.render(m, 1 / hz, 0, 0)
      hud.render(m, world.camera, true, false, false)
      continue
    }
    m.status = 'won'
    const p = (i + 1) / samples
    const before = renderer.info.programs.length
    const start = performance.now()
    world.departure(m, p, 1 / hz)
    hud.intro(p, true, false, 4, true, false, world.windowShot())
    costs.push(performance.now() - start)
    if (!world.windowShot() || !world.touchingGlass()) throw Error('Window shot lost its passenger or glove')
    const linked = renderer.info.programs.length - before
    if (beats.has(i + 1) || linked) cuts.push({ i, linked })
  }
  for (const tag of ['dongho-glass-escort-passenger07', 'convoy07-Cabin', 'wet-07']) {
    if (!renderer.info.programs.some((p) => p.cacheKey.includes(tag))) throw Error('Window shader missing ' + tag)
  }
  world.dispose()
  const { geometries, textures } = renderer.info.memory
  const gl = renderer.getContext()
  renderer.dispose()
  if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error leaving 07')
  const tenth = (x) => +x.toFixed(1)
  const p95 = (xs) => tenth([...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.95)])
  return {
    samples, geometries, textures, p95: p95(intervals), worst: tenth(Math.max(...intervals)),
    cpuP95: p95(costs), over25: intervals.filter((ms) => ms > 25).length,
    cuts: cuts.map(({ i, linked }) => ({
      frame: i + 1, linked, submitMs: tenth(costs[i]), nextFrameMs: tenth(intervals[i]),
    })),
  }
}

// Evaluated in a new, isolated document for each scene and quality setting.
async function measure({ chapter, low, collapse, breach, repair, salvo, trace, profileGpu, pipelineSeed }) {
  let seed = 815
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  const [three, game, { createWorld }, { createHud }, { createPilot }] = await Promise.all([
    import('three'),
    import('/mission'),
    import('/world'),
    import('/hud'),
    import('/pilot.mjs'),
  ])
  await document.fonts.load('110px Anton')
  const [canvas, overlay] = document.querySelectorAll('canvas')
  const renderer = new three.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.autoClear = renderer.info.autoReset = false
  // Optional CPU attribution. Timing each draw perturbs the render loop,
  // so never enable this for the normal frame-rate comparison.
  let at = -1
  const draws = []
  if (trace) {
    const drawMesh = renderer.renderBufferDirect.bind(renderer)
    renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
      const start = performance.now()
      drawMesh(camera, scene, geometry, material, object, group)
      const ms = performance.now() - start
      if (ms >= 2 && at >= 0) {
        draws.push({
          frame: at,
          ms: Math.round(ms * 10) / 10,
          mesh: object.name || object.parent?.name || object.type,
          finish: material.name || material.type,
          vertices: geometry.attributes.position?.count,
        })
      }
    }
  }
  const gl = renderer.getContext()
  const debug = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  // Exercise first-use stalls without deleting the user's browser or
  // driver caches. Fragment coordinates are nonnegative, so this adds
  // zero to the red channel. A driver may still optimise it out.
  let variants = 0
  if (pipelineSeed) {
    const submit = gl.shaderSource.bind(gl)
    gl.shaderSource = (shader, code) => {
      if (code.includes('#define gl_FragColor pc_fragColor') && /void\s+main\s*\(/.test(code)) {
        code = code.replace(/void\s+main\s*\(/, 'void normalMain(') +
          '\nvoid main(){normalMain();pc_fragColor.r+=min(0.,gl_FragCoord.x+' + pipelineSeed + '.);}\n'
        variants++
      }
      submit(shader, code)
    }
  }
  const hud = createHud(overlay)
  const world = createWorld(renderer, chapter)
  world.resize(innerWidth, innerHeight, low)
  hud.resize(innerWidth, innerHeight)
  await world.ready

  seed = repair ? 45977 : 815
  const m = new game.Mission('standard', chapter)
  const { follow, reachCollapse } = createPilot(game)
  const keys = game.controls()
  const { x, z } = m.player
  const dt = 1 / 60
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
  function draw() {
    renderer.info.reset()
    world.render(m, dt, 0, 0)
    hud.render(m, world.camera, true, false, false)
    m.events.length = 0
  }
  // Keep first use visible in the report. Otherwise shifting work out of
  // combat and into scene setup could look like a free improvement.
  let firstDraw = 0
  for (let i = 0; i < 12; i++) {
    await frame()
    const start = performance.now()
    draw()
    if (!i) firstDraw = performance.now() - start
  }
  if (collapse) {
    reachCollapse(m, true)
    if (m.collapseAge !== 0 || !m.transforming || m.rebootPylon !== 1) throw Error('Missed the 33% hit')
    // Discard the headless approach's particles before drawing the first cut.
    m.events.length = 0
    draw()
  }
  // Optional later encounter. Spawn the whole ambush, keeping one real
  // carrier in view to isolate the cost of its first launch and breakup.
  let carrier
  const signals = []
  if (breach) {
    const bus = chapter === 4
    Object.assign(m, {
      player: bus ? game.point(3.87, 1.64, -1.16) : game.point(3.4, 1.64, 6.2),
      enemies: [], nextWave: 0, time: 17.3, gateOpen: bus, boots: bus, freedom: 1,
      wave: bus ? 2 : 1, serial: bus ? 8 : 6, busZ: 2,
    })
    m.busBox.z1 = -1.5
    m.busBox.z2 = 5.5
    if (bus) m.weapon = m.selected = 'knife'
    m.tick(keys, dt / 2)
    carrier = m.enemies.find(e => e.carrier)
    if (!carrier) throw Error('Missing carrier')
    m.enemies = [carrier]
  }
  function defend() {
    const pod = m.pods[0]
    if (!m.disarmed) {
      const focus = pod ?? game.mountedPod(carrier)
      const dx = focus.x - m.player.x
      const dz = focus.z - m.player.z
      m.yaw = Math.atan2(dx, -dz)
      m.pitch = Math.atan2(focus.y - m.player.y, Math.hypot(dx, dz))
    }
    keys.fire = !!pod && pod.age > pod.flight + 0.75 && !m.slash
    m.tick(keys, dt / 2)
  }
  // Trigger the actual 66% phase change, tracking two different rounds
  // through the glass. The other three are allowed to strike the deck.
  if (salvo) {
    m.player = game.point(0, 1.64, -6)
    m.power = 2
    m.hurt(m.boss, m.boss.maxHp, true)
    m.enemies = []
    m.nextPulse = Infinity
    m.events.length = 0
    keys.aim = true
  }
  function intercept() {
    const round = m.missiles[0]
    keys.fire = false
    if (round && m.interceptions < 2) {
      const focus = game.missileAt(round, Math.max(0, round.progress))
      const dx = focus.x - m.player.x, dz = focus.z - m.player.z
      m.yaw = Math.atan2(dx, -dz)
      m.pitch = Math.atan2(focus.y - m.player.y, Math.hypot(dx, dz))
      keys.fire = round.progress >= 0.58
    }
    m.tick(keys, dt / 2)
  }
  // Walk from the normal spawn and turn to the passenger window. Leave
  // every drone active and use a kit 200 ms after each of the first two hits.
  // The next shot should interrupt the first response, but not the second.
  let replied = false
  function approachCoach() {
    keys.forward = m.time < 2.1 ? 1 : 0
    keys.right = keys.forward * -0.045
    m.yaw = -Math.PI / 2 * Math.min(1, Math.max(0, (m.time - 2.1) / 0.7))
    keys.interact = m.repairs > 1 && m.nearby === 'repair' && m.time - m.lastCoachHit.at >= 0.2
    m.tick(keys, dt / 2)
  }
  const obstacles = m.obstacles.length
  // Keep rendering after control returns. The first surge, its travelling
  // wave and the first barrage reticle each use different GPU programs.
  const samples = repair ? 420 : salvo ? 264 : breach ? 360 : collapse ? 391 : 180
  // Never poll the GPU in the combat loop. Defer reads until after the
  // last interval and discard the entire trace if the clock reset.
  const timer = profileGpu && gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const queries = []
  if (timer) {
    gl.getParameter(timer.GPU_DISJOINT_EXT)
    for (let i = 0; i < samples; i++) queries.push(gl.createQuery())
  }
  let reinforcements = -1, surge = -1, travelling = -1, barrage = -1
  const intervals = [],
    submit = []
  let calls = 0,
    triangles = 0,
    impacts = 0
  let firstKill = -1, firstAlarm = -1, firstZoom = -1
  const slowFrames = []
  let previous = await frame()
  for (let i = 0; i < samples; i++) {
    at = i
    const start = performance.now()
    for (let j = 0; j < 2; j++) {
      if (collapse) m.tick(keys, dt / 2)
      else if (repair) approachCoach()
      else if (breach) defend()
      else if (salvo) intercept()
      else follow(m, x + 1.4, z - 13, true, dt / 2)
    }
    for (const e of m.events) {
      if (salvo && e.type === 'burst' && (e.airburst || e.size === 2.05))
        signals.push({ name: e.airburst ? 'intercept' : 'impact', frame: i })
      if (repair && e.type === 'sound' && (e.name === 'coachHit' || e.name === 'coachPatch')) {
        signals.push({ name: e.name, frame: i, hp: m.busHP, marks: m.coachImpacts.length })
      }
      if (breach && e.type === 'sound' && e.name.startsWith('pod')) signals.push({ name: e.name, frame: i })
      if (e.type === 'burst' && e.size === 3.2) impacts++
      if (e.type === 'sound' && e.name === 'alarm' && firstAlarm < 0) firstAlarm = i
    }
    if (repair && !replied && hud.dialogue(m)?.line[0] === 'dad') {
      replied = true
      signals.push({ name: 'dad', frame: i, elapsed: tenth(1000 * (m.time - m.repairAt)) })
    }
    if (firstZoom < 0 && !low && m.weapon === 'rifle' && m.parts.optic === 'standard' && m.aim > 0.8) firstZoom = i
    if (timer) gl.beginQuery(timer.TIME_ELAPSED_EXT, queries[i])
    draw()
    if (timer) gl.endQuery(timer.TIME_ELAPSED_EXT)
    submit.push(performance.now() - start)
    if (!collapse && firstKill < 0 && m.frags > 0) firstKill = i
    if (chapter === 1 && reinforcements < 0 && m.enemies.some(e => e.kind === 'heavy')) reinforcements = i
    if (collapse) {
      if (surge < 0 && m.waveCharge > 0) surge = i
      if (travelling < 0 && m.waveZ !== null) travelling = i
      if (barrage < 0 && m.boss?.target) barrage = i
    }
    const stats = renderer.info.render
    if (!stats.triangles || !stats.calls) throw Error('No rendered geometry')
    calls = Math.max(calls, stats.calls)
    triangles = Math.max(triangles, stats.triangles)
    const next = await frame()
    intervals.push(next - previous)
    if (next - previous > 25 || submit[i] > 16.67) {
      slowFrames.push({ frame: i, interval: tenth(next - previous), cpu: tenth(submit[i]) })
    }
    previous = next
  }
  if (m.status !== 'playing' || gl.isContextLost() || gl.getError()) throw Error('Mission or WebGL failure')
  if (collapse) {
    if (m.transforming || impacts !== 5 || m.obstacles.length !== obstacles + 5)
      throw Error('Incomplete bridge collapse')
    if (surge < 0 || travelling <= surge || barrage <= travelling) throw Error('Missing post-collapse attack')
  } else if (breach) {
    if (m.disarmed !== 1 || m.hostageHP !== 100 || m.busHP !== 100 ||
        signals.map(e => e.name).join() !== 'podLaunch,podClamp,podTick,podBreak')
      throw Error('Incomplete breach encounter ' + JSON.stringify(signals))
  } else if (salvo) {
    if (m.shots !== 2 || m.interceptions !== 2 || m.missiles.length ||
        signals.map(e => e.name).join() !== 'intercept,intercept,impact,impact,impact')
      throw Error('Incomplete missile encounter ' + JSON.stringify({ shots: m.shots, signals }))
  } else if (repair) {
    const [hit, patch, next, second, speech, last] = signals
    if (signals.map(e => e.name).join() !== 'coachHit,coachPatch,coachHit,coachPatch,dad,coachHit' ||
        next.frame - patch.frame >= 0.52 / dt ||
        hit.hp !== 96 || hit.marks !== 1 || patch.hp !== 100 || patch.marks ||
        next.hp !== 96 || next.marks !== 1 || second.hp !== 100 || second.marks ||
        speech.elapsed < 520 || speech.elapsed > 540 || last.hp !== 96 || last.marks !== 1 || m.repairs !== 1)
      throw Error('Unexpected coach damage, patch or reaction ' + JSON.stringify(signals))
  } else if (!m.hits || !m.frags || z - m.player.z < 4) throw Error('No moving firefight')
  function tenth(n) {
    return Math.round(n * 10) / 10
  }
  function marker(frame) {
    if (frame < 0) throw Error('Missing combat marker')
    return { frame, cpu: tenth(submit[frame]), interval: tenth(intervals[frame]) }
  }
  const p95 = (values) => tenth([...values].sort((a, b) => a - b)[Math.ceil(0.95 * samples) - 1])
  const fps = tenth((1000 * samples) / intervals.reduce((a, b) => a + b))
  const size = [gl.drawingBufferWidth, gl.drawingBufferHeight]
  let gpuTime = null
  if (timer) {
    const ready = () => gl.getQueryParameter(queries.at(-1), gl.QUERY_RESULT_AVAILABLE)
    for (let i = 0; i < 10 && !ready(); i++) await frame()
    if (ready() && !gl.getParameter(timer.GPU_DISJOINT_EXT)) {
      const ms = queries.map((q) => tenth(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6))
      gpuTime = { p95: p95(ms), worst: Math.max(...ms), firstAlarm, ms }
    }
    for (const q of queries) gl.deleteQuery(q)
  }
  world.dispose()
  renderer.dispose()
  return {
    gpu,
    ...(profileGpu ? { gpuTime } : {}),
    size,
    fps,
    samples,
    firstDrawCPU: tenth(firstDraw),
    ...(pipelineSeed ? { pipelineSeed, variants } : {}),
    // RAF stalls from queued driver work can arrive several frames after aiming.
    ...(firstZoom < 0 ? {} : { zoom: { ...marker(firstZoom), nextEightMs: intervals.slice(firstZoom, firstZoom + 8).map(tenth) } }),
    ...(chapter === 1 ? { reinforcements: marker(reinforcements) } : {}),
    ...(collapse ? { surge: marker(surge), travelling: marker(travelling), barrage: marker(barrage) } : {}),
    firstAlarmCPU: firstAlarm < 0 ? null : tenth(submit[firstAlarm]),
    // Include the first recoil and camera turn, which can expose new materials.
    firstKillCPU: firstKill < 0 ? null : tenth(Math.max(...submit.slice(firstKill, firstKill + 3))),
    p95: p95(intervals),
    worst: tenth(Math.max(...intervals)),
    cpuP95: p95(submit),
    cpuWorst: tenth(Math.max(...submit)),
    over25: intervals.filter((ms) => ms > 25).length,
    slowFrames: slowFrames.slice(0, 12),
    ...(trace ? { slowDraws: draws.sort((a, b) => b.ms - a.ms).slice(0, 12) } : {}),
    calls,
    triangles,
    ...(breach || repair || salvo ? {
      signalCPU: signals.map(({ name, frame }) => ({
        name, frame, ms: tenth(Math.max(...submit.slice(frame, frame + 3))),
      })),
    } : {}),
    events: breach || repair || salvo ? { signals, score: m.score } : collapse ? { impacts } : { shots: m.shots, hits: m.hits, kills: m.frags },
  }
}

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const loaded = new Set()
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    reducedMotion: 'no-preference',
    locale: 'ko-KR',
  })
  const errors = []
  // A failed model promise or a lost requestAnimationFrame must not leave
  // an unattended benchmark running indefinitely.
  const timeout = setTimeout(() => {
    console.error('Browser benchmark exceeded five minutes')
    process.exitCode = 1
    void browser.close()
  }, 300_000)
  timeout.unref()
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => errors.push(r.url()))
  page.on('console', (m) => {
    if (m.type() === 'error' || /Could not load |INVALID_/.test(m.text())) errors.push(m.text())
  })
  await page.route('**/*', (route) =>
    serve(route, loaded).catch((e) => {
      errors.push(e.message)
      return route.abort()
    }),
  )
  const dispatch = process.env.BLACKOUT_DISPATCH === '1'
  const boarding = process.env.BLACKOUT_BOARDING === '1'
  const salvo = process.env.BLACKOUT_SALVO === '1'
  const opening = process.env.BLACKOUT_OPENING === '1'
  const pane = process.env.BLACKOUT_WINDOW === '1'
  const repair = process.env.BLACKOUT_REPAIR === '1'
  const seed = Number(process.env.BLACKOUT_PIPELINE_SEED ?? 0)
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 1_000_000)
  const breach = process.env.BLACKOUT_BREACH === '1'
  const single = { repair, window: pane, opening, salvo, boarding, dispatch }
  const selected = Object.keys(single).filter((key) => single[key])
  assert.ok(selected.length + Number(breach) + Number(seed > 0) <= 1, 'Select one benchmark at a time')
  const stages = selected.length ? selected : [1, 2, 3, 4, 5]
  if (!selected.length && !seed) stages.push('collapse')
  if (breach) stages.push('hall', 'coach')
  for (const stage of stages) {
    let baseline
    for (const low of seed ? [false] : [false, true]) {
      await page.goto(origin)
      if (stage === 'window') {
        const stats = await page.evaluate(measureWindow, low)
        assert.equal(stats.cuts.find((cut) => cut.frame === 1)?.linked, 0, 'Passenger was not primed')
        assert.equal(stats.cuts.find((cut) => cut.frame === 142)?.linked, 0, 'Glove was not primed')
        assert.deepEqual(errors, [])
        console.log(JSON.stringify({ chrome: browser.version(), stage, low, ...stats }))
        continue
      }
      if (stage === 'opening') {
        const stats = await page.evaluate(checkOpening, { low })
        assert.ok(stats.prepared > 0)
        assert.equal(stats.repeated, stats.prepared)
        assert.deepEqual(stats.errors, [])
        assert.deepEqual(errors, [])
        console.log(JSON.stringify({ chrome: browser.version(), stage, low, ...stats }))
        continue
      }
      if (stage === 'boarding') {
        const { events, ...stats } = await page.evaluate(measureBoarding, low)
        assert.deepEqual(errors, [])
        assert.deepEqual(stats.surfaces, { boot: 103, shoe: 40, ramp: 12 })
        for (const frame of [480, 719, 794, 893]) {
          const cut = stats.first.find(sample => sample.frame === frame)
          assert.equal(cut?.linked, 0, 'New shaders at boarding frame ' + frame)
        }
        if (low) assert.deepEqual(events, baseline)
        baseline = events
        console.log(JSON.stringify({ chrome: browser.version(), stage, low, ...stats }))
        continue
      }
      if (stage === 'dispatch') {
        const stats = await page.evaluate(measureDispatch, low)
        assert.deepEqual(errors, [])
        console.log(JSON.stringify({ chrome: browser.version(), stage, low, ...stats }))
        continue
      }
      const collapse = stage === 'collapse'
      const stats = await page.evaluate(measure, {
        salvo, repair,
        pipelineSeed: seed ? 10 * seed + stage : 0,
        chapter: collapse || salvo ? 5 : stage === 'hall' ? 3 : stage === 'coach' || repair ? 4 : stage,
        breach: stage === 'hall' || stage === 'coach',
        low,
        collapse,
        trace: process.env.BLACKOUT_TRACE === '1',
        profileGpu: process.env.BLACKOUT_GPU === '1',
      })
      assert.deepEqual(errors, [])
      if (seed) assert.ok(stats.variants > 0 && stats.zoom?.nextEightMs.length === 8)
      if (low) assert.deepEqual(stats.events, baseline)
      baseline = stats.events
      console.log(JSON.stringify({ chrome: browser.version(), stage, low, ...stats }))
    }
  }
  if (opening) {
    await page.goto(origin)
    const swap = await page.evaluate(checkOpening, { low: false, transition: true })
    assert.deepEqual(swap.errors, [])
    console.log(JSON.stringify({ chrome: browser.version(), stage: 'transition', low: false, ...swap }))
    await page.goto(origin)
    const retained = await page.evaluate(checkOpening, { low: false, transition: true, transfer: true })
    assert.deepEqual(retained.errors, [])
    console.log(JSON.stringify({ chrome: browser.version(), stage: 'equipment', low: false, ...retained }))
    await page.goto(origin)
    const still = [30, 0, false], shot = [29, 1, false], aim = [30, 0, true]
    assert.deepEqual(await page.evaluate(checkSkipInputs), [still, shot, still, shot, still, aim])
    assert.deepEqual(errors, [])
  }
  if (pane && process.env.BLACKOUT_POSE) {
    await page.goto(origin)
    const clip = await page.evaluate(sampleWindowPose)
    assert.deepEqual(errors, [])
    assert.ok(clip.frames.some(({ pose }) => pose.IndexTip?.q))
    const at = name => clip.frames[clip.markers.find(mark => mark.name === name).i].pose
    assert.ok(at('Blink').Eyes.s[1] < 0.001)
    assert.ok(at('Nod').Eyes.s[1] > 0.7)
    assert.ok(at('Release').Head.q[0] < at('Nod').Head.q[0] - 0.03)
    await writeFile(process.env.BLACKOUT_POSE, JSON.stringify(clip) + '\n', { flag: 'wx' })
  }
  clearTimeout(timeout)
  if (seed) assert.ok(['patrol.glb', 'specialists.glb', 'wreckage.glb'].every((name) => loaded.has(name)))
  else if (repair) assert.ok(['civilians.glb', 'rescue07.glb', 'coach-damage.glb'].every((name) => loaded.has(name)))
  else if (pane) assert.ok(['civilians.glb', 'rescue07.glb', 'promise.glb'].every((name) => loaded.has(name)))
  else if (opening) assert.ok(loaded.has('metro.glb') && loaded.has('rescue07.glb'))
  else if (salvo) assert.ok(loaded.has('salvo.glb'))
  else if (boarding) assert.ok(loaded.has('boarding.glb'))
  else if (dispatch) assert.ok(loaded.has('dispatch.glb'))
  else {
    const files = await readdir(new URL(models, root))
    assert.deepEqual([...loaded].sort(), files.filter((f) => /\.glb$|^surfaces\.png$/.test(f)).sort())
  }
} finally {
  await browser.close()
}
