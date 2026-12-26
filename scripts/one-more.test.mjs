import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

const source = await readFile(new URL('../src/one-more/simulation.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
})
const api = {}
runInNewContext(outputText, { exports: api }, { filename: 'simulation.ts' })
const { Simulation, duration } = api
const origin = { x: 0, z: 0, yaw: 0, pitch: 0 }
const tick = (sim, time) => sim.step(time, origin)
function act(sim, id) {
  assert.equal(sim.interact(id), true, `Room ${sim.room}, ${id} at ${sim.time}: ${sim.message}`)
}
function record(sim, slot, id, at = 0) {
  tick(sim, at)
  act(sim, id)
  assert.ok(sim.rewind(slot))
  assert.equal(sim.time, 0)
  assert.equal(sim.held, null)
  assert.equal(sim.recorded(slot), id)
}

function load(sim) {
  const checkpoint = Simulation.restore(sim.snapshot())
  assert.ok(checkpoint)
  return checkpoint
}

function inspect(sim) {
  assert.equal(sim.room, 4)
  assert.equal(sim.count, 2)
  assert.equal(sim.occupants, 4)
  assert.equal(sim.interact('call'), false)
  assert.equal(sim.interact('document'), false)
  act(sim, 'ejectB')
  assert.equal(sim.count, 1)
  assert.equal(sim.occupants, 3)
  act(sim, 'ejectA')
  assert.equal(sim.count, 0)
  assert.equal(sim.occupants, 2)
  assert.equal(sim.interact('document'), false)
  assert.equal(sim.send(4), false)
  for (const n of [1, 3, 2]) {
    assert.ok(sim.send(n))
    assert.equal(sim.reply, n + 1)
  }
  assert.equal(sim.interact('exit'), false)
  act(sim, 'document')
  act(sim, 'exit')
}

function arm(sim, windowSlot = 'A') {
  const aisleSlot = windowSlot === 'A' ? 'B' : 'A'
  assert.equal(sim.interact('prepare'), false)
  record(sim, windowSlot, 'window', 1)
  record(sim, aisleSlot, 'aisle', 2)
  tick(sim, 2)
  act(sim, 'prepare')
  tick(sim, 2.9)
  assert.equal(sim.phase, 'idle')
  assert.ok(sim.progress > 0.95)
  tick(sim, 0.1)
  assert.equal(sim.phase, 'armed')
  assert.equal(sim.held, null)
  return aisleSlot
}

test('all five rooms, the fourth occupant, arbitrary tape order and the final response', () => {
  let sim = new Simulation()
  assert.equal(sim.occupants, 1)
  assert.equal(sim.doorOpen, false)
  assert.ok(sim.send(3))
  assert.equal(sim.reply, 4)
  act(sim, 'button')
  assert.equal(sim.doorOpen, true)
  assert.equal(sim.interact('exit'), false, 'live operator cannot walk to the exit with a hand on the switch')
  act(sim, 'button')
  assert.equal(sim.doorOpen, false)
  record(sim, 'A', 'button', 4)
  assert.equal(sim.occupants, 2)
  assert.ok(sim.skip())
  assert.equal(sim.time, 3)
  assert.equal(sim.doorOpen, false)
  tick(sim, 1)
  act(sim, 'exit')

  assert.equal(sim.room, 2)
  assert.equal(sim.occupants, 1)
  assert.equal(sim.interact('receiver'), false)
  assert.equal(sim.send(3), false)
  record(sim, 'B', 'lever', 1)
  tick(sim, 1)
  act(sim, 'receiver')
  assert.equal(sim.signal, 2)
  assert.ok(sim.send(3))
  assert.equal(sim.signal, 1)
  assert.equal(sim.send(1), false)
  assert.equal(sim.index, 1, 'only the wrong response must be retried')
  sim = load(sim)
  tick(sim, 1)
  assert.ok(sim.send(2))
  assert.equal(sim.signal, 3)
  assert.ok(sim.send(4))
  assert.equal(sim.powered, false)
  assert.equal(sim.reply, 4, 'the wall replies to the opening call')
  assert.equal(sim.doorOpen, true)
  assert.equal(sim.rewind('A'), false)
  act(sim, 'exit')

  assert.equal(sim.room, 3)
  record(sim, 'A', 'air', 10)
  record(sim, 'B', 'lock', 22)
  tick(sim, 24)
  assert.equal(sim.locked, true)
  assert.equal(sim.occupants, 3)
  act(sim, 'wheel')
  tick(sim, 50)
  assert.equal(sim.occupants, 4)
  assert.equal(sim.time, 28, 'the inspection frame is frozen at completion, even on a slow frame')
  assert.equal(sim.doorOpen, true)
  sim = load(sim)
  assert.equal(sim.interact('ejectA'), false)
  assert.equal(sim.rewind('discard'), false)
  tick(sim, duration)
  assert.equal(sim.time, 28)
  act(sim, 'exit')

  sim.jog(16)
  assert.equal(sim.echo('A').held, 'air')
  assert.equal(sim.echo('B').held, null)
  sim = load(sim)
  assert.equal(sim.jogTime, 16)
  sim.jog(100)
  assert.equal(sim.echo('B').held, 'lock')
  inspect(sim)

  assert.equal(sim.room, 5)
  assert.equal(sim.occupants, 2)
  assert.equal(sim.count, 0)
  assert.equal(sim.interact('stop'), false)
  arm(sim, 'B')
  act(sim, 'ejectB')
  sim = load(sim)
  assert.equal(sim.phase, 'windowOut')
  act(sim, 'ejectA')
  assert.equal(sim.phase, 'call')
  assert.equal(sim.occupants, 2)
  assert.equal(sim.doorOpen, false)
  assert.equal(sim.interact('exit'), false)
  assert.equal(sim.rewind('A'), false)
  assert.ok(sim.send(1))
  assert.equal(sim.reply, 2)
  assert.equal(sim.phase, 'answer')
  assert.equal(sim.signal, 3)
  assert.equal(sim.send(3), false)
  assert.equal(sim.phase, 'answer')
  assert.ok(sim.send(4))
  sim = load(sim)
  assert.equal(sim.phase, 'ready')
  const sealed = sim.time
  act(sim, 'stop')
  tick(sim, 2)
  sim.release()
  assert.equal(sim.progress, 0)
  assert.equal(sim.ending, null)
  act(sim, 'stop')
  tick(sim, 3)
  assert.equal(sim.time, sealed)
  assert.equal(sim.ending, 'stop')
  assert.equal(load(sim).phase, 'idle', 'endings let players retry from the last room')
})

