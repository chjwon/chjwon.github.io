import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

// Exercise the actual sound events and sample baker without a sound device.
async function source(name, dependency = '') {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const js = outputText.replace(/from (['"])\.\/mission\1/g, 'from ' + JSON.stringify(dependency))
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}

const mission = await source('mission')
const { Mission, point, podBeats, missileAt } = await import(mission)
const { Soundscape } = await import(await source('audio', mission))

const ctx = {
  createBuffer(channels, length, rate) {
    assert.equal(channels, 1)
    const pcm = new Float32Array(length)
    return { duration: length / rate, getChannelData: () => pcm }
  },
}

test('breach and footstep cues are finite, distinct and baked once per soundscape', () => {
  const sound = new Soundscape()
  const clips = new Set()
  for (const name of ['podLaunch', 'podClamp', 'podTick', 'podBreak', 'podBlast', 'boot', 'shoe', 'ramp', 'dock', 'railGrip', 'sleeve']) {
    const clip = sound.sample(ctx, name, {})
    assert.equal(clip, sound.sample(ctx, name, { fuseProgress: 0.95 }))
    const pcm = clip.getChannelData(0)
    assert(pcm.every((sample) => Number.isFinite(sample) && Math.abs(sample) <= 1))
    assert(pcm.some((sample) => Math.abs(sample) > 0.08), name + ' is silent')
    assert(Math.abs(pcm.at(-1)) < 0.005, name + ' ends abruptly')
    if (name === 'podTick') assert(clip.duration < 0.12)
    clips.add(clip)
  }
  assert.equal(clips.size, 11)
})

test('airborne breakup uses three short, bounded takes and never replays the bridge impact', () => {
  const sound = new Soundscape()
  const blast = sound.sample(ctx, 'blast', {})
  const takes = []
  for (let i = 0; i < 3; i++) {
    const clip = sound.sample(ctx, 'airburst', {}, i)
    assert.equal(clip, sound.sample(ctx, 'airburst', { closingSpeed: 29, travel: -1 }, i))
    assert(clip.duration < 0.65 && clip.duration < blast.duration / 2)
    const pcm = clip.getChannelData(0)
    assert(pcm.every((s) => Number.isFinite(s) && Math.abs(s) < 1))
    assert(pcm.subarray(0, 1200).some((s) => Math.abs(s) > 0.4))
    assert(pcm.subarray(4800).some((s) => Math.abs(s) > 0.04))
    assert(Math.abs(pcm.at(-1)) < 0.001)
    for (const earlier of takes) assert.notDeepEqual(pcm, earlier)
    takes.push(pcm)
  }
})

test('only an actual airborne hit carries the missile velocity into the spatial mixer', () => {
  const m = new Mission('standard', 5)
  m.player = point(0, 1.64, 10)
  m.enemies = []
  m.events = []
  const first = { from: point(0, 6, -27), at: point(0, 0.06, 10), side: 1, radius: 2.65, progress: 0.62 }
  const second = { ...first, at: point(-6, 0.06, 10), side: -1, progress: 0.99 }
  m.missiles.push(first, second)
  const p = missileAt(first)
  m.yaw = Math.atan2(p.x, m.player.z - p.z)
  m.pitch = Math.atan2(p.y - m.player.y, Math.hypot(p.x, m.player.z - p.z))
  m.aim = 1
  m.shoot()
  m.ordnance(0.05, m.boss)
  const blasts = m.events.filter((e) => e.type === 'sound' && e.name === 'blast')
  assert.equal(blasts.length, 2)
  assert.equal(blasts[0].at, m.events.find((e) => e.airburst).at)
  assert.equal(blasts[1].at, second.at)
  const sound = new Soundscape()
  const heard = []
  sound.mix = { traffic: { silence() {} } }
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) => {
    heard.push({ name, pan, distance, forward, ...detail })
  }
  m.yaw = 0
  for (const e of blasts) sound.contact(m, e)
  m.yaw = Math.PI
  sound.contact(m, blasts[0])
  const overhead = { ...blasts[0], at: point(m.player.x, 21, m.player.z) }
  m.events.push(overhead)
  sound.contact(m, overhead)
  sound.mute(true)
  sound.contact(m, blasts[0])
  assert.deepEqual(heard.map((h) => h.name), ['airburst', 'blast', 'airburst', 'airburst'])
  assert(heard[0].pan > 0 && heard[0].forward > 0 && heard[0].travel < 0)
  assert(heard[2].pan < 0 && heard[2].forward < 0 && heard[2].travel > 0)
  assert(heard[0].closingSpeed > 0 && heard[0].closingSpeed === heard[2].closingSpeed)
  assert.equal(heard[1].closingSpeed, undefined)
  assert.equal(Math.abs(heard[3].pan), 0)
  assert.equal(heard[3].gain * 2, heard[0].gain)
})

test('the moving payload hands off its sound to the target and cancels an intercepted fuse beat', () => {
  for (const chapter of [3, 4]) {
    const m = new Mission('standard', chapter)
    m.player = point(3, 1.64, 0)
    m.yaw = 0
    const sound = new Soundscape()
    const heard = []
    sound.mix = {}
    sound.play = (name, pan, distance, quiet, blocked, forward, detail) => {
      heard.push({ name, pan, progress: detail.fuseProgress })
    }
    const drain = () => {
      for (const e of m.events) if (e.type === 'sound') sound.contact(m, e)
      m.events.length = 0
    }
    m.events.length = 0
    const drone = { ...point(-6, 3, -3), id: 4, yaw: Math.PI / 2, attacksBus: chapter === 4 }
    m.releasePod(drone, point(8, 1.9, -3))
    drain()
    const pod = m.pods[0]
    m.tickPods(pod.flight + 0.001)
    drain()
    assert.deepEqual(heard.map((e) => e.name), ['podLaunch', 'podClamp'])
    assert(heard[0].pan < 0 && heard[1].pan > 0)
    for (const beat of podBeats) {
      m.tickPods(pod.flight + pod.fuse * beat - pod.age + 0.001)
      assert(m.events.some((e) => e.name === 'podTick'))
      if (beat === podBeats.at(-1)) m.destroyPod(pod, true)
      drain()
    }
    const ticks = heard.filter((e) => e.name === 'podTick')
    assert.equal(ticks.length, podBeats.length - 1)
    ticks.forEach((e, i) => assert(e.pan > 0 && Math.abs(e.progress - podBeats[i]) < 0.001))
    assert.equal(heard.at(-1).name, 'podBreak')
    assert(!heard.some((e) => e.name === 'podBlast'))
  }
})

test('companion footfalls follow the camera and leave the player step channel free', () => {
  const sound = new Soundscape()
  const heard = []
  sound.play = (...args) => heard.push(args)
  const camera = {
    position: { x: 5, y: 1, z: 2 },
    matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 1, 2, 1] },
  }
  const land = (x, surface) => ({ x: x + 5, y: 0, z: 0, surface, weight: 0.7 })
  sound.footfalls([land(2, 'boot'), land(-2, 'shoe'), land(9, 'ramp'), land(-14, 'boot')], camera)
  assert.deepEqual(heard.map(([name]) => name), ['boot', 'shoe', 'ramp'])
  assert.equal(heard[0][1], -heard[1][1])
  assert.equal(heard[0][2], 3)
  assert.equal(heard[0][5], 2 / 3)
  assert.ok(heard[0][6].gain > heard[2][6].gain)
  assert.equal(sound.stepped, false)
  camera.matrixWorld.elements[0] = camera.matrixWorld.elements[10] = -1
  sound.footfalls([land(2, 'boot')], camera)
  assert.equal(heard[3][1], heard[1][1])
  assert.ok(heard[3][5] < 0)
  sound.mute(true)
  sound.footfalls([land(-2, 'shoe')], camera)
  assert.equal(heard.length, 4)
})

