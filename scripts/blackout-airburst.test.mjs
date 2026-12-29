import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Group, Matrix4, Scene, Vector3 } from 'three'
import ts from 'typescript'

// Exercise the same attack meshes and controller as the bridge. Node has
// no browser preferences or model downloads, so use the fallback rocket.
const url = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64')
const imports = { './asset': url('export async function model() {}') }
imports['./wreck'] = url('export function createWreck() {}')
imports['./drone'] = url(`
  import {BoxGeometry} from ${JSON.stringify(import.meta.resolve('three'))}
  export function createWreckage(){ return [0,1,2].map(() => new BoxGeometry()) }
`)
for (const name of ['mission', 'bridge-mesh', 'salvo', 'bridge-shock', 'bridge-wave', 'bridge-induction', 'bridge-attacks', 'impacts']) {
  const code = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const media = name === 'bridge-attacks' ? 'export const pref = { matches: false }; const matchMedia = () => pref\n' : ''
  imports['./' + name] = url(media + outputText.replace(/from (['"])([^'"]+)\1/g, (_, quote, path) =>
    'from ' + JSON.stringify(imports[path] ?? import.meta.resolve(path))))
}
const { Mission, controls, point, missileAt } = await import(imports['./mission'])
const { createAttacks, pref } = await import(imports['./bridge-attacks'])
const { createImpacts } = await import(imports['./impacts'])

function intercept(progress = 0.58) {
  const m = new Mission('standard', 5)
  m.player = point(0, 1.64, -6)
  m.power = 2
  m.hurt(m.boss, m.boss.maxHp, true)
  m.enemies = []
  m.nextPulse = Infinity
  const input = { ...controls(), aim: true }
  for (let i = 0; i < 360 && !(m.missiles[0]?.progress >= progress); i++) m.tick(input, 1 / 120)
  const [shot] = m.missiles
  assert.ok(shot)
  m.missiles.length = 1
  const group = new Group()
  const rig = createAttacks(group)
  rig.update(m, false)
  const shell = group.children.find(o => o.geometry.attributes.panel)
  const trail = group.children.find(o => o.isInstancedMesh && o.geometry.type === 'PlaneGeometry' && o.count > 1)
  assert.equal(shell.count, 1)
  assert.equal(shell.instanceColor.getX(0), -1)
  const at = missileAt(shot)
  const dx = at.x - m.player.x, dz = at.z - m.player.z
  m.yaw = Math.atan2(dx, -dz)
  m.pitch = Math.atan2(at.y - m.player.y, Math.hypot(dx, dz))
  m.events.length = 0
  m.tick({ ...input, fire: true }, 1 / 120)
  assert.equal(m.interceptions, 1)
  const burst = m.events.find(e => e.type === 'burst' && e.airburst)
  const blast = m.events.find(e => e.type === 'sound' && e.name === 'blast')
  assert.ok(burst?.interceptVelocity)
  assert.deepEqual(burst.interceptVelocity, blast.interceptVelocity)
  const tangent = point(0, 0, 0)
  missileAt(shot, shot.progress, at, tangent)
  for (const key of ['x', 'y', 'z']) assert.equal(burst.interceptVelocity[key], tangent[key] / m.flightTime)
  rig.update(m, false)
  return { m, rig, shell, trail, at, burst }
}

test('the interrupted motor cools, the intact shell gives way to coasting panels, and retry clears both', () => {
  const { m, rig, shell, trail, at, burst } = intercept()
  const youngest = () => Math.min(...Array.from({ length: trail.count }, (_, i) => trail.instanceColor.getX(i)))
  assert.ok(trail.count && youngest() > 0.15)
  assert.equal(shell.instanceColor.getX(0), 0)
  m.time += 0.1
  rig.update(m, false)
  assert.ok(trail.count && youngest() > 0.3)
  const matrix = new Matrix4()
  shell.getMatrixAt(0, matrix)
  const travel = new Vector3().setFromMatrixPosition(matrix).sub(at)
  travel.y += 0.068
  const incoming = new Vector3().copy(burst.interceptVelocity)
  assert.ok(travel.clone().normalize().dot(incoming.clone().normalize()) > 0.999)
  assert.ok(travel.length() > 0 && travel.length() < incoming.length() * 0.1)
  rig.update(m, true)
  assert.ok(shell.instanceColor.getY(0) < 0.5)
  const paused = new Matrix4()
  shell.getMatrixAt(0, paused)
  assert.deepEqual(paused, matrix)
  rig.update(new Mission('standard', 5), false)
  assert.equal(shell.count + trail.count, 0)
})

test('reduced motion omits spinning panels and leaves only a fading trail', () => {
  pref.matches = true
  try {
    const { m, rig, shell, trail } = intercept(0.87)
    assert.equal(shell.count, 0)
    assert.ok(trail.count > 0)
    m.time += 0.84
    rig.update(m, true)
    assert.equal(shell.count + trail.count, 0)
  } finally {
    pref.matches = false
  }
})

test('a last-second save limits glare while hot spall and smoke outlive the flash without scorching the bridge', () => {
  const { m, burst } = intercept(0.87)
  const fx = createImpacts(new Scene(), 5)
  const [soot, , fire, smoke, chips] = fx.effects
  fx.add(burst)
  fx.update(m, 1 / 60)
  assert.equal(soot.count, 0)
  assert.ok(smoke.count && chips.count && fire.count)
  const count = fire.count
  const brightness = () => Array.from({ length: fire.count }, (_, i) => fire.instanceColor.getX(i)).reduce((a, b) => a + b, 0)
  const full = brightness()
  // Redraw that exact instant with the eye farther away. The same
  // billboard must be dimmer and smaller when it passes close to us.
  const width = () => {
    let max = 0
    const matrix = new Matrix4()
    for (let i = 0; i < fire.count; i++) {
      fire.getMatrixAt(i, matrix)
      max = Math.max(max, matrix.getMaxScaleOnAxis())
    }
    return max
  }
  const near = width()
  m.player.z += 12
  fx.update(m, 0)
  assert.ok(full < brightness() * 0.8 && near < width() * 0.5)
  m.player.z -= 12
  fx.update(m, 0, true)
  assert.ok(fire.count < count && brightness() < full * 0.4)
  fx.update(m, 0.22)
  assert.ok(fire.count < count && smoke.count && chips.count)
  fx.update(m, 0.8)
  assert.equal(soot.count + fire.count + smoke.count, 0)
  assert.ok(chips.count)
  fx.update(m, 3)
  assert.equal(chips.count, 0)
  fx.add({ type: 'burst', at: point(0, 0, -6), size: 2.1 })
  fx.update(m, 1 / 60)
  assert.equal(soot.count, 1)
  fx.clear()
  assert.ok(fx.effects.every(o => !o.count && !o.visible))
})