test('walking through the exit and holding the exchange button are separate endings', () => {
  const sim = new Simulation(5)
  act(sim, 'exit')
  assert.equal(sim.ending, 'exit')
  assert.equal(sim.interact('swap'), false)
  const replay = load(sim)
  act(replay, 'swap')
  tick(replay, 2.95)
  assert.equal(replay.ending, null)
  tick(replay, 0.05)
  assert.equal(replay.ending, 'swap')
})

test('exact pressure window, assist, and retrial using just the failed recording', () => {
  for (const [at, ok] of [
    [7.9, false],
    [8, true],
    [15.999, true],
    [16, false],
    [25, false],
  ]) {
    const sim = new Simulation(3)
    record(sim, 'B', 'air')
    record(sim, 'A', 'lock', at)
    tick(sim, 50)
    assert.equal(sim.locked, ok, `lever pulled ${at}s after intake`)
    if (!ok) {
      assert.ok(sim.pressureHint)
      assert.equal(sim.interact('wheel'), false)
      sim.rewind('discard')
      tick(sim, 9)
      act(sim, 'lock')
      sim.rewind('A')
      assert.equal(sim.recorded('B'), 'air')
      tick(sim, 9)
      assert.equal(sim.locked, true)
    }
  }
  const sim = new Simulation(3)
  sim.assist = true
  record(sim, 'A', 'air')
  tick(sim, 120)
  act(sim, 'lock')
  assert.equal(sim.locked, true)
})

test('a missed grip and a released intake are never silently extended by a large replay step', () => {
  const sim = new Simulation(3)
  act(sim, 'air')
  tick(sim, 11)
  sim.release()
  sim.rewind('A')
  record(sim, 'B', 'lock', 8)
  tick(sim, 8)
  act(sim, 'wheel')
  tick(sim, 5)
  assert.equal(sim.doorOpen, false)
  assert.equal(sim.progress, 0)
  assert.equal(sim.held, null)
  assert.equal(sim.locked, false)
  assert.equal(sim.airTime, -1)
})

test('a failed ejection order unlocks the latch without erasing either tape', () => {
  let sim = new Simulation(5)
  arm(sim)
  act(sim, 'ejectB')
  assert.equal(sim.phase, 'idle')
  assert.equal(sim.count, 1)
  assert.ok(sim.has('B'))
  sim = load(sim)
  act(sim, 'ejectB')
  assert.equal(sim.count, 2)
  assert.equal(sim.time, 0)
  tick(sim, 2)
  act(sim, 'prepare')
  tick(sim, 3)
  act(sim, 'ejectA')
  act(sim, 'ejectB')
  assert.equal(sim.phase, 'call')
})

