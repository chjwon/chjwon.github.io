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
const { Mission, bridgeSteps, controls, point, pressJump, roadSteps } = await import(mission)
const { Soundscape } = await import(await source('audio', mission))

// Record actual source starts after step coalescing, with the standard
// sound routing and cached samples. No speaker or wall clock is needed.
function trial(chapter = 4, fps = 60) {
  const m = new Mission('standard', chapter)
  m.enemies = []
  m.nextWave = Infinity
  m.boots = chapter >= 4
  m.player = point(8.25, 1.64, chapter === 5 ? -9.9 : 25.7)
  if (m.boss) {
    m.boss.cooldown = 20
    m.nextPulse = m.nextMissiles = Infinity
    for (const slab of bridgeSteps) m.dropSpan(slab, true)
  }
  m.events = []
  const audio = new Soundscape(), heard = [], input = controls()
  const param = () => ({
    value: 0, changes: [],
    setTargetAtTime(v, t) { this.changes.push([v, t]) },
    setValueAtTime(v, t) { this.changes.push([v, t]) },
    linearRampToValueAtTime(v, t) { this.changes.push([v, t]) },
  })
  const node = { connect() {}, disconnect() {} }
  const ctx = {
    currentTime: 0,
    sampleRate: 48000,
    createBuffer(channels, length, rate) {
      const data = new Float32Array(length)
      return { duration: length / rate, getChannelData: () => data }
    },
    createGain: () => ({ ...node, gain: param() }),
    createStereoPanner: () => ({ ...node, pan: param() }),
    createBiquadFilter: () => ({ ...node, frequency: param(), Q: param() }),
    createBufferSource: () => ({
      ...node,
      playbackRate: param(),
      start(time) {
        const name = [...audio.samples].find(([, clip]) => clip === this.buffer)[0]
        heard.push({ name, time, speed: this.playbackRate.value, gain: audio.voices.get(this)?.value, source: this })
      },
      stop(at) { this.stopped = at },
    }),
  }
  audio.context = ctx
  audio.mix = { traffic: { update() {}, silence() {} }, output: ctx.createGain(), focus() {} }
  const cues = (name) => heard.filter((e) => e.name.split('-')[0] === name)
  function listen() {
    ctx.currentTime = m.time
    audio.flight(m)
    for (const e of m.events) if (e.type === 'sound') audio.contact(m, e)
    m.events.length = 0
  }
  function frame(taps = 0) {
    for (let i = 0; i < taps; i++) pressJump(input)
    const n = Math.ceil(100 / fps)
    for (let i = 0; i < n; i++) m.tick(input, 1 / (n * fps))
    listen()
  }
  listen()
  return { m, audio, ctx, input, heard, cues, frame, listen }
}

test('each boot charge follows the simulation, including the first frame and immediate double taps', () => {
  for (const fps of [30, 60, 120]) for (const taps of [1, 2]) {
    const { m, frame, cues, listen } = trial(4, fps)
    frame(taps)
    listen()
    assert.equal(cues('toeOff').length, 1)
    assert.equal(cues('airLatch').length, Number(!m.boosted))
    const intake = cues('airLatch')[0]
    if (taps === 1) {
      while (m.time < 0.18) frame()
      frame(1)
    } else if (!m.boosted) frame()
    assert(m.boosted)
    assert.equal(cues('boost').length, 1)
    const thrust = cues('boost')[0]
    assert(thrust.time - m.boostAt <= 1 / fps + 1e-6)
    if (intake) assert(intake.source.stopped - thrust.time < 0.025)
    frame(1)
    while (!m.grounded && m.time < 2) frame()
    listen()
    assert.equal(cues('boost').length, 1)
    assert.equal(cues('rebound').length, 1)
    assert(cues('rebound')[0].time - m.landedAt < 1 / fps + 1e-6)
    assert.equal(cues('step').length, 1)
    assert(cues('step')[0].name.startsWith('step-asphalt'))
    assert.equal(cues('deckFlex').length, 0)
  }
})

test('all six platforms answer once even when a buffered launch spans the same render', () => {
  const speeds = []
  let sameFrame = 0
  for (const chapter of [4, 5]) {
    const { m, input, frame, cues } = trial(chapter, 30)
    let boost = 0, queued = false
    const steps = chapter === 4 ? roadSteps : bridgeSteps
    for (let i = 0; i < 140; i++) {
      const target = m.stepIndex + 1
      if (target === 3) break
      const [x, z] = steps[target]
      m.yaw = Math.atan2(x - m.player.x, m.player.z - z)
      input.forward = Math.hypot(x - m.player.x, z - m.player.z) > 0.3 ? 1 : 0
      let tap = false
      if (i === 0 || (m.grounded && !queued)) {
        tap = true
        boost = m.time + 0.19
      } else if (!m.boosted && m.time >= boost) tap = true
      else if (target < 2 && !queued && m.boosted && m.velocity < 0 && m.height < steps[target][3] + 0.23) {
        queued = tap = true
      }
      const old = m.landedAt
      frame(Number(tap))
      if (old !== m.landedAt) {
        if (m.jumpedAt >= m.landedAt - 1e-6) sameFrame++
        assert.equal(m.landingStep, target)
        const hit = cues('deckFlex')[target]
        assert(hit && hit.time - m.landedAt <= 1 / 30 + 1e-6)
      }
      if (queued && !m.boosted && !m.grounded) {
        queued = false
        boost = m.jumpedAt + 0.19
      }
    }
    assert.equal(m.stepIndex, 2)
    for (const name of ['toeOff', 'airLatch', 'boost', 'step', 'deckFlex']) assert.equal(cues(name).length, 3, name)
    assert(cues('step').every((e) => e.name.startsWith('step-metal')))
    speeds.push(...cues('deckFlex').map((e) => e.speed))
  }
  assert(sameFrame > 0)
  assert.equal(new Set(speeds).size, 6)
})