test('title audio prep builds only reusable static samples and a muted launch never opens an audio device', (t) => {
  let opened = 0
  const existing = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const buffer = Object.getOwnPropertyDescriptor(globalThis, 'AudioBuffer')
  t.after(() => {
    if (existing) Object.defineProperty(globalThis, 'window', existing)
    else delete globalThis.window
    if (buffer) Object.defineProperty(globalThis, 'AudioBuffer', buffer)
    else delete globalThis.AudioBuffer
  })
  globalThis.window = { AudioContext: class { constructor() { opened++; throw Error('no device') } } }
  globalThis.AudioBuffer = class {
    constructor({ numberOfChannels, length, sampleRate }) {
      this.sampleRate = sampleRate
      this.data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
    }
    getChannelData(ch) { return this.data[ch] }
  }
  const sound = new Soundscape()
  sound.prepareWeather()
  const { rain, wind } = sound.loops
  assert.equal(rain.getChannelData(1).length, 6 * 24000)
  assert.equal(wind.getChannelData(0).length, 2 * 24000)
  sound.prepareWeather()
  assert.equal(rain, sound.loops.rain)
  assert.equal(sound.samples.get('rifle-standard-0'), sound.sample(ctx, 'rifle', {}, 0))
  assert.equal(sound.shotIndex, 0)
  const m = new Mission('standard', 1)
  sound.mute(true)
  sound.start(m)
  assert.equal(opened, 0)
  sound.mute(false, m)
  assert.equal(opened, 1)
  assert.equal(sound.mix, undefined)
})

