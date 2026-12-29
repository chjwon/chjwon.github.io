import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as T from 'three'
import ts from 'typescript'

// Execute the live transform code and asset loader without a browser.
const modules = new Map()
for (const id of ['mission', 'asset', 'bridge-mesh', 'bridge-jack', 'bridge-landing']) {
  const file = new URL('../src/blackout/' + id + '.ts', import.meta.url)
  const { outputText } = ts.transpileModule(await readFile(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const code = outputText.replace(/from '([^']+)'/g, (_, path) =>
    'from ' + JSON.stringify(modules.get(path) ?? import.meta.resolve(path)),
  )
  modules.set('./' + id, 'data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
}

const { bridgeSteps, stepImpacts, transformationLength } = await import(modules.get('./mission'))
const { bridgeJacks } = await import(modules.get('./bridge-jack'))
const { landCage } = await import(modules.get('./bridge-landing'))
const { releaseModel, hasMissingParts } = await import(modules.get('./asset'))
const data = await readFile(new URL('../public/games/seoul-blackout/models/bridge-jack.glb', import.meta.url))

// Stub the HTML lettering surface and image decode. All meshes, matrices, materials
// and the meshopt decoder are the same ones that run in the campaign.
function rig(t) {
  const pen = new Proxy({}, { get: () => () => {} })
  globalThis.self = globalThis
  t.mock.method(T.TextureLoader.prototype, 'load', (_url, loaded) => loaded(new T.Texture()))
  globalThis.document = { createElement: () => ({ getContext: () => pen }) }
  globalThis.matchMedia = () => ({ matches: false })
  const scene = new T.Group()
  const decks = bridgeSteps.map(() => new T.Group())
  const jacks = bridgeJacks(scene, null, decks)
  t.after(() => {
    releaseModel(scene)
    delete globalThis.self
    delete globalThis.document
    delete globalThis.matchMedia
  })
  const blades = scene.getObjectByName('GateBlades')
  const sleeves = scene.getObjectByName('GateSleeves')
  const panels = scene.children.find(o => o.material.isShaderMaterial)
  const m = { power: 2, stepIndex: -1, boss: {}, reducedMotion: false }
  function pose(time, reducedFlashes = false) {
    m.collapseAge = m.time = time
    decks.forEach((deck, i) => landCage(deck, i, time - stepImpacts[i]))
    jacks.update(m, reducedFlashes)
  }
  function local(part, j) {
    const matrix = new T.Matrix4()
    part.getMatrixAt(j, matrix)
    return matrix.premultiply(decks[Math.floor(j / 3)].matrix.clone().invert())
  }
  function height(i) {
    return local(blades, i * 3).elements[13] - bridgeSteps[i][3]
  }
  return { scene, blades, sleeves, panels, m, pose, height, local, ready: jacks.ready }
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' vs ' + b)

test('a missing jack asset keeps the two-sided proxy and moving threshold', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }))
  const warning = t.mock.method(console, 'warn', () => {})
  const { scene, ready, blades, sleeves, pose, height } = rig(t)
  await ready
  assert.equal(warning.mock.callCount(), 1)
  assert.ok(hasMissingParts(scene))
  pose(transformationLength)
  close(height(0), 0.672)
  close(height(1), 0.071)
  for (const mesh of [blades, sleeves]) {
    assert.equal(mesh.count, 9)
    assert.ok(mesh.boundingSphere.radius > 4)
  }
})

test('late mesh replacement preserves the in-flight slide and clears every walking surface', async t => {
  let accept
  t.mock.method(globalThis, 'fetch', () => new Promise(resolve => { accept = resolve }))
  const { scene, ready, blades, sleeves, m, pose, height, local } = rig(t)
  const proxy = [sleeves.geometry, blades.geometry]
  let disposed = 0
  for (const g of proxy) g.addEventListener('dispose', () => disposed++)
  pose(stepImpacts[0] + 0.23)
  close(height(0), 0.336)
  const first = local(blades, 0)
  accept(new Response(data))
  await ready
  assert.equal(disposed, 2)
  assert.ok(!hasMissingParts(scene))
  assert.ok(first.equals(local(blades, 0)))
  for (const [i, [, , w, h, d]] of bridgeSteps.entries()) {
    m.stepIndex = i - 1
    pose(-1)
    for (const dt of [-0.62, -0.08, 0, 0.14, 0.41, 0.55, 1]) {
      pose(stepImpacts[i] + dt)
      if (dt <= 0) close(height(i), 0)
      else assert.ok(height(i) > 0 && height(i) < 0.69)
      for (let j = i * 3; j < i * 3 + 3; j++) {
        const p = local(sleeves, j)
        close(p.elements[13], h)
        close(Math.abs(p.elements[12]), w / 2 + 0.127)
        close(Math.abs(p.elements[14]), d / 2 + 0.127)
        if (j % 3 === 2) {
          assert.equal(Math.sign(p.elements[12]), i === 2 ? 1 : -1)
          assert.ok(p.elements[14] < 0)
        }
        for (const part of [sleeves, blades]) {
          part.geometry.computeBoundingBox()
          const bounds = part.geometry.boundingBox.clone().applyMatrix4(local(part, j))
          // The sleeve's flange grips the fascia below the deck only.
          const tread = new T.Box3(new T.Vector3(-w / 2, h + 0.001, -d / 2), new T.Vector3(w / 2, h + 2, d / 2))
          assert.ok(!bounds.intersectsBox(tread))
        }
      }
    }
    close(height(i), 0.672)
  }
})

test('the live pair advances on landing, falls back to the street and parks at the firing perch', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(data))
  const { m, pose, ready, height } = rig(t)
  await ready
  for (const hz of [30, 60, 120, 144]) {
    m.boss = {}
    m.power = 1
    m.stepIndex = -1
    pose(-1)
    pose(5)
    close(height(0), 0.071)
    m.power = 2
    let start = 6
    for (const step of [-1, 0, -1, 0, 1, 2]) {
      m.stepIndex = step
      for (let f = 0; f <= hz; f++) pose(start + f / hz)
      for (let i = 0; i < 3; i++) {
        close(height(i), i === step + 1 ? 0.672 : i > step ? 0.071 : i === 2 ? 0.15 : 0)
      }
      start += 1.1
    }
    m.boss = null
    pose(start)
    pose(start + 1)
    for (let i = 0; i < 3; i++) close(height(i), 0)
  }
})

test('reduced motion locks the slide and flash reduction quiets both the prism and LED chase', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(data))
  const { m, pose, ready, height, blades, panels } = rig(t)
  await ready
  pose(5)
  const bright = blades.instanceColor.getY(0)
  const led = panels.instanceColor.getY(0)
  pose(5.1, true)
  assert.ok(blades.instanceColor.getY(0) < bright / 2)
  assert.ok(panels.instanceColor.getY(0) < led)
  assert.equal(panels.instanceColor.getZ(0), -1)
  m.reducedMotion = true
  m.stepIndex = 1
  pose(5.2)
  close(height(2), 0.672)
  assert.equal(panels.instanceColor.getZ(4), -1)
  assert.ok(blades.instanceColor.getX(6) > blades.instanceColor.getY(6))
  pose(5.4)
  close(height(2), 0.672)
  pose(-1)
  close(height(2), 0)
})