test('recording movement uses the shortest gaze arc across ±π and retains its precise release edge', () => {
  const sim = new Simulation()
  sim.step(0, { ...origin, yaw: 3 })
  sim.step(1, { ...origin, x: 6, pitch: 1, yaw: -3 })
  act(sim, 'button')
  sim.step(0.02, { ...origin, x: 6, pitch: 1, yaw: -3 })
  sim.release()
  sim.rewind('A')
  tick(sim, 0.5)
  const echo = sim.echo('A')
  assert.equal(echo.x, 3)
  assert.equal(echo.pitch, 0.5)
  assert.ok(Math.abs(echo.yaw - Math.PI) < 1e-5)
  assert.equal(sim.next('A'), 1)
  tick(sim, 0.5)
  assert.equal(sim.doorOpen, true)
  tick(sim, 0.02)
  assert.equal(sim.doorOpen, false)
  assert.equal(sim.recorded('A'), null)
})

test('timeout permits rewinding, and discard does not erase a working path', () => {
  let sim = new Simulation()
  tick(sim, duration - 1)
  act(sim, 'button')
  tick(sim, 2)
  assert.equal(sim.expired, true)
  assert.equal(sim.time, duration)
  assert.equal(sim.interact('exit'), false)
  assert.ok(sim.rewind('B'))
  sim = load(sim)
  assert.equal(sim.next('B'), duration - 1)
  assert.equal(sim.skip(), true)
  tick(sim, 1)
  assert.equal(sim.doorOpen, true)
  assert.equal(sim.rewind('discard'), true)
  assert.equal(sim.time, 0)
  assert.equal(sim.count, 1)
  assert.equal(sim.recorded('B'), 'button')
})

test('corrupt saves and invalid tape poses are rejected before playback', () => {
  for (const input of [null, '', 'oops', 'null', '{}', '{"version":1,"room":3}'])
    assert.equal(Simulation.restore(input), null)
  const sim = new Simulation()
  record(sim, 'B', 'button')
  const raw = JSON.parse(sim.snapshot())
  raw.deck.B.frames[0].x = 'NaN'
  assert.equal(Simulation.restore(JSON.stringify(raw)), null)
  raw.deck.B.frames[0].x = 1
  raw.deck.B.grips[0].held = 'stop'
  assert.equal(Simulation.restore(JSON.stringify(raw)), null)
})

test('a five-minute static image keeps both endpoints of the wait without bloating local storage', () => {
  const sim = new Simulation()
  for (let i = 0; i < 298 * 60; i++) tick(sim, 1 / 60)
  sim.step(1, { ...origin, x: 2 })
  act(sim, 'button')
  sim.rewind('A')
  assert.ok(sim.snapshot().length < 1024)
  tick(sim, 180)
  assert.equal(sim.echo('A').x, 0)
  tick(sim, 119)
  assert.ok(Math.abs(sim.echo('A').x - 2) < 1e-7)
  assert.ok(sim.doorOpen)
})

test('early pull stays disengaged at normal frame rates until a new press and a partial turn can be cancelled', () => {
  const sim = new Simulation(3)
  record(sim, 'A', 'air')
  act(sim, 'lock')
  for (let i = 0; i < 8 * 60; i++) tick(sim, 1 / 60)
  assert.equal(sim.inBand, true)
  assert.equal(sim.locked, false)
  act(sim, 'lock')
  act(sim, 'lock')
  assert.equal(sim.locked, true)
  sim.rewind('B')
  for (let i = 0; i < 8 * 30; i++) tick(sim, 1 / 30)
  assert.equal(sim.locked, true)
  act(sim, 'wheel')
  tick(sim, 3.5)
  sim.release()
  tick(sim, 1)
  assert.equal(sim.doorOpen, false)
  assert.equal(sim.progress, 0)
  act(sim, 'wheel')
  for (let i = 0; i < 4 * 144; i++) tick(sim, 1 / 144)
  assert.equal(sim.doorOpen, true)
})