test('the release switch parks the scanner before wave one and the exit opens on the final clear', () => {
  const sound = new Soundscape()
  const m = new Mission('standard', 3)
  const heard = []
  sound.mix = { traffic: { silence() {} } }
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) => heard.push({ name, pan, distance, ...detail })
  const listen = () => {
    for (const event of m.events) if (event.type === 'sound') sound.contact(m, event)
    m.events.length = 0
  }
  m.player = point(-2.48, 1.64, 3.12)
  m.yaw = 0
  m.enemies = []
  m.events = []
  m.interact()
  listen()
  assert.deepEqual(heard.map(h => h.name), ['releaseStop', 'scanPark'])
  assert(heard[0].pan < 0 && heard[1].pan > 0 && heard[0].distance < heard[1].distance)
  const scanner = sound.sample(ctx, 'scanPark', {})
  assert(scanner.duration <= m.nextWave - m.time)
  m.time = m.nextWave
  m.defendHall()
  listen()
  assert.equal(heard[2].name, 'alarm')
  m.player = point(0, 1.64, -22)
  m.wave = 3
  m.enemies = []
  m.time = m.nextWave
  m.defendHall()
  m.defendHall()
  listen()
  assert.deepEqual(heard.slice(3).map(h => [h.name, h.leaf]), [['hallLeaf', -1], ['hallLeaf', 1]])
  assert(heard[3].pan < 0 && heard[4].pan > 0 && heard[3].distance === heard[4].distance)
  const clips = heard.filter(h => h.name !== 'alarm').map(h => sound.sample(ctx, h.name, h))
  assert.equal(new Set(clips).size, 4)
  for (const [i, clip] of clips.entries()) {
    const pcm = clip.getChannelData(0)
    assert(pcm.every(x => Number.isFinite(x) && Math.abs(x) < 1))
    assert(Math.abs(pcm.at(-1)) < 0.001)
    const peak = pcm.reduce((best, x, j) => Math.abs(x) > Math.abs(pcm[best]) ? j : best, 0) / 24000
    if (i === 1) assert(Math.abs(peak - 0.5) < 0.025)
    if (i >= 2) assert(Math.abs(peak - 1.14) < 0.025)
  }
  sound.mute(true)
  sound.contact(m, { type: 'sound', name: 'power' })
  assert.equal(heard.length, 5)
})

