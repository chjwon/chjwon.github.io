import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import ts from 'typescript'

const source = await readFile(new URL('../src/blackout/asset.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
})
const code = outputText.replace(
  /from '(three[^']*)'/g,
  (_, path) => 'from ' + JSON.stringify(import.meta.resolve(path)),
)

async function fixture(t) {
  // A new module per test gives each scene a genuinely cold cache.
  const api = await import(
    'data:text/javascript;base64,' + Buffer.from(code).toString('base64') + '#' + encodeURIComponent(t.name)
  )
  const started = [],
    pending = new Map()
  t.mock.method(
    globalThis,
    'fetch',
    (path, { priority }) =>
      new Promise((resolve) => {
        const key = path.split('/').at(-1).split('.')[0]
        started.push([key, priority])
        pending.set(key, () => resolve(new Response(new ArrayBuffer(1))))
      }),
  )
  t.mock.method(GLTFLoader.prototype, 'parseAsync', async () => ({ scene: new Group() }))
  const load = (name) => api.model(new Group(), name, () => {})
  return { api, stage: api.stageModels, load, started, finish: (name) => pending.get(name)() }
}

test('a missing hand part only prevents its own weapon from travelling', async (t) => {
  const { api, finish } = await fixture(t)
  const rig = new Group(), wrist = new Group(), hand = new Group(), other = new Group()
  rig.add(wrist)
  wrist.add(hand)
  t.mock.method(console, 'warn', () => {})
  const load = api.model(hand, 'hands', () => { throw Error('Missing joint') })
  finish('hands')
  await load
  assert.equal(api.hasMissingParts(rig), true)
  assert.equal(api.hasMissingParts(other), false)
  const retry = api.model(other, 'hands', (mesh) => other.add(mesh))
  finish('hands')
  await retry
  assert.equal(other.children.length, 1)
  assert.equal(api.hasMissingParts(other), false)
})

test('wiper state follows a late coach instead of freezing at the opening fallback', async (t) => {
  const { api, stage, finish } = await fixture(t)
  let motor = false
  const scene = stage(() => ({
    ready: api.model(new Group(), 'rescue07', () => { motor = true }),
    get wiping() {
      return motor
    },
  }))
  assert.equal(scene.wiping, false)
  finish('rescue07')
  await scene.ready
  assert.equal(scene.wiping, true)
  motor = false
  assert.equal(scene.wiping, false)
})

test('a slow scene and a holstered weapon do not hold up the next opening', { timeout: 1000 }, async (t) => {
  const { stage, load, started, finish } = await fixture(t)
  const previous = stage(() => ({ ready: load('metro') }))
  const next = stage(() => ({ ready: Promise.all([load('emp'), load('warden')]) }))
  assert.deepEqual(started, [
    ['metro', 'high'],
    ['warden', 'high'],
  ])
  finish('warden')
  await next.openingReady
  await Promise.resolve()
  assert.deepEqual(started.at(-1), ['emp', 'low'])
  finish('emp')
  await next.ready
  finish('metro')
  await previous.ready
})

test('selecting a queued pistol on the workbench promotes one shared download', { timeout: 1000 }, async (t) => {
  const { stage, load, started, finish } = await fixture(t)
  const world = stage(() => ({ ready: Promise.all([load('ar08'), load('pistol')]) }))
  const preview = load('pistol')
  await Promise.resolve()
  assert.deepEqual(started, [
    ['ar08', 'high'],
    ['pistol', 'high'],
  ])
  finish('pistol')
  await preview
  finish('ar08')
  await world.ready
  assert.equal(started.length, 2)
})

test('an unresponsive opening cannot indefinitely delay other equipment', async (t) => {
  const { stage, load, started, finish } = await fixture(t)
  let expire
  t.mock.method(globalThis, 'setTimeout', (fn, duration) => {
    assert.equal(duration, 1500)
    expire = fn
  })
  const world = stage(() => ({ ready: Promise.all([load('knife'), load('metro')]) }))
  expire()
  await Promise.resolve()
  assert.deepEqual(started, [
    ['metro', 'high'],
    ['knife', 'low'],
  ])
  finish('knife')
  finish('metro')
  await world.ready
  assert.equal(started.length, 2)
})

