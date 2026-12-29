import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import ts from 'typescript'

// Use the same mission and sample baker as the browser, with only the
// Web Audio output device replaced by a list of spatial sound requests.
async function source(name, dependency = '') {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const js = outputText.replace(/from (['"])\.\/mission\1/g, 'from ' + JSON.stringify(dependency))
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
}

const mission = await source('mission')
const { Mission, motorSpan, heavyScale } = await import(mission)
const { Soundscape } = await import(await source('audio', mission))

function station(heavy = false, difficulty = 'standard') {
  const m = new Mission(difficulty, 1)
  m.sample = () => 0.5
  m.enemies.length = m.events.length = 0
  m.spawn(heavy ? 5.5 : -5.5, 26, heavy)
  const e = m.enemies[0]
  e.cooldown = 0
  e.role = undefined
  const sound = new Soundscape()
  const heard = []
  sound.mix = { traffic: { update() {}, silence() {} } }
  sound.play = (name, pan, distance, quiet, blocked, forward, detail) =>
    heard.push({ name, pan, distance, blocked, charge: e.charge, ...detail })
  const listen = () => {
    sound.flight(m)
    for (const v of m.events) if (v.type === 'sound') sound.contact(m, v)
    m.events.length = 0
  }
  return { m, e, sound, heard, listen }
}

test('patrol shutters follow actual charge through every difficulty and refresh rate', () => {
  for (const heavy of [false, true]) for (const difficulty of ['recruit', 'standard', 'veteran']) {
    for (const hz of [30, 60, 120]) {
      const { m, e, heard, listen } = station(heavy, difficulty)
      const steps = Math.ceil(100 / hz)
      for (let f = 0; f < hz * 2 && !e.flash; f++) {
        for (let i = 0; i < steps; i++) {
          m.time += 1 / (hz * steps)
          m.drones(1 / (hz * steps))
        }
        listen()
        listen()
      }
      assert.deepEqual(heard.map((v) => v.name), ['lock', 'shroud', 'railStop', 'detent', 'laser', 'pain'])
      for (const [i, fraction] of [0.12, 0.43, 0.79].entries()) {
        const h = heard[i + 1]
        assert(h.charge >= fraction && h.charge < fraction + 1 / (hz * m.windup(e)))
        assert.equal(h.variant, e.kind)
        assert(!h.blocked && h.distance > 6 && (heavy ? h.pan > 0 : h.pan < 0))
      }
    }
  }
})

test('projector sounds never predict later contacts or impersonate escort and specialist warnings', () => {
  for (const situation of ['dodge', 'stun', 'cancel', 'mute', 'hostages', 'bus', 'sniper', 'interceptor']) {
    const { m, e, sound, heard, listen } = station()
    if (situation === 'sniper' || situation === 'interceptor') e.role = situation
    e.attacksHostages = situation === 'hostages'
    e.attacksBus = situation === 'bus'
    e.target = { ...m.player }
    e.charge = 0.001
    m.events.push({ type: 'sound', name: 'warn', at: e })
    listen()
    if (situation === 'dodge') m.player.x += 2
    if (situation === 'stun') e.stun = 1
    if (situation === 'cancel') e.target = null
    if (situation === 'mute') sound.mute(true)
    for (const t of [0.19, 0.49, 0.82]) {
      e.charge = t
      listen()
    }
    m.player.x = 0
    e.stun = 0
    sound.mute(false)
    listen()
    const expected = [e.attacksHostages || e.attacksBus ? 'escortLock' : 'lock']
    if (situation === 'interceptor') expected.push('brakeFold')
    if (situation === 'sniper') expected.push('focusRing')
    assert.deepEqual(heard.map((v) => v.name), expected)
  }
})

test('a volley gives mechanical priority to the nearest deadline and never replays a skipped latch', () => {
  const { m, e, heard, listen } = station(true)
  m.spawn(-5.5, 26, false)
  const other = m.enemies[1]
  other.role = undefined
  e.target = { ...m.player }
  other.target = { ...m.player }
  e.charge = other.charge = 0.01
  listen()
  e.charge = other.charge = 0.15
  listen()
  e.charge = 0.45
  other.charge = 0.56
  listen()
  other.target = null
  listen()
  e.charge = 0.82
  listen()
  assert.deepEqual(heard.map((v) => [v.name, v.variant]), [
    ['shroud', 'scout'], ['railStop', 'scout'], ['detent', 'heavy'],
  ])
})

test('a shot through each motor requests a spatial blade hit with no duplicate plate hit', () => {
  for (const heavy of [false, true]) for (const side of [-1, 1]) {
    const { m, e, heard, listen } = station(heavy)
    e.x = 0
    e.z = m.player.z - 6
    e.yaw = 0
    const scale = heavy ? heavyScale : 1
    const x = side * motorSpan(heavy) * scale
    const y = e.y + 0.075 * scale - m.player.y
    m.yaw = Math.atan2(x, 6)
    m.pitch = Math.atan2(y, Math.hypot(x, 6))
    m.aim = 1
    m.shoot()
    m.yaw = 0
    listen()
    assert.equal(e.motorDamage, side < 0 ? 1 : 2)
    const hits = heard.filter((v) => v.name === 'impact')
    assert.equal(hits.length, 1)
    assert.equal(hits[0].part, 'motor')
    assert(hits[0].pan * side > 0 && Math.abs(hits[0].distance - 6) < 0.5)
  }
})

test('projector and blade recordings remain distinct, cached, bounded and silent at the end', () => {
  const ctx = {
    createBuffer(channels, size, sampleRate) {
      assert.equal(channels, 1)
      const pcm = new Float32Array(size)
      return { getChannelData: () => pcm, duration: size / sampleRate }
    },
  }
  const sound = new Soundscape()
  const clips = new Set()
  function check(name, detail, take = 0) {
    const clip = sound.sample(ctx, name, detail, take)
    assert.equal(clip, sound.sample(ctx, name, detail, take))
    const pcm = clip.getChannelData(0)
    assert(pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
    assert(pcm.some((v) => Math.abs(v) > 0.1))
    assert(Math.abs(pcm.at(-1)) < 0.002)
    for (const other of clips) assert.notDeepEqual(other, pcm)
    clips.add(pcm)
  }
  for (const variant of ['scout', 'heavy']) {
    for (const name of ['shroud', 'railStop', 'detent', 'laser', 'lock']) check(name, { variant })
  }
  for (const variant of ['sniper', 'interceptor']) check('laser', { variant })
  for (let take = 0; take < 3; take++) {
    check('impact', { part: 'motor' }, take)
    check('impact', {}, take)
  }
  assert.equal(clips.size, 18)
})