test('gunfire, plating and lens fracture retain distinct attacks and decays through a lethal hit', () => {
  const sound = new Soundscape()
  const take = (name, detail, i) => {
    const sample = sound.sample(ctx, name, detail, i)
    assert.equal(sample, sound.sample(ctx, name, detail, i))
    const pcm = sample.getChannelData(0)
    assert(pcm.every(v => Number.isFinite(v) && Math.abs(v) < 1))
    assert(Math.abs(pcm[0]) > 0.1 && Math.abs(pcm.at(-1)) < 0.002)
    let energy = 0, change = 0, tail = 0
    for (let j = 1; j < 2400; j++) {
      energy += pcm[j] ** 2
      change += (pcm[j] - pcm[j - 1]) ** 2
      tail += pcm[j + 2400] ** 2
    }
    return { energy, tail, brightness: change / energy }
  }
  for (let i = 0; i < 3; i++) {
    const rifle = take('rifle', {}, i)
    const pistol = take('pistol', {}, i)
    const suppressed = take('rifle', { muzzle: 'suppressor' }, i)
    assert(rifle.energy > pistol.energy && pistol.brightness > rifle.brightness)
    assert(suppressed.energy < rifle.energy / 4)
    const shell = take('impact', {}, i)
    const armour = take('impact', { variant: 'heavy' }, i)
    const lens = take('critical', {}, i)
    assert(armour.brightness < shell.brightness && shell.brightness < lens.brightness)
    assert(armour.tail > 4 * shell.tail)
  }
  for (const variant of ['scout', 'heavy', 'sniper', 'interceptor']) {
    const hull = take('kill', { variant, lens: false })
    const glass = take('kill', { variant, lens: true })
    assert(glass.brightness > hull.brightness)
  }
})

test('range scores and a sensor blinded by light never play a drone fracture', () => {
  const sound = new Soundscape(), heard = []
  sound.mix = {}
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) => heard.push({ name, ...detail })
  const m = new Mission('standard', 2)
  const e = m.enemies[0]
  m.enemies = [e]
  m.yaw = Math.atan2(e.x - m.player.x, m.player.z - e.z)
  m.pitch = Math.atan2(e.y - m.player.y, Math.hypot(e.x - m.player.x, e.z - m.player.z))
  m.drones(1 / 60)
  assert(e.stun > 0)
  for (const event of m.events) if (event.type === 'sound') sound.contact(m, event)
  assert.deepEqual(heard.map(h => h.name), ['short'])
  const range = new Mission('standard', 1, undefined, 'rifle')
  range.aim = 1
  range.shoot()
  for (const event of range.events) if (event.type === 'sound') sound.contact(range, event)
  const score = heard.find(h => h.name === 'critical')
  assert(score.range)
  const target = sound.sample(ctx, 'critical', score)
  assert.notEqual(target, sound.sample(ctx, 'critical', {}))
  assert.equal(target, sound.sample(ctx, 'critical', { range: true }))
})

test('Dongho receiver follows the kiosk light, recedes and yields to active threats', () => {
  const sound = new Soundscape(), heard = []
  sound.mix = { traffic: { update() {}, silence() {} } }
  sound.play = (name, pan, d, quiet, blocked, front, detail) => heard.push({ name, pan, blocked, ...detail })
  const m = new Mission('standard', 2)
  const listen = (time) => {
    m.time = time
    sound.flight(m)
  }
  m.player = point(1, 1.64, 26.3)
  m.yaw = 0
  m.enemies[0].target = { ...m.player }
  listen(1)
  m.enemies = []
  listen(1.04)
  listen(1.62)
  assert.equal(heard.length, 0)
  listen(2)
  listen(2.03)
  m.yaw = Math.PI
  listen(3.02)
  m.player = point(6.2, 1.64, 26.3)
  listen(4.01)
  listen(5.01)
  assert.deepEqual(heard.map(h => h.name), ['offHook', 'offHook', 'offHook'])
  assert(heard[0].pan > 0 && heard[1].pan < 0 && heard[2].blocked)
  assert(heard[0].gain > heard[1].gain && heard[1].gain > heard[2].gain)
  m.player = point(-6.8, 1.64, 21.7)
  m.yaw = 0
  sound.mute(true)
  listen(6)
  assert.equal(heard.length, 3)
  sound.mute(false)
  listen(7)
  listen(9)
  assert.equal(heard.length, 4)
  assert(heard[3].name === 'steamer' && heard[3].pan < 0)
  const retry = new Mission('standard', 2)
  retry.player = point(1, 1.64, 26.3)
  retry.time = 1.02
  sound.flight(retry)
  assert.equal(heard[4].gain, heard[0].gain)
})