test(
  'late parts wait for the gesture while the workbench uses the same bytes immediately',
  { timeout: 1000 },
  async (t) => {
    const { api, started, finish } = await fixture(t)
    const root = new Group(),
      hand = new Group(),
      arm = new Group()
    root.add(arm)
    arm.add(hand)
    const mounted = []
    api.holdAppearance(root, true)
    const pending = api.model(hand, 'hands', () => mounted.push('elbow'))
    const other = api.model(new Group(), 'hands', () => mounted.push('preview'))
    finish('hands')
    await other
    api.holdAppearance(root, true)
    assert.deepEqual(mounted, ['preview'])
    api.holdAppearance(root, false)
    await pending
    assert.deepEqual(mounted, ['preview', 'elbow'])
    assert.equal(started.length, 1)
  },
)

test(
  'a scene retired during a gesture drops its decoded meshes instead of mounting on a stale hand',
  { timeout: 1000 },
  async (t) => {
    const { api, finish } = await fixture(t)
    const root = new Group(),
      tool = new Group()
    root.add(tool)
    api.holdAppearance(root, true)
    let applied = false
    const asset = api.model(tool, 'rifle-action', () => {
      applied = true
    })
    finish('rifle-action')
    await new Promise((resolve) => setImmediate(resolve))
    assert(!applied)
    api.releaseModel(root)
    await asset
    assert(!applied)
  },
)

test('chapter selection shares the hero downloads without decoding into a previous world', async (t) => {
  const { api, stage, load, started, finish } = await fixture(t)
  api.preloadChapter(5)
  api.preloadChapter(5)
  const files = ['warden', 'rescue07', 'ar08', 'hands', 'patrol']
  assert.deepEqual(started, files.map(name => [name, 'high']))
  const waiting = stage(() => ({ ready: Promise.all(files.map(load)) }))
  files.forEach(finish)
  await waiting.openingReady
  assert.equal(started.length, files.length)
  const a = api.weaponProbe(), b = api.weaponProbe()
  assert.notEqual(a, b)
  assert.equal(a.image.data, b.image.data)
  a.dispose()
  assert.equal(b.image.data.length, 256 * 128 * 4)
  b.dispose()
})

test('a failed speculative request is evicted so an actual launch can retry', async (t) => {
  const { api, load } = await fixture(t)
  let calls = 0
  globalThis.fetch.mock.mockImplementation(async path => {
    if (path.endsWith('/interlock.glb') && !calls++) return new Response(null, { status: 404 })
    return new Response(new ArrayBuffer(1))
  })
  api.preloadChapter(3)
  await new Promise(resolve => setImmediate(resolve))
  await load('interlock')
  assert.equal(calls, 2)
})

test('Dongho counters fit their recesses and only the four phone screen corners receive dial frames', async () => {
  // Strip the images in memory for Node. Keep the actual packed geometry,
  // UVs, materials and node transforms and decode them with the game's loader.
  const glb = await readFile(new URL('../public/games/seoul-blackout/models/arcade.glb', import.meta.url))
  const end = 20 + glb.readUInt32LE(12)
  const gltf = JSON.parse(glb.toString('utf8', 20, end))
  gltf.materials = gltf.materials.map(({ name }) => ({ name }))
  glb.fill(32, 20, end)
  const header = Buffer.from(JSON.stringify(gltf))
  assert.ok(header.length <= end - 20)
  header.copy(glb, 20)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '')
  const corners = []
  for (const [shop, halfWidth, depth, front] of [
    ['Payphone', 1.01, 0.68, 0.04],
    ['Mandu', 2.78, 1.43, 0.05],
    ['Needlework', 2.11, 0.92, 0],
  ]) {
    const counter = scene.getObjectByName(shop)
    assert.ok(counter, shop)
    let count = 0
    counter.traverse((obj) => {
      if (!obj.isMesh) return
      const { position, uv } = obj.geometry.attributes
      for (let i = 0; i < position.count; i++) {
        const x = position.getX(i)
        const y = position.getY(i)
        const z = position.getZ(i)
        assert.ok(Math.abs(x) <= halfWidth && y > 0 && z >= -depth, shop)
        assert.ok(y > 2.5 || z <= front + 0.001, shop + ' protrudes beyond cover')
        if (
          shop === 'Payphone' &&
          obj.material.name === 'Newsprint' &&
          z > -0.1 && z < -0.07 &&
          Math.abs(x - 0.103) < 0.16 && Math.abs(y - 1.74) < 0.054
        ) {
          corners.push([Math.round(uv.getX(i) * 1024), Math.round(uv.getY(i) * 2048)])
        }
        count++
      }
    })
    assert.ok(count > 0, shop)
  }
  assert.deepEqual(corners.sort(), [[525, 1542], [525, 1612], [771, 1542], [771, 1612]])
})

