import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import ts from 'typescript'

// Keep the actual Blender pivots, mirrored hierarchy and combat poses.
// Only the network request and image decoding are stubbed.
const modules = new Map([
  ['./asset', 'data:text/javascript,export async function model(s,n,f){f(s.userData.kit)}'],
])
for (const id of ['mission', 'airframe-damage', 'drone-specialists']) {
  const file = new URL('../src/blackout/' + id + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const code = outputText.replace(/from '([^']+)'/g, (_, path) =>
    'from ' + JSON.stringify(modules.get(path) ?? import.meta.resolve(path)),
  )
  modules.set('./' + id, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}
const { Mission, specialistRoll, specialistMotorCenter } = await import(modules.get('./mission'))
const { specialistLibrary } = await import(modules.get('./drone-specialists'))
const scene = new T.Scene()
const bytes = await readFile(new URL('../public/games/seoul-blackout/models/specialists.glb', import.meta.url))
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
scene.userData.kit = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene
const fleet = specialistLibrary(scene, null)
await fleet.ready
const roles = ['interceptor', 'sniper']
const rig = new Map(roles.map(role => [role, fleet.mount(role)]))

function setup(role, side, charge = 0, yaw = 0, reduced = false) {
  const m = new Mission('standard', 1)
  const e = m.enemies[0]
  m.enemies = [e]
  m.sample = () => 0.5
  m.aim = 1
  m.time = 2.32
  m.reducedMotion = reduced
  Object.assign(e, { id: 2, role, x: m.player.x, y: m.player.y, z: m.player.z - 5, charge, yaw })
  const model = rig.get(role)
  const root = model.craft
  root.position.copy(e)
  root.rotation.set(0, yaw, specialistRoll(e, m.time, reduced), 'YXZ')
  model.update(e, m.player, m.time, 1 / 60, 1, 1, reduced)
  root.updateMatrixWorld(true)
  const arm = root.children.find(o => o.isGroup && o.scale.x === side).children[0]
  return { m, e, root, arm, hub: arm.getObjectByName('Impulse_Rotor') }
}

function fire(m, goal) {
  const d = new T.Vector3().subVectors(goal, m.player).normalize()
  m.yaw = Math.atan2(d.x, -d.z)
  m.pitch = Math.asin(d.y)
  m.shoot()
}

test('both live fan hubs survive mirrored transforms, braking, lock and reduced motion', () => {
  for (const role of roles) for (const side of [-1, 1]) for (const reduced of [false, true]) {
    for (const charge of [0, 0.23, 0.315, 0.49, 0.66, 0.91]) {
      const { m, e, hub } = setup(role, side, charge, side * 0.06, reduced)
      const pos = hub.getWorldPosition(new T.Vector3())
      assert.ok(pos.distanceTo(specialistMotorCenter(e, side, m.time, reduced)) < 1e-6)
      e.target = { ...m.player }
      const hp = e.hp
      fire(m, pos)
      assert.equal(e.hp, hp - 38)
      assert.equal(m.hits, 1)
      assert.equal(e.motorDamage, side < 0 ? 1 : 2)
      assert.equal(e.charge, charge)
      assert.ok(e.target && !m.interrupted && !m.critical)
      const mark = e.shellHits[0]
      assert.ok(mark.motorDepth > 0.3 && side * mark.x > 0)
      const [impact] = m.events.filter(v => v.part === 'motor')
      assert.deepEqual(impact.at, m.events.find(v => v.type === 'tracer').to)
    }
  }
})