test('each fuse wakes the overhead bank and the closed shelter answers once before the reunion', () => {
  const m = new Mission('standard', 2)
  const sound = new Soundscape(), heard = []
  sound.mix = { traffic: { update() {} } }
  sound.play = (name, pan, d, quiet, blocked, front, detail) => heard.push({ name, pan, blocked, ...detail })
  const interact = (x, z) => {
    m.player = point(x, 1.64, z)
    m.interact()
    sound.flight(m)
    for (const event of m.events) if (event.type === 'sound') sound.contact(m, event)
    m.events.length = 0
  }
  m.yaw = 0
  m.events = []
  interact(-5.05, 15.28)
  m.player = point(-5, 1.64, -20)
  sound.flight(m)
  interact(5.02, -13.74)
  assert.deepEqual(heard.map(h => h.name), ['breaker', 'ballast', 'breaker', 'ballast'])
  assert(!heard[0].blocked && !heard[2].blocked)
  assert(heard[0].pan < 0 && heard[1].pan > 0 && heard[2].pan > 0 && heard[3].pan < 0)
  assert(heard[1].anchor.y > 3 && heard[3].anchor.y > 3)
  m.player = point(-3, 1.64, -20)
  m.events.push({ type: 'sound', name: 'short' })
  sound.flight(m)
  m.events.length = 0
  m.time += 0.23
  sound.flight(m)
  assert.equal(heard.length, 4)
  m.time += 0.4
  sound.flight(m)
  m.time += 2
  sound.flight(m)
  assert(heard[4].name === 'insideDoor' && heard[4].pan < 0)
  interact(-7.1, -20)
  assert(m.rescued)
  sound.flight(m)
  sound.contact(m, { type: 'sound', name: 'power' })
  assert.deepEqual(heard.slice(5).map(h => h.name), ['radio', 'power'])
})

test('arcade clips bake incrementally only for chapter two and stay below 600 kB', t => {
  const pending = []
  const original = Object.getOwnPropertyDescriptor(globalThis, 'requestIdleCallback')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'requestIdleCallback', original)
    else delete globalThis.requestIdleCallback
  })
  globalThis.requestIdleCallback = fn => pending.push(fn)
  const cues = ['ring', 'dial', 'offHook', 'steamer', 'breaker', 'ballast', 'insideDoor']
  for (const chapter of [1, 2]) {
    const sound = new Soundscape()
    sound.prepare(ctx, new Mission('standard', chapter))
    assert.equal(sound.samples.size, 0)
    while (pending.length) {
      const size = sound.samples.size
      pending.shift()()
      assert(sound.samples.size <= size + 1)
    }
    let bytes = 0
    for (const cue of cues) {
      assert.equal(sound.samples.has(cue), chapter === 2)
      if (chapter !== 2) continue
      const buffer = sound.sample(ctx, cue, {})
      assert.equal(buffer, sound.samples.get(cue))
      const pcm = buffer.getChannelData(0)
      assert(pcm.every(x => Number.isFinite(x) && Math.abs(x) < 1))
      assert(pcm.some(x => Math.abs(x) > 0.02) && Math.abs(pcm.at(-1)) < 0.002)
      bytes += pcm.byteLength
    }
    assert(bytes < 600000)
  }
})

test('arming the payphone cuts the busy signal and two separate rings follow the mission clock', () => {
  const sound = new Soundscape(), m = new Mission('standard', 2), heard = []
  sound.mix = { traffic: { update() {} } }
  sound.play = (name, pan, d, quiet, blocked, front, detail) => heard.push({ name, pan, ...detail })
  m.enemies = []
  m.events = []
  m.player = point(1.2, 1.64, 26.6)
  const listen = t => {
    m.time = t
    m.mall(0.02)
    sound.flight(m)
    for (const e of m.events) if (e.type === 'sound') sound.contact(m, e)
    m.events.length = 0
  }
  listen(1)
  m.interact()
  listen(1.04)
  listen(2.02)
  listen(3.99)
  assert.deepEqual(heard.map(h => h.name), ['offHook', 'dial'])
  listen(4)
  m.yaw = Math.PI
  listen(5.11)
  listen(7)
  assert.deepEqual(heard.slice(2).map(h => h.name), ['ring', 'ring'])
  assert(heard[2].pan > 0 && heard[3].pan < 0)
  assert(heard.every(h => h.anchor === heard[0].anchor))
  assert(sound.sample(ctx, 'ring', {}).duration < 1.1)
})

