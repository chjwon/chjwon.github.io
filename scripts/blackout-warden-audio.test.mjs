import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

async function source(name, dependency = '') {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const js = outputText.replace(/from (['"])\.\/mission\1/g, 'from ' + JSON.stringify(dependency))
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}

const mission = await source('mission')
const { Mission, bridgeSteps, collapseHits, controls, missileAt, point, stepImpacts } = await import(mission)
const { Soundscape } = await import(await source('audio', mission))

// Record requested spatial parameters without a speaker or wall clock.
function device() {
  const param = () => ({
    value: 0,
    setTargetAtTime(n) {
      assert(Number.isFinite(n))
      this.value = n
    },
  })
  const node = () => ({ connect() {}, disconnect() {} })
  return {
    currentTime: 0,
    createBuffer(n, length, rate) {
      assert.equal(n, 1)
      const data = new Float32Array(length)
      return { duration: length / rate, getChannelData: () => data }
    },
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createStereoPanner: () => ({ ...node(), pan: param() }),
    createBufferSource: () => ({
      ...node(),
      playbackRate: param(),
      start() {},
      stop(t) { this.stopped = t },
    }),
  }
}

function bridge(difficulty = 'standard') {
  const m = new Mission(difficulty, 5)
  m.enemies = []
  m.events = []
  m.power = 2
  m.player = point(0, 1.64, -6)
  const sound = new Soundscape()
  const ctx = device()
  sound.context = ctx
  sound.mix = { traffic: { update() {}, silence() {} }, output: ctx.createGain() }
  const heard = []
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) =>
    heard.push({ name, time: m.time, pan, distance, blocked, forward, ...detail })
  function listen(camera) {
    ctx.currentTime = m.time
    sound.flight(m, camera)
    for (const e of m.events) if (e.type === 'sound') sound.contact(m, e)
    m.events.length = 0
  }
  const cues = (name) => heard.filter((h) => h.name === name)
  return { m, ctx, sound, listen, heard, cues }
}

test('rail ignitions follow live launches across difficulty, phase and frame rate', () => {
  for (const level of ['recruit', 'standard', 'veteran']) for (const phase of [1, 2]) for (const fps of [30, 60, 120]) {
    const { m, sound, listen, cues } = bridge(level)
    m.bossPhase = phase
    m.startSalvo(m.boss)
    const rounds = m.missiles.slice()
    const expected = level === 'recruit' ? 4 : phase === 2 || level === 'veteran' ? 6 : 5
    assert.equal(rounds.length, expected)
    let voices = 0
    listen()
    while (m.missiles.length && m.time < 5) {
      m.time += 1 / fps
      m.ordnance(1 / fps, m.boss)
      listen()
      listen()
      voices = Math.max(voices, sound.diving.size)
    }
    assert.equal(voices, 2)
    assert.equal(sound.diving.size, 0)
    const rails = cues('ignition')
    assert.equal(rails.length, expected)
    for (const [i, shot] of rounds.entries()) {
      const cue = rails[i]
      const release = i * 0.24 * m.flightTime
      assert(cue.time >= release - 1e-6 && cue.time <= release + 1 / fps + 1e-6)
      assert.equal(Math.sign(cue.pan), Math.sign(shot.from.x - m.player.x))
      assert.equal(Math.sign(cue.speed - 1), shot.side)
    }
  }
})

test('the slipstream follows the missile, ends on interception, and cannot replay its rail on unmute', () => {
  const { m, sound, listen, ctx, cues } = bridge()
  m.bossPhase = 1
  m.startSalvo(m.boss)
  listen()
  const first = m.missiles[0]
  m.time = 0.65 * m.flightTime
  m.ordnance(m.time, m.boss)
  listen()
  const air = sound.diving.get(first)
  assert(air.level.value > 0 && air.pan.value > 0)
  const speed = air.source.playbackRate.value
  assert(speed > 1 && speed < 1.4)
  const pan = air.pan.value
  m.yaw += Math.PI
  listen()
  assert(Math.abs(air.pan.value + pan) < 1e-6)
  const at = missileAt(first)
  m.yaw = Math.atan2(at.x, m.player.z - at.z)
  m.pitch = Math.atan2(at.y - m.player.y, Math.hypot(at.x, m.player.z - at.z))
  m.aim = 1
  m.shoot()
  listen()
  assert.equal(m.interceptions, 1)
  assert.equal(cues('airburst').length, 1)
  assert(!sound.diving.has(first) && air.source.stopped < ctx.currentTime + 0.05)
  m.time += 0.25 * m.flightTime
  m.ordnance(0.25 * m.flightTime, m.boss)
  listen()
  assert(sound.diving.size > 0)
  const count = cues('ignition').length
  sound.mute(true)
  assert.equal(sound.diving.size, 0)
  sound.mute(false)
  listen()
  assert.equal(cues('ignition').length, count)
  m.dropOrdnance()
  listen()
  assert.equal(sound.diving.size, 0)
})

test('the two spans and three decks land under the cut camera, independent of the abandoned player view', () => {
  for (const sign of [1, -1]) {
    const { m, sound, listen, cues } = bridge()
    m.bossPhase = 1
    m.hurt(m.boss, m.boss.maxHp, true)
    const camera = { position: point(0, 5.9, 4), matrixWorld: { elements: [sign,0,0,0, 0,1,0,0, 0,0,sign,0] } }
    m.enemies = []
    m.yaw = sign * Math.PI / 2
    const input = controls()
    for (let frame = 0; frame < 512; frame++) {
      m.tick(input, 1 / 120)
      listen(camera)
      listen(camera)
    }
    assert(!m.transforming)
    assert.equal(sound.cutCamera, undefined)
    assert.equal(cues('shear').length, 2)
    assert.equal(cues('blast').length, 0)
    const hits = [...cues('truss'), ...cues('deckDrop')]
    assert.equal(hits.length, 5)
    for (const [i, time] of [...collapseHits, ...stepImpacts].entries()) {
      const hit = hits[i]
      assert(hit.time >= time && hit.time - time < 0.009)
      assert.equal(Math.sign(hit.pan), i === 1 ? -sign : sign)
      assert.equal(Math.sign(hit.forward), sign)
    }
    assert.equal(new Set(cues('deckDrop').map((hit) => hit.speed)).size, 3)
  }
})

test('surface arc tracks the crossing and yields immediately when the attack is cancelled', () => {
  for (const clear of [true, false]) {
    const { m, sound, ctx, listen, cues } = bridge()
    m.bossPhase = 1
    m.yaw = -Math.PI / 2
    m.waveZ = -24
    if (clear) {
      m.height = 1.91
      m.boosted = true
    }
    listen()
    const arc = sound.arc
    const far = arc.level.value
    assert(arc.pan.value > 0)
    for (let i = 0; i < 72; i++) {
      m.time += 1 / 60
      m.ordnance(1 / 60, m.boss)
      listen()
      listen()
    }
    assert(arc.level.value > far && arc.pan.value < 0)
    assert.equal(m.surgeResult, clear ? 'clear' : 'hit')
    assert.equal(cues('deckPass').length, 1)
    assert.equal(cues('deckPass')[0].time, m.surgeTime)
    m.dropOrdnance()
    listen()
    assert.equal(sound.arc, undefined)
    assert.equal(arc.level.value, 0)
    assert(arc.source.stopped - ctx.currentTime < 0.12)
  }
})

test('a real double jump onto each service deck compresses the jack only at touchdown', () => {
  const { m, listen, cues } = bridge()
  for (const slab of bridgeSteps) m.dropSpan(slab, true)
  m.events = []
  m.boss.cooldown = 20
  m.player = point(8.25, 1.64, -9.9)
  const input = controls()
  let boost = Infinity
  for (let i = 0; i < 270; i++) {
    const target = m.stepIndex + 1
    if (target < 3) {
      const [x, z] = bridgeSteps[target]
      m.yaw = Math.atan2(x - m.player.x, m.player.z - z)
      input.forward = Math.hypot(x - m.player.x, z - m.player.z) > 0.3 ? 1 : 0
      if (m.grounded) {
        input.jump = true
        boost = m.time + 0.19
      } else if (!m.boosted && m.time >= boost) input.jump = true
    } else input.forward = 0
    m.tick(input, 1 / 120)
    m.tick(input, 1 / 120)
    const old = cues('deckFlex').length
    listen()
    if (old !== cues('deckFlex').length) assert(m.grounded && m.stepIndex === old)
  }
  assert.equal(m.stepIndex, 2)
  assert.equal(cues('boost').length, 3)
  assert.equal(cues('deckFlex').length, 3)
})

test('reusable bridge samples stay finite and cached at every playback speed', () => {
  const ctx = device(), audio = new Soundscape()
  const cues = ['ignition', 'descent', 'surfaceArc', 'shear', 'truss', 'deckDrop', 'deckFlex', 'deckPass', 'unfold', 'rupture', 'boost']
  let bytes = 0
  for (const cue of cues) {
    const clip = audio.sample(ctx, cue, {})
    assert.equal(audio.sample(ctx, cue, { speed: 1.063 }), clip)
    const pcm = clip.getChannelData(0)
    assert(pcm.every((v) => Number.isFinite(v) && Math.abs(v) < 1), cue)
    assert(pcm.some((v) => Math.abs(v) > 0.08), cue)
    assert(Math.abs(pcm.at(-1)) < 0.04, cue)
    bytes += pcm.byteLength
  }
  assert.equal(audio.samples.size, cues.length)
  assert(bytes < 1.3e6)
})

test('ports keep an immediate intercept audible, never trigger future launches or repeat missed ones', () => {
  for (const muted of [false, true]) {
    const { m, sound, listen, cues } = bridge()
    m.bossPhase = 1
    m.startSalvo(m.boss)
    const shot = m.missiles[0]
    m.time = 0.06
    m.ordnance(m.time, m.boss)
    const at = missileAt(shot)
    m.yaw = Math.atan2(at.x, m.player.z - at.z)
    m.pitch = Math.atan2(at.y - m.player.y, Math.hypot(at.x, m.player.z - at.z))
    m.aim = 1
    m.shoot()
    assert.equal(m.interceptions, 1)
    if (muted) sound.mute(true)
    listen()
    sound.mute(false)
    listen()
    listen()
    assert.equal(cues('ignition').length, muted ? 0 : 1)
    assert.equal(cues('airburst').length, muted ? 0 : 1)
    m.dropOrdnance()
    m.time = 0.38
    listen()
    assert.equal(cues('ignition').length, muted ? 0 : 1)
  }
})
