import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import ts from 'typescript'

// Decode Blender's packed vertex masks and run both production detail levels.
// Only the network request and image decoding are stubbed.
const modules = new Map([
  ['./asset', 'data:text/javascript,export async function model(s,n,f){f(s.userData.kit)}'],
])
for (const id of ['mission', 'airframe-damage', 'drone-specialists', 'drone']) {
  const file = new URL('../src/blackout/' + id + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const code = outputText.replace(/from '([^']+)'/g, (_, path) =>
    'from ' + JSON.stringify(modules.get(path) ?? import.meta.resolve(path)),
  )
  modules.set('./' + id, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}
const { createDrone } = await import(modules.get('./drone'))
const { specialistLibrary } = await import(modules.get('./drone-specialists'))
const scene = new T.Scene()
const bytes = await readFile(new URL('../public/games/seoul-blackout/models/specialists.glb', import.meta.url))
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
scene.userData.kit = (await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene
const fleet = specialistLibrary(scene, null)
await fleet.ready
const roles = ['interceptor', 'sniper']

function fixture(role) {
  const drone = createDrone(role, { mount: (_, type) => fleet.mount(type) })
  const viewer = new T.Vector3(0, 1.64, 21)
  const e = { x: 0, y: 1.64, z: 0, yaw: 0, role, id: 1, stun: 0, flash: 0, damage: 0, motorDamage: 0 }
  const frame = drone.root.children[0]
  drone.root.position.copy(e)
  const glow = frame.children.find(o => o.isSprite)
  const proxy = frame.children[0].children.find(o => o.material?.isMeshBasicMaterial)
  assert.ok(drone.mount())
  const wing = frame.getObjectByName(role === 'interceptor' ? 'Kite_Spar' : 'Heron_Pylon')
  function draw(charge, close, reducedMotion = false, reducedFlashes = false) {
    e.charge = charge
    drone.root.rotation.y = e.yaw
    const dt = 1 / 60
    const power = 1 - T.MathUtils.smoothstep(e.stun, 0, 0.24)
    drone.update(2, dt, charge, 0, 0, power, reducedFlashes)
    drone.track(e, viewer, 2, dt, 1, 1, reducedMotion, close, reducedFlashes)
    assert.equal(proxy.parent.visible, !close)
  }
  return { e, viewer, draw, glow, proxy, wing }
}

function bank(mesh) {
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.basic.vertexShader, fragmentShader: T.ShaderLib.standard.fragmentShader }
  mesh.material.onBeforeCompile(shader)
  return shader.uniforms.bank.value
}

test('packed warning strips and backup lamps expose matching linear thresholds on both wings', () => {
  for (const role of roles) {
    const { wing, proxy } = fixture(role)
    const expected = role === 'interceptor' ? [25, 50, 75, 100] : [20, 25, 40, 50, 60, 75, 80, 100]
    for (const mesh of [wing, proxy]) {
      const { color, position } = mesh.geometry.attributes
      const levels = [new Set(), new Set()]
      for (let i = 0; i < color.count; i++) {
        if (color.getX(i) + color.getY(i) < 0.002 && color.getZ(i) > 0.05)
          levels[position.getX(i) < 0 ? 0 : 1].add(Math.round(color.getZ(i) * 100))
      }
      // The high-detail right wing is mirrored at its hinge at runtime.
      for (const side of mesh === proxy ? [0, 1] : [1])
        assert.deepEqual([...levels[side]].sort((a, b) => a - b), expected)
    }
  }
})

test('locks, damage, flash reduction and EMP reset each warning bank through detail changes', () => {
  for (const role of roles) {
    const { e, draw, proxy, wing } = fixture(role)
    const close = bank(wing)
    const far = bank(proxy)
    const end = role === 'sniper' ? 0.93 : 0.45
    for (const [mask, a, b] of [[1, 0, 1], [2, 1, 0], [3, 0, 0], [0, 1, 1]]) {
      e.motorDamage = mask
      for (const [motion, flashes] of [[false, false], [true, false], [false, true], [true, true]]) {
        for (const q of [0, end / 2, end, 1, 0]) {
          draw(q, true, motion, flashes)
          assert.deepEqual(close.toArray(), [Math.min(1, q / end), flashes ? 0.34 : 1, a, b])
          draw(q, false, motion, flashes)
          assert.deepEqual(far.toArray(), close.toArray())
        }
      }
    }
    e.stun = 1
    draw(end, true)
    assert.equal(close.y, 0)
    draw(end, false)
    assert.equal(far.y, 0)
  }
})

test('the rangefinder glint follows lock direction, survives broken motors and disappears when stunned', () => {
  const { e, viewer, draw, glow } = fixture('sniper')
  e.motorDamage = 3
  draw(0.52, true)
  assert.equal(glow.scale.x, glow.scale.y)
  draw(0.94, true)
  assert.ok(glow.scale.x > 5 * glow.scale.y)
  const intensity = glow.material.opacity
  draw(0.94, false)
  assert.equal(glow.material.opacity, intensity)
  draw(0.94, false, false, true)
  assert.ok(glow.material.opacity < intensity / 3)
  e.yaw = Math.PI / 2
  draw(0.94, false)
  assert.equal(glow.scale.x, glow.scale.y)
  e.yaw = 0
  viewer.z = 3
  draw(0.94, true)
  assert.ok(glow.scale.x < 1.4 * glow.scale.y)
  e.stun = 1
  draw(0.94, true)
  assert.equal(glow.material.opacity, 0)
})