test('real bus strikes sound at the damaged bay and pod detonations never double the impact', () => {
  const sound = new Soundscape(), m = new Mission('standard', 4), heard = []
  sound.mix = { traffic: { update() {}, silence() {} } }
  sound.play = (name, pan, d, quiet, blocked, front, detail) => heard.push({ name, pan, blocked, ...detail })
  const listen = () => {
    sound.flight(m)
    for (const e of m.events) if (e.type === 'sound') sound.contact(m, e)
    m.events.length = 0
  }
  m.player = point(3.6, 1.64, 36.35)
  m.busHP = 73
  m.spawn(6, 25)
  const e = m.enemies[0]
  Object.assign(e, { x: 6, y: 2.5, z: 25, id: 4, kind: 'scout', role: undefined, carrier: false })
  for (const side of [1, 1, -1]) {
    e.x = side * 6
    e.attacksBus = true
    e.target = m.coachTarget(e)
    e.charge = 0.999
    m.drones(0.01)
    listen()
    const shot = heard.findLast(h => h.name === 'coachHit')
    const mark = m.coachImpacts.at(-1)
    assert.equal(shot.anchor.x, mark.x)
    assert.equal(shot.anchor.y, mark.y)
    assert.equal(shot.busOffset, mark.z)
    assert.equal(shot.blocked, side < 0)
    assert(shot.pan < 0)
  }
  assert.equal(heard.filter(h => h.name === 'laser').length, 3)
  assert.deepEqual(heard.filter(h => h.name === 'coachHit').map(h => [h.glass, h.worn]),
    [[false, false], [true, false], [false, true]])
  assert.equal(m.busHP, 61)
  heard.length = 0
  e.attacksBus = true
  m.releasePod(e, point(-1.96, 1.93, m.busZ))
  m.destroyPod(m.pods[0], false)
  listen()
  assert.deepEqual(heard.map(h => h.name), ['podLaunch', 'podBlast'])
  assert.equal(m.busHP, 43)
})

test('the clamp stays in coach space as the bus resumes and muted repairs stay silent', () => {
  const sound = new Soundscape(), m = new Mission('standard', 4), heard = []
  sound.mix = { traffic: { update() {}, silence() {} } }
  sound.play = (name, pan, d, quiet, blocked, front, detail) => heard.push({ name, pan, ...detail })
  m.time = 10
  m.busHP = 22
  m.wave = 1
  m.nextWave = 0
  m.player = point(-3.4, 1.64, 36.7)
  const patch = () => {
    m.interact()
    m.escort(0.05)
    sound.flight(m)
    for (const e of m.events) if (e.type === 'sound') sound.contact(m, e)
    m.events.length = 0
  }
  patch()
  assert(heard[0].name === 'coachPatch' && heard[0].pan > 0)
  assert.equal(heard[0].busOffset, m.repairZ)
  assert(m.busZ < 36 && m.busHP === 60)
  assert(heard[0].anchor.z > m.busZ + m.repairZ)
  sound.mute(true)
  patch()
  assert.equal(m.busHP, 98)
  assert.equal(heard.length, 1)
})