test('only shader owners survive a campaign handoff, not textures or pending attachments', async (t) => {
  const { api, finish } = await fixture(t)
  const texture = new Texture()
  const material = new MeshBasicMaterial({ map: texture })
  const root = new Group()
  const geometry = new BoxGeometry()
  root.add(new Mesh(geometry, material), new Mesh(geometry, material))
  const disposals = []
  for (const [kind, resource] of Object.entries({ geometry, texture, material }))
    resource.addEventListener('dispose', () => disposals.push(kind))
  const pending = api.model(root, 'hands', () => assert.fail('Late kit attached to a retired scene'))
  const carry = new Set()
  api.releaseModel(root, carry)
  assert.deepEqual(disposals, ['geometry', 'texture'])
  assert.deepEqual([...carry], [material])
  finish('hands')
  await pending
  for (const m of carry) m.dispose()
  assert.deepEqual(disposals, ['geometry', 'texture', 'material'])
})

test('the muzzle follows every barrel and the smoke stays behind after recoil', async () => {
  async function sourceURL(name, mission) {
    const js = await readFile(new URL('../src/blackout/' + name + '.ts', import.meta.url), 'utf8')
    const { outputText } = ts.transpileModule(js, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    })
    const resolved = outputText.replace(/from (['"])(three|\.\/mission)\1/g, (_, quote, path) =>
      'from ' + JSON.stringify(path === 'three' ? import.meta.resolve(path) : mission))
    return 'data:text/javascript;base64,' + Buffer.from(resolved).toString('base64')
  }
  const source = await sourceURL('mission')
  const { muzzleLength, defaultLoadout } = await import(source)
  const { createDischarge } = await import(await sourceURL('muzzle', source))
  const scene = new Group(), rifle = new Group(), pistol = new Group()
  scene.add(rifle, pistol)
  const effect = createDischarge(scene, rifle, pistol)
  const { flash } = effect
  const smoke = () => scene.children.filter((o) => o.isSprite && o !== flash && o.visible)
  for (const [weapon, root, y] of [['rifle', rifle, -100], ['pistol', pistol, -23]]) {
    for (const muzzle of ['standard', 'suppressor', 'brake']) {
      const parts = { ...defaultLoadout()[weapon], muzzle }
      for (const hz of [30, 60, 120]) {
        const shot = { time: 1, weapon, parts, shot: true, flash: 0.88, aim: 0.5, yaw: 0 }
        root.position.set(110, -74, -271)
        root.rotation.set(0.14, -0.08, 0.07)
        effect.update(shot, 0.9)
        const tip = new Vector3(0, y, -3 - muzzleLength[weapon][muzzle]).applyMatrix4(root.matrixWorld)
        assert.ok(flash.visible && flash.position.distanceTo(tip) < 1e-5)
        assert.ok(flash.geometry.attributes.position.array.every(Number.isFinite))
        assert.equal(smoke().length, 1)
        assert.ok(smoke()[0].position.distanceTo(tip) < 1e-5)
        root.position.x += 260
        effect.update({ ...shot, shot: false, flash: 0, time: 1 + 1 / hz }, 0.9)
        assert.ok(!flash.visible && smoke()[0].position.distanceTo(tip) < 100)
        effect.update({ ...shot, flash: 0, time: 1.5 }, 0.9)
        assert.equal(flash.visible, false)
        assert.ok(root.children.every((o) => !o.isLight || o.intensity === 0))
        effect.clear()
        assert.equal(smoke().length, 0)
      }
    }
  }
})

test('the compressed folding deck meets the aisle without a raised lip under a planted shoe', async () => {
  const { Raycaster } = await import('three')
  const glb = await readFile(new URL('../public/games/seoul-blackout/models/boarding.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(() => ({ name: 'skipImages', loadTexture: () => Promise.resolve(null) }))
  const { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '')
  scene.updateMatrixWorld(true)
  const deck = scene.getObjectByName('FoldingDeck')
  const aisle = scene.getObjectByName('CareCabin')
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 0.8)
  for (const x of [-0.51, -0.23, 0.23, 0.51]) {
    for (const z of [1.582, 1.38, 0.846, 0.773, 0.704, 0.318, 0.051, 0.011, -0.014, -0.041, -0.112, -0.21, -0.81]) {
      ray.ray.origin.set(x, 0.78, z)
      const [hit] = ray.intersectObjects([deck, aisle], true)
      const grade = Math.min(0.59, (1.6 - z) * 0.59 / 1.63)
      const delta = hit?.point.y - grade
      assert.ok(delta > -0.002 && delta < 0.0005, 'ramp ' + [x, z, delta])
    }
  }
})

test('only one set of coach doors shows in either loading order, including a failed download', async () => {
  const { Scene } = await import('three')
  const src = await readFile(new URL('../src/blackout/boarding.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const helper = `
    export const stationFinish = () => {}
    export const model = (bus, name, apply) => new Promise(resolve => {
      bus.userData.finish = (asset) => {
        if (asset) apply(asset)
        resolve()
      }
    })
  `
  const url = outputText.replace("'three'", JSON.stringify(import.meta.resolve('three')))
    .replace("'./asset'", JSON.stringify('data:text/javascript,' + encodeURIComponent(helper)))
  const { loadingBay } = await import('data:text/javascript,' + encodeURIComponent(url))
  for (const trimFirst of [true, false]) for (const available of [true, false]) {
    const trim = new Group()
    const proxy = new Mesh()
    const bay = loadingBay(new Scene(), null, [proxy])
    const asset = new Group()
    for (const name of ['BayDoors', 'FoldingDeck', 'CareCabin', 'Dock'])
      asset.add(Object.assign(new Group(), { name }))
    if (trimFirst) bay.registerTrim(trim)
    bay.update(0, 1, false)
    assert.equal(proxy.visible, true)
    if (trimFirst) assert.equal(trim.visible, true)
    bay.bus.userData.finish(available ? asset : undefined)
    await bay.ready
    if (!trimFirst) bay.registerTrim(trim)
    for (const open of [1, 0, 1]) {
      assert.equal(bay.bus.visible, !!open && available)
      assert.equal(proxy.visible, !!open && !available)
      assert.equal(trim.visible, proxy.visible)
      bay.update(1, 1 - open, true)
    }
  }
})

test('the Gangnam street image survives transfer to one world and closes on a late decode', async (t) => {
  const { setImmediate: drain } = await import('node:timers/promises')
  const streetSource = await readFile(new URL('../src/blackout/boulevard-art.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(streetSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  })
  const js = outputText.replace("from 'three'", 'from ' + JSON.stringify(import.meta.resolve('three')))
  const { prepareStreetAtlas, streetAtlas } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'))
  const pending = []
  const uploads = []
  const context = new Proxy({
    createLinearGradient: () => ({ addColorStop() {} }),
    drawImage(image, x, y) { uploads.push([image, image.closed, x, y]) },
  }, {
    get: (object, key) => object[key] ?? (() => {}),
  })
  let available = true
  const canvas = { getContext: () => available ? context : null }
  const overrides = {
    document: { createElement: () => canvas },
    createImageBitmap: (_, opts) => new Promise(resolve => pending.push({ resolve, opts })),
  }
  for (const [key, value] of Object.entries(overrides)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key])
    Object.defineProperty(globalThis, key, { value, configurable: true })
  }
  t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array([0])))
  const bitmap = () => ({ width: 4096, height: 2048, closed: 0, close() { this.closed++ } })
  function consume() {
    let seed = 420
    const texture = streetAtlas(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    return { texture, seed }
  }
  const fallback = consume()
  prepareStreetAtlas(true)
  prepareStreetAtlas(true)
  await drain()
  assert.equal(pending.length, 1)
  const job = pending.shift(), image = bitmap()
  assert.equal(job.opts.imageOrientation, 'flipY')
  job.resolve(image)
  await drain()
  const street = consume()
  assert.equal(street.texture.image, canvas)
  assert.equal(street.texture.flipY, false)
  assert.equal(fallback.texture.flipY, true)
  assert.deepEqual(uploads, [[image, 0, 0, 0]])
  assert.equal(street.seed, fallback.seed)
  assert.equal(street.texture.anisotropy, fallback.texture.anisotropy)
  assert.equal(street.texture.colorSpace, fallback.texture.colorSpace)
  prepareStreetAtlas(false)
  assert.equal(image.closed, 1)
  street.texture.dispose()
  assert.equal(image.closed, 1)
  // A device that cannot allocate the staging canvas can still use the
  // decoded bitmap until the texture is retired.
  available = false
  const direct = bitmap()
  prepareStreetAtlas(true)
  await drain()
  pending.shift().resolve(direct)
  await drain()
  const raw = consume()
  assert.equal(raw.texture.image, direct)
  assert.equal(raw.seed, fallback.seed)
  assert.equal(direct.closed, 0)
  raw.texture.dispose()
  assert.equal(direct.closed, 1)
  available = true
  for (const race of ['early start', 'menu switch', 'wrong size']) {
    const late = bitmap()
    prepareStreetAtlas(true)
    await drain()
    if (race === 'early start') assert.equal(consume().texture.image, canvas)
    if (race === 'menu switch') prepareStreetAtlas(false)
    if (race === 'wrong size') late.width = 100
    pending.shift().resolve(late)
    await drain()
    assert.equal(late.closed, 1, race)
    assert.equal(consume().texture.image, canvas)
    prepareStreetAtlas(false)
  }
})

test('a late rescue coach keeps its proxy until fitting and skips a passenger skin due for replacement', async () => {
  const { ShaderMaterial } = await import('three')
  const src = await readFile(new URL('../src/blackout/boulevard-bus.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  const helper = `
    export const stationFinish = () => {}, releaseModel = stationFinish
    export const model = (detail, name, apply) => apply(detail.parent.userData.coach)
    export function coachPassenger(detail) {
      detail.add(detail.parent.userData.patient)
      return {detailed: detail.parent.userData.loaded}
    }
    export const coachDamage = () => undefined, damageShader = ''
    export const windowTouch = coachDamage
    export const coachSignal = 0, paneTouch = 0, windowCut = 0, introSeconds = () => 8
    export const sweepPhase = stationFinish, wiperAngle = stationFinish, windscreen = ''
  `
  const url = outputText.replace("'three'", JSON.stringify(import.meta.resolve('three')))
    .replace(/from '\.\/[^']*'/g, 'from ' + JSON.stringify('data:text/javascript,' + encodeURIComponent(helper)))
  const { rescueBus } = await import('data:text/javascript,' + encodeURIComponent(url))
  for (const loaded of [false, true]) {
    const bus = new Group(), proxy = new Mesh(), patient = new Mesh(), coach = new Group()
    bus.add(proxy)
    Object.assign(bus.userData, { coach, patient, loaded })
    for (const name of ['RescueAxle', 'RescueWiper']) coach.add(Object.assign(new Group(), { name }))
    const queued = []
    let finish
    const api = rescueBus(bus, null, new ShaderMaterial(), (parts, reveal) => {
      for (const part of parts) part.traverse(o => queued.push(o))
      finish = reveal
    })
    await api.ready
    assert.equal(queued.includes(coach), true)
    assert.equal(queued.includes(patient), loaded)
    assert.equal(api.detailed, false)
    assert.equal(api.wiping, false)
    assert.equal(proxy.visible, true)
    assert.equal(coach.parent.visible, false)
    finish()
    assert.equal(api.detailed, true)
    assert.equal(api.wiping, true)
    assert.equal(api.occupied, loaded)
    assert.equal(proxy.visible, false)
    assert.equal(coach.parent.visible, true)
  }
})
