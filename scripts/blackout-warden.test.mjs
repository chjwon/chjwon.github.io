import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import ts from 'typescript'

const modules = new Map()
for (const name of ['mission', 'bridge-magazine']) {
  const source = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const js = outputText.replace(/from '([^']+)'/g, (_, path) =>
    'from ' + JSON.stringify(modules.get(path) ?? import.meta.resolve(path)),
  )
  modules.set('./' + name, 'data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
}

const { Mission, controls, releasePoint, launcherPose, carrierPose, stepImpacts, bridgeSteps, transformationLength } =
  await import(modules.get('./mission'))
const { magazine } = await import(modules.get('./bridge-magazine'))

test('launch positions agree with the twelve mirrored seats after banking, pitching and turning', () => {
  const root = new T.Group(), body = new T.Group(), mount = new T.Group(), rack = new T.Group()
  root.add(body)
  body.add(mount)
  mount.add(rack)
  const b = new Mission('standard', 5).boss
  root.position.copy(b)
  for (const phase of [1, 2]) {
    const pose = launcherPose(1, phase - 1, 0)
    rack.rotation.set(pose.pitch, 0, pose.bank)
    rack.position.copy(pose)
    for (let k = 0; k < 20; k++) {
      const time = 16 + k * 0.26
      b.damage = (k % 3) / 2
      const tilt = carrierPose(time, phase, b.damage)
      body.rotation.set(tilt.pitch, 0, tilt.bank)
      b.yaw = root.rotation.y = k * Math.PI / 10
      for (const side of [-1, 1]) {
        mount.scale.x = side
        for (let i = 0; i < 6; i++) {
          const nose = rack.localToWorld(new T.Vector3(i % 2 ? -0.266 : 0.266, (1 - (i >> 1)) * 0.534, 0.978))
          assert.ok(nose.distanceTo(releasePoint(b, time, phase, side, i)) < 1e-8)
        }
      }
    }
  }
})

test('the two feed rails alternate, each seat empties once and an intercepted round leaves its tube hot', () => {
  for (const level of ['recruit', 'standard', 'veteran']) {
    for (const phase of [1, 2]) {
      const m = new Mission(level, 5)
      m.bossPhase = phase
      const mounts = [-1, 1].map((side) => {
        const root = new T.Group()
        const update = magazine(root, side, () => {})
        return { root, update, side }
      })
      const total = level === 'recruit' ? 4 : level === 'veteran' || phase === 2 ? 6 : 5
      for (let rail = 0; rail < 2; rail++) {
        m.startSalvo(m.boss)
        assert.equal(m.missiles.length, total)
        const slots = new Set()
        const start = m.time
        for (let i = 0; i < total; i++) {
          const r = m.missiles[i]
          assert.equal(r.port % 2, rail)
          const index = r.port + (r.side > 0 ? 6 : 0)
          slots.add(index)
          const fire = start + i * 0.24 * m.flightTime
          assert.equal(m.ports[index], fire)
          m.time = fire - 0.01
          const bank = mounts.find(({ side }) => side === r.side)
          bank.update(m, false)
          const color = new T.Color()
          const [seats, lamps] = bank.root.children
          lamps.getColorAt(r.port, color)
          assert.ok(color.r > 0.98 && !color.g)
          m.time = fire + 0.06
          const kick = bank.update(m, false)
          lamps.getColorAt(r.port, color)
          assert.ok(color.g > 0.5 && kick > 0.75 && seats.count < 6)
          bank.update(m, true)
          lamps.getColorAt(r.port, color)
          assert.ok(color.g <= 0.16)
        }
        assert.equal(slots.size, total)
        m.missiles.length = 0
        assert.ok(m.ports.some((at) => m.time - at < 0.07))
        m.time += 2
        for (const { root, update } of mounts) {
          update(m, false)
          assert.equal(root.children[0].count, 6)
        }
      }
      m.dropOrdnance()
      assert.ok(m.ports.every((when) => when === -Infinity))
    }
  }
})

test('a heavy reinforcement banks around the falling inspection cages and enters the fight without a jump', () => {
  for (const hz of [30, 60, 120]) {
    const m = new Mission('standard', 5)
    m.bossPhase = 1
    m.power = 2
    m.hurt(m.boss, m.boss.maxHp, true)
    const heavy = m.enemies.at(-1)
    assert.equal(heavy.kind, 'heavy')
    const prev = new T.Vector3().copy(heavy)
    const input = controls()
    while (m.transforming) {
      m.tick(input, 1 / hz)
      assert.ok(prev.distanceTo(heavy) < 20 / hz)
      prev.copy(heavy)
      for (let i = 0; i < bridgeSteps.length; i++) {
        if (m.collapseAge < stepImpacts[i] - 0.3) continue
        const [x, z, width, , depth] = bridgeSteps[i]
        const dx = Math.max(0, Math.abs(heavy.x - x) - width / 2)
        const dz = Math.max(0, Math.abs(heavy.z - z) - depth / 2)
        assert.ok(Math.hypot(dx, dz) > 1.23)
      }
    }
    assert.ok(m.collapseAge >= transformationLength && Math.abs(heavy.bank) < 1e-8)
    assert.equal(m.steps.length, 3)
    assert.ok(m.enemies.includes(heavy))
  }
})