test('coach glazing, buckling and the two clamp beats have independent cached waveforms', () => {
  const sound = new Soundscape()
  const clip = (name, detail = {}) => {
    const buffer = sound.sample(ctx, name, detail)
    assert.equal(buffer, sound.sample(ctx, name, { ...detail, busOffset: 2.4 }))
    const pcm = buffer.getChannelData(0)
    assert(pcm.every(x => Number.isFinite(x) && Math.abs(x) < 1) && Math.abs(pcm.at(-1)) < 0.002)
    return pcm
  }
  const hit = (glass, worn) => {
    const pcm = clip('coachHit', { glass, worn })
    let energy = 0, change = 0, tail = 0
    for (let i = 1; i < 0.18 * 24000; i++) {
      energy += pcm[i] ** 2
      change += (pcm[i] - pcm[i - 1]) ** 2
    }
    for (let i = 0.19 * 24000; i < 0.45 * 24000; i++) tail += pcm[i] ** 2
    return { brightness: change / energy, tail }
  }
  for (const worn of [false, true]) assert(hit(true, worn).brightness > hit(false, worn).brightness)
  for (const glass of [false, true]) assert(hit(glass, true).tail > 4 * hit(glass, false).tail)
  const patch = clip('coachPatch')
  for (const [a, b, time] of [[0.03, 0.29, 0.14], [0.375, 0.65, 0.46]]) {
    let peak = Math.round(a * 24000)
    for (let i = peak; i < b * 24000; i++) if (Math.abs(patch[i]) > Math.abs(patch[peak])) peak = i
    assert(Math.abs(peak / 24000 - time) < 0.016)
  }
  assert.equal(sound.samples.size, 5)
})

test('the final round catches open instead of duplicating the slide or carrier closing stroke', () => {
  const sound = new Soundscape()
  let bytes = 0
  for (const gun of ['rifle', 'pistol']) {
    const close = gun === 'rifle' ? 59 : 65
    const reports = {}
    for (const muzzle of ['standard', 'brake', 'suppressor']) {
      const strokes = []
      for (let take = 0; take < 4; take++) {
        const clip = sound.sample(ctx, gun, { muzzle }, take)
        assert.equal(sound.sample(ctx, gun, { muzzle }, take), clip)
        const pcm = clip.getChannelData(0)
        bytes += pcm.byteLength
        assert(pcm.every(x => Number.isFinite(x) && Math.abs(x) < 1))
        assert(Math.abs(pcm[0]) > 0.1 && Math.abs(pcm.at(-1)) < 0.002)
        // Measure the sharp mechanical contacts separately from low-end recoil.
        function transient(start, end) {
          let change = 0
          for (let i = start * 24 + 1; i < end * 24; i++) change += (pcm[i] - pcm[i - 1]) ** 2
          return change
        }
        strokes.push({ crack: transient(0, 10), back: transient(14, 29), forward: transient(close, close + 12) })
      }
      const held = strokes.pop()
      for (const stroke of strokes) {
        assert(held.back > stroke.back)
        assert(held.forward < stroke.forward * 0.2)
      }
      reports[muzzle] = strokes
    }
    for (let i = 0; i < 3; i++) {
      assert(reports.brake[i].crack > reports.standard[i].crack)
      assert(reports.suppressor[i].crack < reports.standard[i].crack * 0.2)
    }
  }
  assert.equal(sound.samples.size, 24)
  assert(bytes < 18 * 0.62 * 24000 * 4)
})

test('the suppressor pop tracks simulation time independently for each gun and resets on retry', () => {
  const sound = new Soundscape()
  const loadout = { rifle: { muzzle: 'suppressor' }, pistol: { muzzle: 'suppressor' } }
  const heard = []
  sound.mix = { traffic: { silence() {} } }
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) => {
    if (name === 'rifle' || name === 'pistol') heard.push({ name, quiet, ...detail })
  }
  const fire = (m, time, gun, count) => {
    m.time = time
    m.weapon = m.selected = gun
    m.ammo = count
    m.events.length = 0
    m.shoot()
    sound.flight(m)
    sound.contact(m, m.events.find(e => e.name === gun))
  }
  const m = new Mission('standard', 1, loadout, 'rifle')
  fire(m, 0.08, 'rifle', 4)
  fire(m, 0.18, 'rifle', 3)
  fire(m, 0.64, 'pistol', 1)
  fire(m, 1.12, 'rifle', 2)
  fire(m, 3.23, 'rifle', 1)
  fire(new Mission('standard', 1, loadout, 'rifle'), 0.1, 'rifle', 30)
  assert.equal(heard.length, 6)
  assert(heard.every(e => e.quiet))
  assert.deepEqual(heard.map(e => e.lastRound), [false, false, true, false, true, false])
  const pop = heard.map(e => e.firstPop)
  assert(pop[3] > 0 && pop[3] < 1)
  assert.deepEqual(pop, [1, 0, 1, pop[3], 1, 1])
  sound.mute(true)
  fire(m, 4, 'pistol', 1)
  assert.equal(heard.length, 6)
})