async function moduleFor(name, dependencies = {}) {
  const file = await readFile(new URL('../src/one-more/' + name + '.ts', import.meta.url), 'utf8')
  const code = ts.transpileModule(file, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText
  const exports = {}
  runInNewContext(code, { exports, require: (id) => dependencies[id] }, { filename: name + '.ts' })
  return exports
}
const film = await moduleFor('film')
const { Reel, screenplay, reelNames, voiceLead } = film
const { articulate, beatTime, knockMotion } = await moduleFor('performance', { './film': film })

test('each chapter, intercom and ending has a complete, finite reel', () => {
  for (const scene of [1, 2, 3, 4, 'intercom', 5, 'exit', 'swap', 'stop']) {
    const reel = new Reel(scene, 2)
    assert.ok(reelNames[scene])
    assert.ok(reel.shots.length >= 2)
    for (let i = 0; i < reel.shots.length; i++) {
      const shot = reel.shot
      assert.equal(reel.index, i)
      assert.equal(reel.elapsed, 0)
      assert.ok(shot.seconds > 2 && shot.seconds < 8)
      assert.ok(shot.line && shot.speaker && shot.view)
      reel.elapsed = shot.seconds
      assert.equal(reel.frame.fraction, 1)
      assert.equal(reel.advance(), i + 1 < reel.shots.length)
    }
    assert.ok(reel.shot)
  }
})

test('wall reply, lamp and wrist share the delayed last knock for all opening calls', () => {
  for (const first of [1, 2, 3]) {
    const lines = screenplay(2, first)
    const counts = ['', '한', '두', '세', '네']
    assert.ok(lines.find((s) => s.sound === 'knock').line.includes(counts[first] + ' 번'))
    assert.ok(lines.find((s) => s.sound === 'reply').line.includes(counts[first + 1] + ' 번'))
    assert.ok(
      screenplay('swap', first)
        .find((s) => s.sound === 'knock')
        .line.includes(counts[first] + ' 번'),
    )
    const last = beatTime(first, first + 1, true)
    assert.ok(last - beatTime(first - 1, first + 1, true) > 0.8)
    assert.equal(beatTime(first, first + 1, false), 0.32 * first)
    const shot = { sound: 'reply' }
    assert.ok(knockMotion({ shot, elapsed: last + 0.095 }, first) > 0.99)
    assert.ok(knockMotion({ shot, elapsed: last + 0.23 }, first) < 0.001)
  }
})

const reels = [1, 2, 3, 4, 'intercom', 5, 'exit', 'swap', 'stop']
test('Korean recordings include every knock count and omit the silent memory and stage direction', async () => {
  const expected = new Set()
  for (const scene of reels) {
    for (const first of [1, 2, 3]) {
      for (const shot of screenplay(scene, first)) {
        if (shot.line.startsWith('[') || shot.speaker === '기억 속의 은서') {
          assert.equal(shot.voice, undefined)
          continue
        }
        assert.ok(shot.voice)
        if (scene === 2 && ['knock', 'reply'].includes(shot.sound))
          assert.ok(shot.voice.endsWith('-' + first))
        expected.add(shot.voice + '.mp3')
      }
    }
  }
  const dir = new URL('../public/games/one-more/ko/', import.meta.url)
  assert.equal(expected.size, 36)
  assert.deepEqual(new Set((await readdir(dir)).filter((f) => f.endsWith('.mp3'))), expected)
})

test('only the visible speaker articulates, with one measured cue per syllable', () => {
  for (const shot of reels.flatMap((scene) => screenplay(scene, 2))) {
    if (shot.speaker !== '00번') {
      assert.equal(articulate({ shot, elapsed: 1 }).open, 0)
      continue
    }
    assert.equal(shot.vowels.length, shot.line.match(/[가-힣]/g).length)
    for (const [i, at] of shot.vowels.entries()) {
      assert.ok(at > (shot.vowels[i - 1] ?? 0))
      assert.ok(articulate({ shot, elapsed: voiceLead + (at - 2) / 100 }).open > 0.25)
    }
    let peak = 0
    for (let i = 0; i <= 240; i++) {
      const { open, round } = articulate({ shot, elapsed: (i / 240) * shot.seconds })
      assert.ok(open >= 0 && open <= 1 && round >= 0 && round <= 1)
      peak = Math.max(peak, open)
      if (i === 0 || i === 240) assert.equal(open + round, 0)
    }
    assert.ok(peak > 0.5)
  }
})

test('lip sync follows the recording clock across breaths, closed lips and extended camera holds', () => {
  const shot = screenplay('intercom', 2)[2]
  const pose = (time) => articulate({ shot, elapsed: voiceLead + time })
  assert.ok(pose(0.32).round > 0.8) // 도
  assert.ok(pose(0.66).open < 0.05) // ㅂ in 밤
  assert.equal(pose(2.1).open, 0) // after 기억나
  assert.equal(pose(4.83).open, 0) // before 우릴
  const elapsed = voiceLead + 0.2
  assert.deepEqual(articulate({ shot, elapsed }), articulate({ shot: { ...shot, seconds: 10 }, elapsed }))
})

test('Blender exports retain expression targets and all five finger chains', async () => {
  async function model(name) {
    const b = await readFile(new URL('../public/games/one-more/' + name + '.glb', import.meta.url))
    assert.equal(b.toString('ascii', 0, 4), 'glTF')
    assert.equal(b.readUInt32LE(8), b.length)
    return JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  }
  const face = await model('portrait')
  const head = face.meshes.find((m) => m.name === 'Taegyeong')
  for (const key of ['Lids', 'Jaw', 'Brow', 'Purse', 'Glance'])
    assert.ok(head.extras.targetNames.includes(key))
  const hand = await model('hands')
  const joints = hand.skins[0].joints.map((index) => hand.nodes[index].name)
  for (const finger of ['Thumb', 'Index', 'Middle', 'Ring', 'Little']) {
    for (let i = 0; i < 3; i++) assert.ok(joints.includes(finger + i))
  }
})
