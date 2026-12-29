import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import ts from 'typescript'

// Execute the live transform code and asset loader without a browser.
const modules = new Map()
for (const id of ['mission', 'asset', 'bridge-mesh', 'bridge-relay']) {
  const file = new URL('../src/blackout/' + id + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const code = outputText.replace(/from '([^']+)'/g, (_, path) =>
    'from ' + JSON.stringify(modules.get(path) ?? import.meta.resolve(path)),
  )
  modules.set('./' + id, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

const { Mission, controls, point } = await import(modules.get('./mission'))
const { relayLamp } = await import(modules.get('./bridge-relay'))
const { model, releaseModel } = await import(modules.get('./asset'))
const data = await readFile(new URL('../public/games/seoul-blackout/models/bridge-relay.glb', import.meta.url))
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)

function trial(t) {
  const pen = new Proxy({}, { get: () => () => {} })
  globalThis.self = globalThis
  globalThis.document = { createElement: () => ({ getContext: () => pen }) }
  t.mock.method(T.TextureLoader.prototype, 'load', (_url, load) => load(new T.Texture()))
  const scene = new T.Scene()
  const m = new Mission('standard', 5)
  const stations = m.area.nodes.map(({ x, z }, i) => {
    const controller = relayLamp(scene, x, z, i)
    const name = i === 0 ? 'A' : 'B'
    const lift = scene.getObjectByName('RelayRam' + name)
    const dial = scene.getObjectByName('RelayPanel' + name).material
    const face = lift.getObjectByName('RelayFaces')
    const backup = lift.getObjectByName('RelayProxy')
    const update = (quiet = false) => controller.update(m, m.pylonOnline(i), m.rebootPylon === i, quiet)
    return { lift, dial, face, backup, update, controller }
  })
  t.after(() => {
    releaseModel(scene)
    delete globalThis.document
    delete globalThis.self
  })
  return { m, scene, stations }
}

test('each backup feed raises only its own mast, overload cuts it out and restores the sightline', t => {
  const { m, stations } = trial(t)
  const [a, b] = stations
  for (const station of stations) {
    station.update()
    assert.equal(station.lift.visible, false)
    close(station.dial.map.offset.y, 1 / 3)
  }
  m.power = 2
  for (const [index, station] of stations.entries()) {
    m.hurt(m.boss, m.boss.maxHp, false)
    assert.equal(m.rebootPylon, index)
    m.enemies.length = 0
    m.boss.cooldown = 15
    const stub = controls()
    for (let i = 0; i < (index ? 540 : 100); i++) {
      m.tick(stub, 0.01)
      a.update()
      b.update()
    }
    assert(station.lift.visible)
    assert(!stations[1 - index].lift.visible)
    close(station.lift.position.y, 2.846)
    close(station.dial.map.offset.y, 0)
    const node = m.area.nodes[index]
    m.player = point(node.x, 1.64, node.z + 1.92)
    assert.equal(m.nearby, 'pylon')
    m.tick({ ...stub, interact: true }, 0.01)
    assert.equal(m.rebootPylon, -1)
    station.update()
    close(station.dial.map.offset.y, 2 / 3)
    close(station.face.material.color.r, 0.07)
    m.time += 0.45
    station.update()
    assert(!station.lift.visible)
  }
})

test('missing assets retain all four lamp faces and motion is a function of mission time', t => {
  const { m, stations: [a] } = trial(t)
  m.power = m.bossPhase = 1
  m.breachAt = 0
  m.time = 0.29
  a.update()
  assert(a.backup.visible && a.lift.visible)
  assert.equal(a.face.geometry.index.count, 4 * 6)
  close(a.lift.position.y, (1.552 + 2.846) / 2)
  const pose = a.lift.position.clone()
  a.update()
  assert(pose.equals(a.lift.position))
  m.time = 0.78
  a.update()
  close(a.lift.position.y, 2.846)
  m.power = 2
  a.update()
  m.time += 0.12
  a.update()
  const returning = a.lift.position.y
  assert(returning > pose.y && returning < 2.846)
  a.update()
  close(a.lift.position.y, returning)
})

test('a late meshopt install preserves the current travel and independent materials for both relays', async t => {
  const { m, scene, stations: [a, b] } = trial(t)
  t.mock.method(globalThis, 'fetch', async () => new Response(data))
  m.power = m.bossPhase = 1
  m.breachAt = 1
  m.time = 1.42
  a.update()
  const y = a.lift.position.y
  await model(scene, 'bridge-relay', asset => {
    for (const [station, root] of [[a, asset.clone()], [b, asset]]) {
      scene.add(root)
      station.controller.install(root)
    }
  })
  const lamp = a.lift.getObjectByName('Relay_Lantern')
  assert(lamp && !a.backup.visible && !b.backup.visible)
  assert.notEqual(lamp.material, b.lift.getObjectByName('Relay_Lantern').material)
  close(lamp.getWorldPosition(new T.Vector3()).y, y)
  lamp.geometry.computeBoundingBox()
  const bounds = lamp.geometry.boundingBox
  assert(bounds.max.x < 0.23 && bounds.max.z < 0.23)
  assert(bounds.max.y + 1.552 < 1.86)
  assert(bounds.min.y + 1.552 > 0 && bounds.min.y + 2.846 < 1.85)
  assert(bounds.max.y + 2.846 > 3)
})

test('a target or the optic behind the lantern can be tracked through the non-solid section only', t => {
  const { m, stations: [a] } = trial(t)
  m.power = m.bossPhase = 1
  m.time = 8
  m.player = point(-7, 1.64, 11)
  m.yaw = Math.PI
  m.pitch = Math.atan2(1.206, 4)
  m.enemies.length = 0
  a.update()
  assert(a.lift.visible)
  m.aim = 1
  a.update()
  assert(!a.lift.visible)
  m.aim = 0
  m.enemies.push({ x: -7, y: 4.052, z: 19, radius: 0.6 })
  a.update()
  assert(!a.lift.visible)
  m.enemies[0].x = -4
  a.update()
  assert(a.lift.visible)
  m.pitch = -0.1
  a.update()
  assert(a.lift.visible && a.dial.visible)
})

test('checkpoint recovery, less motion and reduced flashes keep an unambiguous steady signal', t => {
  const { m, stations: [a] } = trial(t)
  m.power = m.bossPhase = 1
  m.breachAt = m.time
  a.update()
  assert(!a.lift.visible)
  m.reducedMotion = true
  a.update(true)
  close(a.lift.position.y, 2.846)
  const dim = a.face.material.color.clone()
  m.time += 1
  a.update(true)
  assert(a.face.material.color.equals(dim))
  m.reducedMotion = false
  a.update(false)
  assert(a.face.material.color.r > dim.r)
  const restored = m.checkpointCopy()
  a.controller.update(restored, true, true, false)
  close(a.lift.position.y, 2.846)
  m.reducedMotion = true
  m.power = 2
  a.update()
  assert(!a.lift.visible)
})