test('leaving a ledge unlocks recovery without a push-off, falling farther loads the damper', () => {
  const gains = []
  for (const recover of [false, true]) {
    const { m, input, frame, cues, listen } = trial(5)
    m.player = point(8.25, 3.19, -11.13)
    m.height = 1.55
    m.support = m.steps[0]
    m.yaw = Math.PI
    input.forward = 1
    listen()
    while (m.grounded && m.time < 1) frame()
    assert(!m.grounded)
    assert.equal(cues('toeOff').length, 0)
    assert.equal(cues('airLatch').length, 1)
    input.forward = 0
    frame(Number(recover))
    while (!m.grounded && m.time < 3) frame()
    assert.equal(m.height, 0)
    assert.equal(cues('boost').length, Number(recover))
    assert.equal(cues('rebound').length, 1)
    gains.push(cues('rebound')[0].gain)
  }
  assert(gains[1] > gains[0])
})

test('a clear has its own moving air cue, never the blade or a second impact', () => {
  for (const dodge of [true, false]) {
    const { m, frame, listen, cues } = trial(5)
    m.bossPhase = 1
    m.player = point(-3, 1.64, 7)
    m.yaw = Math.PI / 2
    m.waveZ = -10
    for (let i = 0; i < 115; i++) {
      frame(Number(i === 24 || (dodge && i === 36)))
      listen()
    }
    assert.equal(m.surgeResult, dodge ? 'clear' : 'boost')
    assert.equal(cues('waveClear').length, Number(dodge))
    assert.equal(cues('deckPass').length, 1)
    assert.equal(cues('pain').length, Number(!dodge))
    assert.equal(cues('swing').length, 0)
    if (dodge) assert.equal(cues('waveClear')[0].time, cues('deckPass')[0].time)
  }
})

test('no pre-pickup latch, and a muted charge or landing cannot replay after unmute', () => {
  const { audio, heard, m, frame, listen } = trial()
  m.boots = false
  frame(1)
  while (!m.grounded && m.time < 1) frame()
  assert.equal(heard.length, 0)
  m.boots = true
  frame(1)
  const charge = audio.piston
  audio.mute(true)
  assert(charge.stopped < m.time + 0.025)
  frame(1)
  while (!m.grounded && m.time < 3) frame()
  audio.mute(false)
  listen()
  assert.deepEqual(heard.map((a) => a.name), ['toeOff', 'airLatch'])
  assert.equal(audio.piston, undefined)
  frame(1)
  assert.equal(heard.length, 4)
})

test('the cached boot set remains finite, bounded and independent of playback variation', () => {
  const { audio, ctx } = trial()
  let bytes = 0
  for (const cue of ['toeOff', 'airLatch', 'boost', 'rebound', 'waveClear']) {
    const clip = audio.sample(ctx, cue, {})
    assert.equal(audio.sample(ctx, cue, { speed: 1.1 }), clip)
    const pcm = clip.getChannelData(0)
    assert(pcm.every((v) => Number.isFinite(v) && Math.abs(v) < 1))
    assert(pcm.some((v) => Math.abs(v) > 0.08))
    assert(Math.abs(pcm.at(-1)) < 0.005)
    bytes += pcm.byteLength
  }
  assert(bytes < 170000)
})

test('pause resumes the active valve once and switching chapters retires it', (t) => {
  const { m, audio, ctx, frame, listen, heard } = trial(4)
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window')
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'window', old)
    else delete globalThis.window
  })
  globalThis.window = {}
  let paused = false
  ctx.suspend = async () => { paused = true }
  ctx.resume = async () => { paused = false }
  audio.mix.enter = () => {}
  frame(1)
  const charge = audio.piston
  audio.pause()
  assert(paused)
  audio.start(m, true)
  assert(!paused)
  listen()
  assert.equal(audio.piston, charge)
  assert.equal(heard.length, 2)
  frame(1)
  const boost = audio.piston
  assert.notEqual(boost, charge)
  audio.flight(new Mission('standard', 1))
  assert(boost.stopped < m.time + 0.025)
  assert.equal(audio.piston, undefined)
  assert.equal(heard.length, 3)
})
