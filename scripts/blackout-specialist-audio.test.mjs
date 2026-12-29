import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

// Keep the live targeting rules and expose the two internal loop builders
// here so their automation can be tested independently of a speaker.
async function source(name, dependency = '') {
  let code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  if (name === 'audio') code += '\nexport { traffic, proximity }'
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const js = outputText.replace(/from (['"])\.\/mission\1/g, 'from ' + JSON.stringify(dependency))
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}

const mission = await source('mission')
const { Mission, specialistMotorCenter } = await import(mission)
const { Soundscape, traffic, proximity } = await import(await source('audio', mission))

const roles = ['sniper', 'interceptor']
function scene(role, difficulty = 'standard') {
  const m = new Mission(difficulty, 1)
  m.enemies = []
  m.events = []
  m.sample = () => 0.5
  m.spawn(role === 'sniper' ? 5 : -4, m.player.z - (role === 'sniper' ? 16 : 3), false)
  const e = m.enemies[0]
  e.role = role
  e.cooldown = 0
  const sound = new Soundscape()
  sound.mix = { traffic: { update() {}, silence() {} } }
  const heard = []
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) =>
    heard.push({ name, pan, distance, blocked, forward, charge: e.charge, ...detail })
  function listen() {
    sound.flight(m)
    for (const v of m.events) if (v.type === 'sound') sound.contact(m, v)
    m.events.length = 0
  }
  return { m, e, sound, heard, listen }
}

test('the dive and the rangefinder each announce one physical crossing on a live lock', () => {
  for (const role of roles) for (const difficulty of ['recruit', 'standard', 'veteran']) {
    for (const hz of [30, 60, 144]) {
      const { m, e, heard, listen } = scene(role, difficulty)
      const steps = Math.ceil(100 / hz)
      const dt = 1 / (steps * hz)
      for (let frame = 0; !e.flash && frame < hz * 4; frame++) {
        for (let i = 0; i < steps; i++) {
          m.time += dt
          m.drones(dt)
        }
        listen()
        listen()
      }
      const sniper = role === 'sniper'
      assert.deepEqual(heard.map(h => h.name), ['lock', sniper ? 'focusRing' : 'brakeFold', 'laser', 'pain'])
      const threshold = sniper ? 0.63 : 0.48
      assert(heard[1].charge >= threshold && heard[1].charge < threshold + 1 / (hz * m.windup(e)))
      for (const h of heard.slice(0, 3)) {
        assert(!h.blocked && (sniper ? h.pan > 0 : h.pan < 0))
        assert.equal(h.variant, role)
      }
      assert(sniper ? heard[1].distance > 16 : heard[2].distance < 1.4)
    }
  }
})

test('a cancelled, dodged or preempted attack never replays a catch, even after unmute', () => {
  for (const role of roles) for (const why of ['crew', 'coach', 'dodge', 'stun', 'cover', 'skip', 'mute', 'lost', 'earlier']) {
    const { m, e, sound, heard, listen } = scene(role)
    e.target = { ...m.player }
    e.charge = 0.01
    e.attacksHostages = why === 'crew'
    e.attacksBus = why === 'coach'
    m.events.push({ type: 'sound', name: 'warn', at: e })
    listen()
    if (why === 'dodge') m.player.x += 2
    if (why === 'cover') m.canSee = () => false
    if (why === 'stun') e.stun = 1
    if (why === 'mute') sound.mute(true)
    if (why === 'lost') e.target = null
    if (why === 'earlier') {
      m.spawn(1, 30, false)
      m.enemies[1].target = { ...m.player }
      m.enemies[1].charge = 0.95
    }
    e.charge = why === 'skip' ? 0.999 : 0.68
    listen()
    sound.mute(false)
    m.player.x = 0
    m.canSee = () => true
    e.stun = 0
    m.enemies.length = 1
    listen()
    assert.deepEqual(heard.map(h => h.name), [e.attacksHostages || e.attacksBus ? 'escortLock' : 'lock'])
  }
})

function device() {
  const sources = [], pans = [], levels = []
  const param = () => ({ value: 0, setTargetAtTime(x) { assert(Number.isFinite(x)); this.value = x } })
  function make(list, part) {
    const node = { connect() {}, ...part }
    list.push(node)
    return node
  }
  return {
    currentTime: 0, sources, pans, levels,
    createBufferSource: () => make(sources, { start() {}, stop() {}, playbackRate: param() }),
    createBiquadFilter: () => ({ connect() {}, Q: param(), frequency: param() }),
    createStereoPanner: () => make(pans, { pan: param() }),
    createChannelSplitter: () => ({ connect() {} }),
    createGain: () => make(levels, { gain: param() }),
  }
}

test('one rotor loop follows the surviving motor through a turn, slows on damage and recentres on both', () => {
  for (const role of roles) for (const side of [-1, 1]) {
    const ctx = device()
    const layer = traffic(ctx, {}, { follow() {}, silence() {} }, {})
    const { m, e } = scene(role)
    e.x = e.yaw = 0
    e.z = m.player.z - 2
    layer.update(m)
    const initial = ctx.sources[0].playbackRate.value
    e.motorDamage = side === 1 ? 1 : 2
    for (const yaw of [0, 1.34, Math.PI, -1]) {
      m.time = ctx.currentTime += 0.05
      e.yaw = yaw
      m.yaw = yaw / 2
      m.reducedMotion = yaw < 0
      layer.update(m)
      const hub = specialistMotorCenter(e, side, m.time, m.reducedMotion)
      const angle = Math.atan2(hub.x, m.player.z - hub.z) - m.yaw
      assert(Math.abs(ctx.pans[0].pan.value - 0.86 * Math.sin(angle)) < 1e-8)
      const slip = Math.sin(m.time * 17 + e.id - side * 1.13)
      const expected = initial * (1 - 0.18 * (1 - 0.28 * slip)) * (1 + 0.036 * Math.sin(m.time * 2.9))
      assert(Math.abs(ctx.sources[0].playbackRate.value - expected) < 1e-8)
    }
    m.yaw = 0
    m.time = ctx.currentTime += 0.05
    e.motorDamage = 3
    layer.update(m)
    assert.equal(ctx.pans[0].pan.value, 0)
    assert(ctx.sources[0].playbackRate.value < initial * 0.75)
    assert.equal(ctx.sources.length, 1)
  }
})

test('the shared warning follows the imminent drone, changes timbre and silences on cover', () => {
  const ctx = device()
  const alert = proximity(ctx, {}, () => {}, {})
  const { m, e } = scene('sniper')
  m.spawn(-4, 30, false)
  const dive = m.enemies[1]
  dive.role = 'interceptor'
  dive.target = e.target = { ...m.player }
  dive.charge = 0.74
  e.charge = 0.7
  alert.follow(0, m)
  assert(ctx.pans[0].pan.value < 0)
  const drive = ctx.sources[0].playbackRate.value
  dive.stun = 1
  e.charge = 1 - (1 - dive.charge) * m.windup(dive) / m.windup(e)
  alert.follow(0.01, m)
  assert(ctx.pans[0].pan.value > 0)
  assert(ctx.sources[0].playbackRate.value > drive * 1.2)
  assert(ctx.levels[0].gain.value > 0)
  m.canSee = () => false
  alert.follow(0.02, m)
  assert.equal(ctx.levels[0].gain.value, 0)
  assert.equal(ctx.sources.length, 1)
})

test('the two acquisitions sound different in mono and specialist effects remain compact and cached', () => {
  const ctx = {
    createBuffer(n, size) {
      assert.equal(n, 1)
      const data = new Float32Array(size)
      return { getChannelData: () => data }
    },
  }
  const s = new Soundscape()
  const clips = []
  for (const role of roles) for (const name of ['lock', role === 'sniper' ? 'focusRing' : 'brakeFold']) {
    const clip = s.sample(ctx, name, { variant: role })
    assert.equal(clip, s.sample(ctx, name, { variant: role }))
    const pcm = clip.getChannelData(0)
    assert(pcm.every(v => Number.isFinite(v) && Math.abs(v) < 1))
    assert(Math.abs(pcm.at(-1)) < 0.002)
    assert(pcm.some(v => Math.abs(v) > 0.1))
    clips.push(pcm)
  }
  assert(clips.reduce((n, pcm) => n + pcm.byteLength, 0) < 105000)
  // A deliberate pause separates the marksman's two clicks. The diving
  // drone's clutch accelerates through the same interval.
  const power = (pcm, a, b) => pcm.slice(a * 24, b * 24).reduce((sum, x) => sum + x*x, 0) / (b - a)
  assert(power(clips[0], 77, 106) * 8 < power(clips[0], 115, 144))
  assert(power(clips[2], 77, 106) > power(clips[0], 77, 106) * 5)
})

test('an interrupted jump warning cannot release a deferred mechanical contact', () => {
  for (const attack of ['jump', 'strike']) {
    const m = new Mission('standard', 5)
    const { sound, heard } = scene('sniper')
    const e = m.enemies[0]
    m.enemies.length = 1
    e.role = 'sniper'
    e.x = 0
    e.z = m.player.z - 4
    e.target = { ...m.player }
    assert(m.threatensPlayer(e))
    e.charge = 0.4
    sound.mechanisms(m)
    if (attack === 'jump') m.waveZ = m.player.z - 5
    else {
      m.boss.target = { ...m.player }
      m.boss.charge = 0.97
    }
    e.charge = 0.65
    sound.mechanisms(m)
    m.waveZ = m.boss.target = null
    e.charge = 0.67
    sound.mechanisms(m)
    assert.equal(heard.length, 0)
    e.charge = 0.4
    e.target = { ...m.player }
    sound.mechanisms(m)
    e.charge = 0.65
    sound.mechanisms(m)
    assert.deepEqual(heard.map(h => h.name), ['focusRing'])
  }
})

test('a dive only raises rotor speed on approach and cannot borrow speed from a different drone', () => {
  const ctx = device()
  const layer = traffic(ctx, {}, { follow() {}, silence() {} }, {})
  const { m, e } = scene('interceptor')
  e.x = 0
  e.z = m.player.z - 6
  e.target = { ...m.player }
  e.charge = 0.52
  function tick() {
    m.time = ctx.currentTime += 0.05
    layer.update(m)
    return ctx.sources[0].playbackRate.value
  }
  const held = tick()
  e.z += 0.65
  const inbound = tick()
  const stop = tick()
  e.z -= 0.65
  const past = tick()
  assert(inbound > held * 1.15 && past < stop)
  m.enemies[0] = { ...e, z: m.player.z - 1.4 }
  assert(tick() < inbound * 0.9)
  assert.equal(ctx.sources.length, 1)
})