test('Kite skid, deployed brake and Heron antenna take armour damage without breaking either motor', () => {
  for (const side of [-1, 1]) for (const yaw of [-0.4, 0, 0.4]) {
    for (const [role, brake] of [['interceptor', false], ['interceptor', true], ['sniper', false]]) {
      const { m, e, arm, root } = setup(role, side, 0.31, yaw)
      const target = brake
        ? arm.getObjectByName('Kite_Brake').localToWorld(new T.Vector3(0, -0.146, 0))
        : arm.localToWorld(role === 'sniper' ? new T.Vector3(0.024, 0.59, -0.021) : new T.Vector3(0.515, -0.345, 0.12))
      const rc = new T.Raycaster(new T.Vector3().copy(m.player), new T.Vector3().subVectors(target, m.player).normalize())
      const [first] = rc.intersectObject(root, true)
      assert.equal(first.object.name, brake ? 'Kite_Brake' : arm.name)
      fire(m, target)
      assert.equal(m.hits, 1)
      assert.equal(e.motorDamage, undefined)
      assert.ok(e.shellHits[0].motorDepth > 0 && side * e.shellHits[0].x > 0)
      assert.ok(!m.critical && !m.events.some(v => v.part === 'motor'))
    }
  }
})

test('the clear gap above the camera, beyond the wing and behind cover cannot absorb a round', () => {
  for (const role of roles) for (const side of [-1, 1]) for (const blocked of ['above', 'outside', 'wall']) {
    const { m, e, hub, root } = setup(role, side)
    const at = hub.getWorldPosition(new T.Vector3())
    if (blocked === 'wall') {
      m.walls = [{ x1: e.x - 1, x2: e.x + 1, y1: 0, y2: 5, z1: e.z + 1, z2: e.z + 2 }]
    } else {
      if (blocked === 'outside') at.x += side * 0.53
      else at.copy(e).add(new T.Vector3(0, 0.467, 0))
      const rc = new T.Raycaster(new T.Vector3().copy(m.player), new T.Vector3().subVectors(at, m.player).normalize())
      assert.equal(rc.intersectObject(root, true).length, 0)
    }
    fire(m, at)
    assert.equal(m.hits, 0)
    assert.equal(e.motorDamage, undefined)
  }
})

test('a damaged specialist retains the failed motor after a restore and loses powered travel only once', () => {
  for (const role of roles) {
    const { m, e, hub } = setup(role, 1)
    fire(m, hub.getWorldPosition(new T.Vector3()))
    delete m.sample
    const speed = (mask) => {
      const sim = m.checkpointCopy()
      const copy = sim.enemies[0]
      assert.equal(copy.motorDamage, 2)
      assert.equal(sim.events.length, 0)
      Object.assign(copy, { motorDamage: mask, z: e.z - 4, cooldown: 2, flight: undefined })
      sim.drones(0.01)
      return Math.hypot(copy.flight.x, copy.flight.z)
    }
    const full = speed(0)
    for (const mask of [1, 2, 3]) assert.ok(Math.abs(speed(mask) / full - (mask === 3 ? 0.51 : 0.74)) < 1e-6)
  }
})

test('a wing in front of another target hides its missile marker and stops one round in either pool order', () => {
  for (const role of roles) for (const reverse of [false, true]) {
    const { m, e, arm } = setup(role, 1, 0.33)
    const at = arm.localToWorld(role === 'sniper' ? new T.Vector3(0.04, 0.418, 0) : new T.Vector3(0.492, -0.317, 0.12))
    const behind = at.clone().lerp(m.player, -0.6)
    assert.equal(m.missileVisible(behind), false)
    assert.equal(m.missileVisible(at.clone().lerp(m.player, 0.5)), true)
    const other = { ...e, ...behind, id: 3, role: undefined }
    m.enemies = reverse ? [other, e] : [e, other]
    fire(m, at)
    assert.equal(m.hits, 1)
    assert.equal(other.hp, other.maxHp)
    assert.equal(e.hp, e.maxHp - 38)
  }
})

test('a shorted lens stores the crack in its own pre-impact frame even while banking', () => {
  for (const role of roles) for (const side of [-1, 1]) {
    const { m, e, root } = setup(role, side, 0.16, 0.27 * side)
    e.target = { ...m.player }
    const target = root.localToWorld(new T.Vector3(side * 0.068, -0.043, 0.54 * 0.71))
    fire(m, target)
    assert.ok(m.critical && m.interrupted > 0)
    assert.equal(e.motorDamage, undefined)
    assert.ok(Math.abs(e.lensHit.x * 0.196 - side * 0.068) < 1e-6)
    assert.ok(Math.abs(e.lensHit.y * 0.196 + 0.043) < 1e-6)
  }
})
