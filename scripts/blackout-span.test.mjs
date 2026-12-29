import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import ts from 'typescript'

// Execute the live transform code and asset loader without a browser.
const modules = new Map()
for (const id of ['mission', 'asset', 'bridge-mesh', 'bridge-shock', 'bridge-collapse', 'bridge-landing']) {
  const file = new URL('../src/blackout/' + id + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const code = outputText.replace(/from '([^']+)'/g, (_, path) =>
    'from ' + JSON.stringify(modules.get(path) ?? import.meta.resolve(path)),
  )
  modules.set('./' + id, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

const { bridgeSteps, collapseCover, collapseHits, stepImpacts, transformationLength } = await import(modules.get('./mission'))
const { createCollapse } = await import(modules.get('./bridge-collapse'))
const { landCage } = await import(modules.get('./bridge-landing'))
const { releaseModel } = await import(modules.get('./asset'))

test('inspection cages lock onto the correct step at contact, settle and reset on a rewind', () => {
  for (const [i, [x, z, , h]] of bridgeSteps.entries()) {
    const cage = new T.Group()
    for (const hz of [30, 60, 120, 144]) {
      let previous = Infinity
      for (let f = 0; f <= hz; f++) {
        landCage(cage, i, f / hz - 1)
        assert.ok(cage.position.y <= previous + 1e-8)
        previous = cage.position.y
      }
      assert.ok(cage.position.distanceTo(new T.Vector3(x, 0, z)) < 1e-6)
      for (let f = 0; f < hz; f++) {
        landCage(cage, i, f / hz)
        assert.ok(Math.abs(cage.position.y + h * cage.scale.y - h) < 1e-6)
      }
      landCage(cage, i, transformationLength - stepImpacts[i])
      assert.ok(cage.position.distanceTo(new T.Vector3(x, 0, z)) < 1e-6)
      assert.ok(cage.quaternion.angleTo(new T.Quaternion()) < 1e-6)
      landCage(cage, i, -1)
      assert.equal(cage.position.x, 8.65)
      assert.ok(cage.position.y > 10)
    }
  }
})

test('late Blender equipment keeps the folded pose, collision bounds and walkable climbing route', async (t) => {
  const file = await readFile(new URL('../public/games/seoul-blackout/models/bridge-span.glb', import.meta.url))
  let load
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { load = resolve }))
  const scene = new T.Group()
  const decks = bridgeSteps.map(() => new T.Mesh())
  scene.add(...decks)
  const update = createCollapse(scene, new T.Texture(), decks)
  const steel = scene.children.filter(object => object.morphTargetInfluences?.length === 1)
  assert.equal(steel.length, 2)
  update({ collapseAge: collapseHits[0] + 0.08 })
  const originals = steel.map(o => o.geometry)
  const pose = steel.map(o => o.morphTargetInfluences[0])
  assert.ok(pose[0] > 0 && pose[0] < 1 && pose[1] === 0)
  load(new Response(file))
  await update.ready
  for (const [i, mesh] of steel.entries()) {
    assert.notEqual(mesh.geometry, originals[i])
    assert.equal(mesh.morphTargetInfluences[0], pose[i])
  }
  update({ collapseAge: transformationLength })
  scene.updateMatrixWorld()
  for (const [i, mesh] of steel.entries()) {
    const [x, z, w, h, d] = collapseCover[i]
    const box = new T.Box3().setFromObject(mesh, true)
    // Steel may pierce the asphalt, but must not exceed the solid cover.
    assert.ok(box.min.x >= x - w / 2 - 0.001 && box.max.x <= x + w / 2 + 0.001)
    assert.ok(box.min.z >= z - d / 2 - 0.001 && box.max.z <= z + d / 2 + 0.001)
    assert.ok(box.max.y <= h + 0.001 && box.max.y > h - 0.15)
  }
  const ray = new T.Raycaster()
  ray.ray.direction.set(0, -1, 0)
  for (const [i, mesh] of decks.entries()) {
    const [, , w, h, d] = bridgeSteps[i]
    const box = new T.Box3().setFromObject(mesh, true)
    // The live geometry compensates for the glTF exponent quantization.
    assert.ok(box.min.distanceTo(new T.Vector3(-w / 2, 0, -d / 2)) < 0.00001)
    assert.ok(box.max.distanceTo(new T.Vector3(w / 2, h, d / 2)) < 0.00001)
    for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) {
      ray.ray.origin.set((w - 0.36) * u / 10, h + 1, (d - 0.36) * v / 10)
      const [hit] = ray.intersectObject(mesh)
      assert.ok(hit && Math.abs(hit.point.y - h) <= 0.02, mesh.name + ' @ ' + u + ',' + v)
    }
  }
  releaseModel(scene)
})

test('the complete fallback still folds both spans when the download fails', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  const warning = t.mock.method(console, 'warn', () => {})
  const scene = new T.Group()
  const decks = bridgeSteps.map(() => new T.Mesh())
  scene.add(...decks)
  const original = decks.map(mesh => mesh.geometry)
  // Re-import the loader in a fresh module graph, the successful path is cached.
  const asset = modules.get('./asset')
  const key = Buffer.from(modules.get('./bridge-collapse').split(',')[1], 'base64').toString()
  const isolated = key.replace(asset, asset + '#failed')
  const { createCollapse: fallback } = await import('data:text/javascript;base64,' + Buffer.from(isolated).toString('base64'))
  const update = fallback(scene, new T.Texture(), decks)
  await update.ready
  assert.equal(warning.mock.callCount(), 1)
  for (const [i, mesh] of decks.entries()) assert.equal(mesh.geometry, original[i])
  const steel = scene.children.filter(object => object.morphTargetInfluences?.length === 1)
  assert.equal(steel.length, 2)
  update({ collapseAge: transformationLength })
  for (const mesh of steel) assert.equal(mesh.morphTargetInfluences[0], 1)
  releaseModel(scene)
})