test('boarding foley follows the live shot once per contact without replay after a skip or seek', () => {
  for (const hz of [10, 30, 60, 120]) {
    for (const reverse of [false, true]) {
      const camera = reverse
        ? { position: { x: 0.58, z: -29.77 }, matrixWorld: { elements: [-0.93, 0, -0.37] } }
        : { position: { x: -1.52, z: -25.67 }, matrixWorld: { elements: [0.93, 0, 0.37] } }
      const sound = new Soundscape()
      const played = []
      sound.play = (name, pan, _d, _s, _b, _f, { gain }) => played.push([name, pan, gain])
      sound.boarding(0, 8, camera)
      sound.boarding(6.48, 5.12, camera)
      sound.boarding(5.36, 5.36, camera)
      assert.equal(played.length, 0)
      for (let i = 0; i < 8 * hz; i++) sound.boarding(i / hz, (i + 1) / hz, camera)
      assert.deepEqual(played.map(([name]) => name), ['dock', 'railGrip', 'sleeve'])
      assert.ok(played[2][2] < played[1][2] && played[1][2] < 0.45)
      assert.ok(reverse ? played[1][1] < -0.32 : played[1][1] > 0.13)
    }
  }
})

test('briefing opens only a suspended default output and releases it on cancellation', async (t) => {
  const existing = Object.getOwnPropertyDescriptor(globalThis, 'window')
  t.after(() => {
    if (existing) Object.defineProperty(globalThis, 'window', existing)
    else delete globalThis.window
  })
  const log = []
  class Device {
    constructor(options) { log.push(['open', options.sinkId]) }
    async suspend() { log.push('suspend') }
    async setSinkId(id) { log.push(['route', id]) }
    async close() { log.push('close') }
  }
  globalThis.window = { AudioContext: Device }
  const sound = new Soundscape()
  sound.mute(true)
  await sound.prepareBriefing()
  assert.deepEqual(log, [])
  sound.mute(false)
  for (const end of ['mute', 'pause', 'cancelBriefing', 'dispose']) {
    await Promise.all([sound.prepareBriefing(), sound.prepareBriefing()])
    assert.equal(sound.briefing.ready, true)
    assert.equal(sound.context, undefined)
    assert.equal(sound.mix, undefined)
    sound[end](true)
    sound.mute(false)
    assert.deepEqual(log.splice(0), [['open', { type: 'none' }], 'suspend', ['route', ''], 'close'])
    assert.equal(sound.briefing, undefined)
  }
})

test('a late routing denial cannot take down a subsequent briefing', async (t) => {
  const existing = Object.getOwnPropertyDescriptor(globalThis, 'window')
  t.after(() => {
    if (existing) Object.defineProperty(globalThis, 'window', existing)
    else delete globalThis.window
  })
  let reject, closed = 0
  class Device {
    async suspend() {}
    async setSinkId() {
      if (!reject) await new Promise((_, deny) => { reject = deny })
    }
    async close() { closed++ }
  }
  globalThis.window = { AudioContext: Device }
  const sound = new Soundscape()
  const first = sound.prepareBriefing()
  await Promise.resolve()
  sound.cancelBriefing()
  assert.equal(closed, 1)
  await sound.prepareBriefing()
  const current = sound.briefing
  reject(new Error('Output unavailable'))
  await first
  assert(current.ready && sound.briefing === current)
  assert.equal(closed, 1)
  sound.dispose()
  assert.equal(closed, 2)
})
