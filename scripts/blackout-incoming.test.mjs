import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

async function source(name) {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  return import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'))
}

const { Mission, Checkpoints, controls, point } = await source('mission')
const { recentImpacts, impactDuration, fatalHit, describeHit } = await source('protection')

const aim = (m, attack, x, z) => ({
  ...m.enemies[0],
  x,
  y: m.player.y,
  z,
  kind: attack === 'heavy' ? 'heavy' : 'scout',
  role: attack === 'interceptor' || attack === 'sniper' ? attack : undefined,
  target: { ...m.player },
  charge: 0.9999,
})

test('incoming arcs and spatial sound retain both world bearings after crossfire', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission()
    m.enemies = [aim(m, 'sniper', -2, 33), aim(m, 'scout', 2, 33)]
    m.tick(controls(), 1 / hz)
    assert.equal(m.hp, 60)
    const hits = recentImpacts(m)
    assert.deepEqual(
      hits.map((h) => h.attack),
      ['scout', 'sniper'],
    )
    const hurt = m.events.filter((e) => e.type === 'sound' && e.name === 'pain')
    assert.equal(hurt.length, 2)
    for (const e of m.enemies) e.x = 10
    m.yaw = Math.PI / 2
    assert.deepEqual(
      hits.map((h) => h.yaw - m.yaw),
      [0, -Math.PI],
    )
    assert.deepEqual(
      hurt.map((e) => e.at.x),
      [-2, 2],
    )
    assert.equal(fatalHit(m), undefined)
    m.time += impactDuration + 1 / hz
    assert.deepEqual(recentImpacts(m), [])
  }
})

test('nearby bearings across the rear seam merge while simultaneous lethal shots preserve the first cause', () => {
  const m = new Mission()
  m.enemies = [aim(m, 'scout', 0.12, 35), aim(m, 'heavy', -0.12, 35)]
  m.tick(controls(), 1 / 60)
  assert.equal(m.incoming.length, 2)
  assert.deepEqual(
    recentImpacts(m).map((h) => h.attack),
    ['heavy'],
  )
  m.hp = 7
  m.enemies = [aim(m, 'interceptor', 1.5, 33), aim(m, 'sniper', -2, 33)]
  m.tick(controls(), 1 / 60)
  assert.equal(m.status, 'lost')
  assert.equal(m.incoming.at(-1).amount, 7)
  const last = fatalHit(m)
  assert.equal(last.attack, 'interceptor')
  assert.equal(describeHit(last, true).direction, '오른쪽')
  assert.equal(describeHit(last, false).direction, 'Right')
  assert.match(describeHit(last, true).tip, /돌진/)
})

test('missed shots, failed escorts and restored checkpoints never present stale player damage', () => {
  const m = new Mission()
  const shooter = aim(m, 'scout', 0, 30)
  shooter.target.x += 3
  m.enemies = [shooter]
  m.tick(controls(), 1 / 60)
  assert.deepEqual(m.incoming, [])
  m.enemies = [aim(m, 'scout', 0, 30)]
  m.tick(controls(), 1 / 60)
  assert.equal(m.incoming.length, 1)
  const saves = new Checkpoints()
  m.power = 1
  saves.capture(m)
  assert.deepEqual(saves.restore(1, 'standard').incoming, [])
  assert.equal(m.incoming.length, 1)
  m.hp = 0
  m.busHP = 0
  assert.equal(fatalHit(m), undefined)
  m.busHP = 100
  m.hostageHP = 0
  assert.equal(fatalHit(m), undefined)
})

function bridge() {
  const m = new Mission('standard', 5)
  m.enemies = []
  m.hp = 10
  return m
}

test('barrage reports the nearest live impact, not the carrier, and overlapping circles count once', () => {
  for (const pattern of ['strike', 'line', 'cross']) {
    const m = bridge()
    m.barrage = pattern
    m.boss.target = pattern === 'line' ? point(0, 0, 36.55) : point(-3.45, 0, 40)
    m.boss.charge = 0.9999
    if (pattern === 'cross') m.flankingBlasts.push(point(2.65, 0, 40))
    if (pattern === 'line') m.flankingBlasts.push(point(0, 0, 42.65))
    assert(m.inBlastZone)
    m.tick(controls(), 1 / 60)
    assert.equal(m.incoming.length, 1)
    assert.equal(m.status, 'lost')
    const hit = fatalHit(m)
    assert.equal(hit.attack, pattern)
    const direction = { strike: 'Left', cross: 'Right', line: 'Behind' }
    assert.equal(describeHit(hit, false).direction, direction[pattern])
  }
})

test('a direct missile hit has no false compass bearing and the surge travels from the north', () => {
  const m = bridge()
  m.bossPhase = 1
  m.missiles = [
    { from: point(0, 10, 40), side: 1, track: false, at: point(0, 0.06, 40), progress: 0.9999, radius: 2.65 },
  ]
  m.tick(controls(), 1 / 60)
  assert.deepEqual(fatalHit(m), { attack: 'missile', bearing: null })
  assert.equal(describeHit(fatalHit(m), true).direction, '직격')
  const surge = bridge()
  surge.bossPhase = 1
  surge.yaw = Math.PI
  surge.waveZ = surge.player.z - 0.8
  surge.boss.x = 8
  surge.tick(controls(), 1 / 60)
  const hit = fatalHit(surge)
  assert.equal(hit.attack, 'surge')
  assert.equal(describeHit(hit, false).direction, 'Behind')
  assert.match(describeHit(hit, true).tip, /한 번 더/)
})
